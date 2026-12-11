import type { DynamicProbe, DynamicUiIndex, DynamicUiReport } from "@t3tools/contracts";

import { isElectron } from "../env";
import type { AppRouter } from "../router";
import { appAtomRegistry } from "../rpc/atomRegistry";
import { localEnvironmentIdAtom } from "../state/primaryEnvironment";
import {
  createDynamicServerTransport,
  dynamicUiSubscription,
  onDynamicUiStreamEvent,
} from "./commands";
import type { DynamicRuntime } from "./runtime/registry";
import { installWindowErrorAttribution } from "./runtime/errors";
import {
  DYNAMIC_HEALTHY_BOOT_MS,
  decideInitialSafeMode,
  installPanicKey,
  markBootHealthy,
  persistSafeMode,
  readSafeModeInputs,
  readSafeModeParam,
  recordBootActivation,
  type SafeModeStorage,
} from "./runtime/safeMode";
import {
  SAFE_MODE_OFF,
  liveIndexAtom,
  safeModeAtom,
  type DynamicSafeMode,
  type DynamicSafeModeReason,
} from "./store";

/**
 * Starts Dynamic for the app's lifetime (docs/dynamic/ENGINE_SPEC.md §4.2, §8, §9): safe mode
 * and the panic key first, then the index stream from the local server. The runtime chunk loads
 * only once the index has a live mod, so a user without mods pays one small subscription.
 */

const CLIENT_ID_KEY = "dynamic:client-id";
const PRESENCE_DELAY_MS = 250;

const memoryStorage = (): SafeModeStorage["session"] => {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
    removeItem: (key) => {
      values.delete(key);
    },
  };
};

// Storage throws when the browser blocks it; safe mode then lasts only for this page.
const storageOr = (read: () => Storage): SafeModeStorage["session"] => {
  try {
    const storage = read();
    storage.getItem(CLIENT_ID_KEY);
    return storage;
  } catch {
    return memoryStorage();
  }
};

function readClientId(session: SafeModeStorage["session"]): string {
  const existing = session.getItem(CLIENT_ID_KEY);
  if (existing && /^[A-Za-z0-9_-]{8,64}$/.test(existing)) return existing;
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const id = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  session.setItem(CLIENT_ID_KEY, id);
  return id;
}

interface DynamicUiController {
  /** Persists the new mode for reloads, then unloads every mod or loads the live set again. */
  readonly safeModeChanged: (mode: DynamicSafeMode) => void;
}

let controller: DynamicUiController | null = null;

/** Turns mods off for this session at once, unloading every mod without a reload. */
export function enterDynamicSafeMode(reason: DynamicSafeModeReason = "user"): void {
  const index = appAtomRegistry.get(liveIndexAtom);
  const next: DynamicSafeMode = {
    active: true,
    reason,
    pausedModIds: index?.live.map((mod) => mod.id) ?? [],
  };
  appAtomRegistry.set(safeModeAtom, next);
  controller?.safeModeChanged(next);
}

/** Turns mods back on and loads the live set again. */
export function exitDynamicSafeMode(): void {
  appAtomRegistry.set(safeModeAtom, SAFE_MODE_OFF);
  controller?.safeModeChanged(SAFE_MODE_OFF);
}

export function startDynamicUi(router: AppRouter): void {
  if (controller) return;
  const storage: SafeModeStorage = {
    session: storageOr(() => window.sessionStorage),
    local: storageOr(() => window.localStorage),
  };

  // Safe mode is decided before anything can load a mod.
  const param = readSafeModeParam(window.location.href);
  if (param.strippedHref !== null) stripSafeModeParam(router, param.strippedHref);
  const initial = decideInitialSafeMode({
    urlRequested: param.requested,
    ...readSafeModeInputs(storage),
  });
  appAtomRegistry.set(safeModeAtom, initial);
  persistSafeMode(storage, initial);

  const clientId = readClientId(storage.session);
  const transport = createDynamicServerTransport(clientId);
  let runtime: DynamicRuntime | null = null;
  let runtimeLoad: Promise<DynamicRuntime> | null = null;
  let bootRecorded = false;

  const loadRuntime = (): Promise<DynamicRuntime> => {
    runtimeLoad ??= import("./runtime").then(({ createDynamicRuntime }) => {
      runtime = createDynamicRuntime({ registry: appAtomRegistry, transport, router });
      return runtime;
    });
    return runtimeLoad;
  };

  const recordBoot = (index: DynamicUiIndex) => {
    if (bootRecorded) return;
    bootRecorded = true;
    recordBootActivation(
      storage,
      index.live.map((mod) => mod.id),
      new Date(),
    );
    const healthy = () => markBootHealthy(storage);
    window.setTimeout(healthy, DYNAMIC_HEALTHY_BOOT_MS);
    // Leaving the page on purpose is not a crash.
    window.addEventListener("pagehide", healthy, { once: true });
  };

  const sync = () => {
    const index = appAtomRegistry.get(liveIndexAtom);
    if (index === null) return;
    const mode = appAtomRegistry.get(safeModeAtom);
    if (mode.active) {
      const paused = index.live.map((mod) => mod.id);
      if (paused.join("\u0000") !== mode.pausedModIds.join("\u0000")) {
        const next = { ...mode, pausedModIds: paused };
        appAtomRegistry.set(safeModeAtom, next);
        persistSafeMode(storage, next);
      }
      runtime?.unloadAll();
      return;
    }
    const wantsMods = index.modsEnabled && index.live.length > 0;
    if (!wantsMods && runtime === null) return;
    if (wantsMods) recordBoot(index);
    void loadRuntime().then((loaded) =>
      loaded.sync(appAtomRegistry.get(liveIndexAtom) ?? index, {
        active: !appAtomRegistry.get(safeModeAtom).active,
      }),
    );
  };

  const answerProbe = (probe: DynamicProbe) => {
    void loadRuntime().then((loaded) => {
      transport.report({
        _tag: "ProbeReply",
        probeId: probe.probeId,
        result: loaded.probe(probe, router.state.location.href),
      });
    });
  };

  controller = {
    safeModeChanged: (mode) => {
      persistSafeMode(storage, mode);
      if (mode.active) runtime?.unloadAll();
      else sync();
    },
  };

  // Registered before any mod code exists, in the capture phase.
  installPanicKey(window, () => enterDynamicSafeMode("panic"));
  installWindowErrorAttribution(window, (attributed) => runtime?.reportWindowError(attributed));

  onDynamicUiStreamEvent((event) => {
    switch (event.type) {
      case "index":
        appAtomRegistry.set(liveIndexAtom, event.index);
        sync();
        return;
      case "probe":
        answerProbe(event.probe);
        return;
      case "storage":
        runtime?.applyStorage(event.modId, event.key, event.value);
        return;
    }
  });

  // Presence: which window is in front, so the server sends probes and waits for mounts there.
  let presenceTimer = 0;
  let lastPresence = "";
  const sendPresence = () => {
    presenceTimer = 0;
    if (appAtomRegistry.get(localEnvironmentIdAtom) === null) return;
    const report: DynamicUiReport = {
      _tag: "Presence",
      visible: document.visibilityState === "visible",
      focusedAt: document.hasFocus() ? new Date().toISOString() : null,
      route: router.state.location.href.slice(0, 2048),
    };
    const key = `${report.visible}:${report.focusedAt !== null}:${report.route}`;
    if (key === lastPresence) return;
    lastPresence = key;
    transport.report(report);
  };
  const schedulePresence = () => {
    if (presenceTimer === 0) presenceTimer = window.setTimeout(sendPresence, PRESENCE_DELAY_MS);
  };
  document.addEventListener("visibilitychange", schedulePresence);
  window.addEventListener("focus", schedulePresence);
  window.addEventListener("blur", schedulePresence);
  router.subscribe("onResolved", schedulePresence);

  let stopStream = () => {};
  appAtomRegistry.subscribe(
    localEnvironmentIdAtom,
    (environmentId) => {
      stopStream();
      stopStream = () => {};
      if (environmentId === null) return;
      stopStream = appAtomRegistry.mount(
        dynamicUiSubscription({
          environmentId,
          input: {
            clientId,
            surface: isElectron ? "desktop" : "web",
            visible: document.visibilityState === "visible",
          },
        }),
      );
      lastPresence = "";
      schedulePresence();
    },
    { immediate: true },
  );
}

/** Removes `dynamic-safe-mode` from the address so a reload does not stay in safe mode. */
function stripSafeModeParam(router: AppRouter, strippedHref: string): void {
  const url = new URL(strippedHref);
  if (isElectron) {
    // Hash history keeps its route in the hash; the parameter sits outside it.
    window.history.replaceState(window.history.state, "", url.href);
    return;
  }
  void router.history.replace(
    `${url.pathname}${url.search}${url.hash}`,
    router.history.location.state,
  );
}
