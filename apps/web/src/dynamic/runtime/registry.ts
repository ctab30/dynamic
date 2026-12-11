import {
  DYNAMIC_MOD_LIMITS,
  resolveDynamicCapabilityDecision,
  type DynamicCapability,
  type DynamicContribution,
  type DynamicLiveMod,
  type DynamicProbe,
  type DynamicProbeResult,
  type DynamicRuntimeError,
  type DynamicRuntimeErrorPhase,
  type DynamicUiGetBundleResult,
  type DynamicUiIndex,
  type DynamicUiReport,
  DYNAMIC_EMPTY_POLICIES,
} from "@t3tools/contracts";
import type { Json, ModContext } from "@t3tools/shared/dynamic/hostApi";
import type { AnyRouter } from "@tanstack/react-router";
import type { AtomRegistry } from "effect/reactivity";

import { createHostEventHub } from "../host/events";
import { createHostApi, type HostApi } from "../host/index";
import {
  hostModule,
  loadIconComponents,
  preloadHostModules,
  requiredSpecifiers,
} from "../host/modules";
import { createPermissionGate, type PermissionServices } from "../host/permissions";
import { createModStorage, type ModStorageTransport } from "../host/storage";
import {
  EMPTY_OVERRIDE_CHAIN,
  EMPTY_RENDER_ENTRIES,
  emitItemLifecycle,
  getDynamicPanelHost,
  modRuntimeAtom,
  overrideAtom,
  readItemDecorators,
  runSwapTransition,
  slotAtom,
  surfacesAtom,
  type DynamicAnchorMount,
  type DynamicCommandEntry,
  type DynamicComponent,
  type DynamicIconComponent,
  type DynamicItemPhase,
  type DynamicModRuntime,
  type DynamicOverrideChain,
  type DynamicPageEntry,
  type DynamicPanelEntry,
  type DynamicPropsEntry,
  type DynamicRenderEntry,
  type DynamicSwapKind,
} from "../store";
import { createAnchorController, type AnchorTarget } from "./anchors";
import { applyModCss, modSheet, removeModCss } from "./css";
import { runEffect, type EffectRun } from "./effects";
import { errorMessage, mergeRuntimeError, toRuntimeError, type AttributedError } from "./errors";
import { inspectDocument } from "./inspect";
import {
  createModTimers,
  DynamicLoadError,
  isDynamicLoadError,
  evaluateMod,
  importModuleFactories,
  linkContributions,
  type LinkedContribution,
  type ModTimers,
} from "./loader";
import { contributionMounts, cssMount, unstyledClasses } from "./mountReport";

/**
 * The mod registry (docs/dynamic/ENGINE_SPEC.md §4.2, §6): turns each pushed index into loaded
 * revisions and writes the slot, override and surface atoms. A new revision is fully loaded and
 * linked before one publish replaces the old one; a failed update keeps the old one live.
 */

export interface DynamicRuntimeTransport {
  readonly getBundle: (hash: string) => Promise<DynamicUiGetBundleResult>;
  /** Fire and forget; the server rate-limits per client. */
  readonly report: (report: DynamicUiReport) => void;
  readonly storage: ModStorageTransport;
  /** "Always allow for this mod". */
  readonly allowForMod: (modId: string, capability: DynamicCapability) => Promise<void>;
}

export interface DynamicRuntimeOptions {
  readonly registry: AtomRegistry.AtomRegistry;
  readonly transport: DynamicRuntimeTransport;
  readonly document?: Document;
  readonly router?: AnyRouter | null;
  /** Delay before the mount report, after the swap has painted. Defaults to two frames. */
  readonly settle?: () => Promise<void>;
}

export interface DynamicRuntimeSnapshot {
  readonly mods: ReadonlyArray<{ readonly modId: string; readonly revision: number }>;
  readonly timers: number;
  readonly anchorMounts: number;
  readonly sheets: number;
}

interface LoadedRevision {
  readonly modId: string;
  readonly revision: number;
  readonly bundleHash: string;
  live: DynamicLiveMod;
  readonly linked: ReadonlyArray<LinkedContribution>;
  readonly css: string | null;
  readonly timers: ModTimers;
  readonly abort: AbortController;
  readonly cleanups: Set<() => void>;
  readonly host: HostApi;
  readonly icons: Readonly<Record<string, unknown>> | null;
  effects: ReadonlyArray<{ readonly key: string; readonly run: EffectRun }>;
  readonly failed: Set<string>;
}

const RENDER_ITEM_KINDS = new Set<DynamicContribution["kind"]>(["slot", "anchor", "panel", "page"]);
const LEAVE_FALLBACK_MS = 1_500;
const SETTLE_FALLBACK_MS = 2_000;
const REPORT_FLUSH_MS = 150;

const itemKeyOf = (modId: string, contributionKey: string) => `${modId}:${contributionKey}`;

/**
 * The entry file of a bundle. Neither the bundle reply nor the index names it, so: the manifest
 * default `mod.tsx` (or `.ts`), else the first file, which the compiler writes first.
 */
function resolveBundleEntry(files: Readonly<Record<string, string>>): string | null {
  for (const candidate of ["mod.tsx", "mod.ts"]) {
    if (Object.hasOwn(files, candidate)) return candidate;
  }
  return Object.keys(files)[0] ?? null;
}

const sameList = <T>(a: ReadonlyArray<T>, b: ReadonlyArray<T>) =>
  a.length === b.length && a.every((value, index) => value === b[index]);

function twoFrames(view: Window): Promise<void> {
  // A hidden window has no frames, so a timer caps the wait.
  return new Promise((resolve) => {
    const timer = view.setTimeout(resolve, 250);
    view.requestAnimationFrame(() =>
      view.requestAnimationFrame(() => {
        view.clearTimeout(timer);
        resolve();
      }),
    );
  });
}

export function createDynamicRuntime(options: DynamicRuntimeOptions) {
  const { registry, transport } = options;
  const doc = options.document ?? document;
  const view = doc.defaultView ?? window;
  const router = options.router ?? null;
  const settle = options.settle ?? (() => twoFrames(view));

  let index: DynamicUiIndex | null = null;
  let booting = true;
  let disposed = false;
  const mods = new Map<string, LoadedRevision>();
  const loading = new Map<string, { readonly bundleHash: string; readonly done: Promise<void> }>();
  const bundles = new Map<string, DynamicUiGetBundleResult>();
  const phases = new Map<string, DynamicItemPhase>();
  const leaving = new Map<string, { readonly entry: DynamicRenderEntry; readonly timer: number }>();
  const entryCache = new Map<string, DynamicRenderEntry>();
  const callbacks = new Map<
    string,
    { readonly onSettled: () => void; readonly onLeft: () => void }
  >();
  let anchorMounts: ReadonlyArray<DynamicAnchorMount> = [];
  const publishedSlots = new Map<string, ReadonlyArray<DynamicRenderEntry>>();
  const publishedOverrides = new Map<string, DynamicOverrideChain>();
  let publishedKeys = new Set<string>();

  const permissions: PermissionServices = {
    policies: () => index?.policies ?? DYNAMIC_EMPTY_POLICIES,
    allowForMod: transport.allowForMod,
  };
  const gate = createPermissionGate(permissions);
  const storage = createModStorage(transport.storage, (modId, error) =>
    reportError(modId, mods.get(modId)?.revision ?? 0, toRuntimeError(error, "async")),
  );
  const events = createHostEventHub({
    registry,
    subscribeRoute: router
      ? (listener) => router.subscribe("onResolved", () => listener(router.state.location.pathname))
      : null,
  });

  // ── Errors and reports ──

  const pendingErrors = new Map<
    string,
    { modId: string; revision: number; errors: ReadonlyArray<DynamicRuntimeError> }
  >();
  let flushTimer = 0;

  const flushErrors = () => {
    flushTimer = 0;
    for (const batch of pendingErrors.values()) {
      if (batch.revision > 0) {
        transport.report({
          _tag: "Errors",
          modId: batch.modId,
          revision: batch.revision,
          errors: batch.errors,
        });
      }
    }
    pendingErrors.clear();
  };

  // Deferred: render errors arrive mid-render, where an atom write would update other components.
  function reportError(modId: string, revision: number, error: DynamicRuntimeError): void {
    if (disposed) return;
    queueMicrotask(() => {
      const atom = modRuntimeAtom(modId);
      const current = registry.get(atom);
      registry.set(atom, {
        ...current,
        errors: mergeRuntimeError(current.errors, { ...error, revision }),
      });
    });
    const key = `${modId}@${revision}`;
    const batch = pendingErrors.get(key);
    pendingErrors.set(key, {
      modId,
      revision,
      errors: mergeRuntimeError(batch?.errors ?? [], error),
    });
    if (flushTimer === 0) flushTimer = view.setTimeout(flushErrors, REPORT_FLUSH_MS);
  }

  const setModRuntime = (modId: string, patch: Partial<DynamicModRuntime>) => {
    const atom = modRuntimeAtom(modId);
    registry.set(atom, { ...registry.get(atom), ...patch });
  };

  // ── Items ──

  const callbacksFor = (itemKey: string) => {
    let entry = callbacks.get(itemKey);
    if (!entry) {
      entry = {
        onSettled: () => {
          if (phases.get(itemKey) !== "entering") return;
          phases.set(itemKey, "settled");
          publish();
          const item = entryCache.get(itemKey);
          if (item) emitItemLifecycle({ type: "settled", item });
        },
        onLeft: () => {
          const left = leaving.get(itemKey);
          if (!left) return;
          view.clearTimeout(left.timer);
          leaving.delete(itemKey);
          callbacks.delete(itemKey);
          entryCache.delete(itemKey);
          publish();
        },
      };
      callbacks.set(itemKey, entry);
    }
    return entry;
  };

  function renderEntry(mod: LoadedRevision, linked: LinkedContribution): DynamicRenderEntry {
    const itemKey = itemKeyOf(mod.modId, linked.key);
    const phase = phases.get(itemKey) ?? "settled";
    const cached = entryCache.get(itemKey);
    if (
      cached &&
      cached.revision === mod.revision &&
      cached.Component === linked.value &&
      cached.state === mod.live.state &&
      cached.modName === mod.live.name &&
      cached.phase === phase
    ) {
      return cached;
    }
    const { onSettled, onLeft } = callbacksFor(itemKey);
    const base: DynamicRenderEntry = {
      key: itemKey,
      modId: mod.modId,
      modName: mod.live.name,
      revision: mod.revision,
      contribution: linked.contribution,
      contributionKey: linked.key,
      state: mod.live.state,
      phase,
      animate: cached?.animate ?? !booting,
      onSettled,
      onLeft,
      Component: linked.value as DynamicComponent,
      order: "order" in linked.contribution ? (linked.contribution.order ?? 0) : 0,
      report: (error, info) => {
        mod.failed.add(itemKey);
        reportError(
          mod.modId,
          mod.revision,
          toRuntimeError(error, "render", {
            componentStack: info?.componentStack,
            contributionKey: linked.key,
          }),
        );
      },
    };
    const icon = (name: string | undefined): DynamicIconComponent | null =>
      name && mod.icons && mod.icons[name] ? (mod.icons[name] as DynamicIconComponent) : null;
    let entry: DynamicRenderEntry = base;
    if (linked.contribution.kind === "panel") {
      const panel: DynamicPanelEntry = {
        ...base,
        panelId: linked.contribution.id,
        title: linked.contribution.title,
        Icon: icon(linked.contribution.icon),
      };
      entry = panel;
    } else if (linked.contribution.kind === "page") {
      const page: DynamicPageEntry = {
        ...base,
        pageId: linked.contribution.id,
        title: linked.contribution.title,
        Icon: icon(linked.contribution.icon),
        nav: linked.contribution.nav ?? "none",
      };
      entry = page;
    }
    entryCache.set(itemKey, entry);
    return entry;
  }

  const modOrder = () => new Map((index?.live ?? []).map((mod, position) => [mod.id, position]));

  function orderedMods(): LoadedRevision[] {
    const order = modOrder();
    return [...mods.values()].toSorted(
      (a, b) => (order.get(a.modId) ?? Infinity) - (order.get(b.modId) ?? Infinity),
    );
  }

  const byOrder = <T extends { readonly order: number }>(entries: T[]) =>
    entries.toSorted((a, b) => a.order - b.order);

  const runCommandEntry = (mod: LoadedRevision, linked: LinkedContribution) => async () => {
    try {
      await (linked.value as (host: HostApi) => unknown)(mod.host);
    } catch (error) {
      reportError(
        mod.modId,
        mod.revision,
        toRuntimeError(error, "event", { contributionKey: linked.key }),
      );
    }
  };

  const anchors = createAnchorController(doc, {
    onMounts: (mounts) => {
      anchorMounts = mounts;
      writeSurfaces();
    },
    onInvalidSelector: (entry, error) =>
      reportError(
        entry.modId,
        entry.revision,
        toRuntimeError(error, "link", { contributionKey: entry.contributionKey }),
      ),
  });

  let currentSurfaces = {
    panels: [] as ReadonlyArray<DynamicPanelEntry>,
    pages: [] as ReadonlyArray<DynamicPageEntry>,
    commands: [] as ReadonlyArray<DynamicCommandEntry>,
    settings: EMPTY_RENDER_ENTRIES,
  };
  const commandCache = new Map<
    string,
    { readonly revision: number; readonly entry: DynamicCommandEntry }
  >();

  function writeSurfaces(): void {
    registry.set(surfacesAtom, { anchors: anchorMounts, ...currentSurfaces });
  }

  function publish(): void {
    if (disposed) return;
    const slots = new Map<string, DynamicRenderEntry[]>();
    const overrides = new Map<
      string,
      {
        before: DynamicRenderEntry[];
        after: DynamicRenderEntry[];
        props: DynamicPropsEntry[];
        wraps: DynamicRenderEntry[];
      }
    >();
    const anchorTargets: AnchorTarget[] = [];
    const panels: DynamicPanelEntry[] = [];
    const pages: DynamicPageEntry[] = [];
    const commands: DynamicCommandEntry[] = [];
    const settings: DynamicRenderEntry[] = [];
    const keys = new Set<string>();
    const chainFor = (target: string) => {
      let chain = overrides.get(target);
      if (!chain) {
        chain = { before: [], after: [], props: [], wraps: [] };
        overrides.set(target, chain);
      }
      return chain;
    };
    const place = (entry: DynamicRenderEntry) => {
      const { contribution } = entry;
      switch (contribution.kind) {
        case "slot": {
          const list = slots.get(contribution.slot) ?? [];
          list.push(entry);
          slots.set(contribution.slot, list);
          return;
        }
        case "override":
          if (contribution.mode === "before") chainFor(contribution.target).before.push(entry);
          else if (contribution.mode === "after") chainFor(contribution.target).after.push(entry);
          else if (contribution.mode === "wrap" || contribution.mode === "replace") {
            chainFor(contribution.target).wraps.push(entry);
          }
          return;
        case "anchor":
          anchorTargets.push({
            entry,
            selector: contribution.selector,
            placement: contribution.placement,
            ...(contribution.limit === undefined ? {} : { limit: contribution.limit }),
          });
          return;
        case "panel":
          panels.push(entry as DynamicPanelEntry);
          return;
        case "page":
          pages.push(entry as DynamicPageEntry);
          return;
        case "settings":
          settings.push(entry);
          return;
        default:
          return;
      }
    };

    for (const mod of orderedMods()) {
      for (const linked of mod.linked) {
        const { contribution } = linked;
        if (contribution.kind === "effect") continue;
        const itemKey = itemKeyOf(mod.modId, linked.key);
        if (contribution.kind === "command") {
          const cached = commandCache.get(itemKey);
          let command = cached?.entry;
          if (
            !command ||
            cached?.revision !== mod.revision ||
            command.title !== contribution.title ||
            command.modName !== mod.live.name
          ) {
            command = {
              key: itemKey,
              modId: mod.modId,
              modName: mod.live.name,
              commandId: contribution.id,
              title: contribution.title,
              keywords: contribution.keywords ?? [],
              run: runCommandEntry(mod, linked),
            };
            commandCache.set(itemKey, { revision: mod.revision, entry: command });
          }
          commands.push(command);
          continue;
        }
        if (contribution.kind === "override" && contribution.mode === "props") {
          chainFor(contribution.target).props.push({
            key: itemKey,
            modId: mod.modId,
            revision: mod.revision,
            order: contribution.order ?? 0,
            map: linked.value as DynamicPropsEntry["map"],
            report: (error) => {
              mod.failed.add(itemKey);
              reportError(
                mod.modId,
                mod.revision,
                toRuntimeError(error, "render", { contributionKey: linked.key }),
              );
            },
          });
          continue;
        }
        keys.add(itemKey);
        const left = leaving.get(itemKey);
        if (left) {
          // Back before its leaving motion ended: it stays, as it is.
          view.clearTimeout(left.timer);
          leaving.delete(itemKey);
          entryCache.delete(itemKey);
          phases.set(itemKey, "settled");
        }
        if (!publishedKeys.has(itemKey) && !phases.has(itemKey)) {
          const animated =
            !booting && readItemDecorators().length > 0 && RENDER_ITEM_KINDS.has(contribution.kind);
          phases.set(itemKey, animated ? "entering" : "settled");
          if (animated) {
            view.setTimeout(() => callbacksFor(itemKey).onSettled(), SETTLE_FALLBACK_MS);
          }
        }
        const entry = renderEntry(mod, linked);
        if (!publishedKeys.has(itemKey) && !left) {
          emitItemLifecycle({ type: "entering", item: entry });
          if (entry.phase === "settled") emitItemLifecycle({ type: "settled", item: entry });
        }
        place(entry);
      }
    }

    // Items that just went away leave with motion when a decorator plays it.
    const animatesLeaving = readItemDecorators().some((decorator) => decorator.animatesLeaving);
    for (const itemKey of publishedKeys) {
      if (keys.has(itemKey) || leaving.has(itemKey)) continue;
      const previous = entryCache.get(itemKey);
      phases.delete(itemKey);
      if (!previous) continue;
      if (animatesLeaving && RENDER_ITEM_KINDS.has(previous.contribution.kind)) {
        const entry = { ...previous, phase: "leaving" as const };
        entryCache.set(itemKey, entry);
        const timer = view.setTimeout(() => callbacksFor(itemKey).onLeft(), LEAVE_FALLBACK_MS);
        leaving.set(itemKey, { entry, timer });
        emitItemLifecycle({ type: "leaving", item: entry });
      } else {
        emitItemLifecycle({ type: "leaving", item: previous });
        entryCache.delete(itemKey);
        callbacks.delete(itemKey);
      }
    }
    for (const { entry } of leaving.values()) place(entry);
    publishedKeys = keys;

    // Slots and override chains: write only what changed, keeping list identities otherwise.
    for (const name of new Set([...publishedSlots.keys(), ...slots.keys()])) {
      const next = byOrder(slots.get(name) ?? []);
      const previous = publishedSlots.get(name) ?? EMPTY_RENDER_ENTRIES;
      if (sameList(previous, next)) continue;
      const value = next.length === 0 ? EMPTY_RENDER_ENTRIES : next;
      registry.set(slotAtom(name), value);
      if (next.length === 0) publishedSlots.delete(name);
      else publishedSlots.set(name, value);
    }
    for (const target of new Set([...publishedOverrides.keys(), ...overrides.keys()])) {
      const draft = overrides.get(target);
      const previous = publishedOverrides.get(target) ?? EMPTY_OVERRIDE_CHAIN;
      if (!draft) {
        if (previous !== EMPTY_OVERRIDE_CHAIN)
          registry.set(overrideAtom(target), EMPTY_OVERRIDE_CHAIN);
        publishedOverrides.delete(target);
        continue;
      }
      const keep = <T>(prev: ReadonlyArray<T>, next: ReadonlyArray<T>) =>
        sameList(prev, next) ? prev : next;
      const next: DynamicOverrideChain = {
        before: keep(previous.before, byOrder(draft.before)),
        after: keep(previous.after, byOrder(draft.after)),
        props: keep(previous.props, byOrder(draft.props)),
        wraps: keep(previous.wraps, draft.wraps),
      };
      if (
        next.before === previous.before &&
        next.after === previous.after &&
        next.props === previous.props &&
        next.wraps === previous.wraps
      ) {
        continue;
      }
      registry.set(overrideAtom(target), next);
      publishedOverrides.set(target, next);
    }

    for (const key of commandCache.keys()) {
      if (!commands.some((command) => command.key === key)) commandCache.delete(key);
    }
    const nextSurfaces = {
      panels: sameList(currentSurfaces.panels, panels) ? currentSurfaces.panels : panels,
      pages: sameList(currentSurfaces.pages, pages) ? currentSurfaces.pages : pages,
      commands: sameList(currentSurfaces.commands, commands) ? currentSurfaces.commands : commands,
      settings: sameList(currentSurfaces.settings, settings) ? currentSurfaces.settings : settings,
    };
    const surfacesChanged = Object.entries(nextSurfaces).some(
      ([key, value]) => currentSurfaces[key as keyof typeof currentSurfaces] !== value,
    );
    currentSurfaces = nextSurfaces;
    anchors.setAnchors(anchorTargets);
    if (surfacesChanged) writeSurfaces();
  }

  // ── Revisions ──

  function disposeRevision(mod: LoadedRevision): void {
    const steps: Array<() => void> = [
      () => mod.abort.abort(),
      ...mod.effects.map(
        ({ run }) =>
          () =>
            run.dispose(),
      ),
      ...[...mod.cleanups].map((cleanup) => cleanup),
      () => mod.timers.dispose(),
    ];
    for (const step of steps) {
      try {
        step();
      } catch (error) {
        reportError(mod.modId, mod.revision, toRuntimeError(error, "event"));
      }
    }
    mod.cleanups.clear();
    mod.effects = [];
  }

  function decision(mod: DynamicLiveMod, capability: DynamicCapability) {
    return resolveDynamicCapabilityDecision(permissions.policies(), {
      modId: mod.id,
      originKind: mod.origin.kind,
      capability,
    });
  }

  async function prepareRevision(live: DynamicLiveMod): Promise<LoadedRevision | null> {
    const blocked = await gate.approveLoad(
      { modId: live.id, modName: live.name, originKind: live.origin.kind, revision: live.revision },
      live.capabilities,
    );
    if (blocked !== null) {
      setModRuntime(live.id, { load: "blocked", blockedReason: blocked });
      return null;
    }
    let bundle = bundles.get(live.bundleHash);
    if (!bundle) {
      try {
        bundle = await transport.getBundle(live.bundleHash);
      } catch (error) {
        throw new DynamicLoadError({
          phase: "load",
          message: `Could not fetch the bundle: ${errorMessage(error)}`,
        });
      }
      bundles.set(live.bundleHash, bundle);
    }
    const entry = resolveBundleEntry(bundle.files);
    if (entry === null)
      throw new DynamicLoadError({
        phase: "load",
        message: "The bundle has no files.",
      });
    let preloaded: ReadonlyMap<string, unknown>;
    try {
      preloaded = await preloadHostModules(requiredSpecifiers(bundle.files));
    } catch (error) {
      throw new DynamicLoadError({ phase: "load", message: errorMessage(error) });
    }
    const factories = await importModuleFactories(bundle.files);
    const icons = live.contributes.some((c) => (c.kind === "panel" || c.kind === "page") && c.icon)
      ? await loadIconComponents()
      : null;

    const abort = new AbortController();
    const cleanups = new Set<() => void>();
    const failed = new Set<string>();
    const report = (error: unknown, phase: DynamicRuntimeErrorPhase) =>
      reportError(live.id, live.revision, toRuntimeError(error, phase));
    const timers = createModTimers(view, (error) => report(error, "async"));
    const context: ModContext = {
      id: live.id,
      revision: live.revision,
      signal: abort.signal,
      log: (...args) => {
        console.info(`[mod ${live.id}@${live.revision}]`, ...args);
      },
      reportError: (error) => report(error, "event"),
    };
    const host = createHostApi(
      {
        modId: live.id,
        modName: live.name,
        revision: live.revision,
        originKind: live.origin.kind,
        context,
        track: (dispose) => {
          cleanups.add(dispose);
          return () => {
            if (!cleanups.delete(dispose)) return;
            dispose();
          };
        },
        reportError: report,
      },
      {
        permissions,
        gate,
        storage,
        events,
        router,
        runCommand: (callerModId, commandId) => runCommand(callerModId, commandId),
      },
    );
    try {
      const exports = evaluateMod({
        entry,
        factories,
        timers,
        resolveExternal: (specifier) =>
          specifier === "@dynamic/host" ? { value: host } : hostModule(specifier, preloaded),
      });
      const linked = linkContributions(exports, live.contributes);
      return {
        modId: live.id,
        revision: live.revision,
        bundleHash: live.bundleHash,
        live,
        linked,
        css: bundle.css,
        timers,
        abort,
        cleanups,
        host,
        icons,
        effects: [],
        failed,
      };
    } catch (error) {
      abort.abort();
      timers.dispose();
      for (const cleanup of cleanups) cleanup();
      throw isDynamicLoadError(error)
        ? error
        : new DynamicLoadError({ phase: "load", message: errorMessage(error) });
    }
  }

  function startEffects(mod: LoadedRevision): void {
    mod.effects = mod.linked
      .filter((linked) => linked.contribution.kind === "effect")
      .map((linked) => ({
        key: linked.key,
        run: runEffect(linked.value as (host: unknown) => unknown, mod.host, {
          onError: (error) => {
            mod.failed.add(linked.key);
            reportError(
              mod.modId,
              mod.revision,
              toRuntimeError(error, "setup", { contributionKey: linked.key }),
            );
          },
          setTimer: (callback, ms) => {
            const id = view.setTimeout(callback, ms);
            return () => view.clearTimeout(id);
          },
        }),
      }));
  }

  function swapKind(
    previous: LoadedRevision | undefined,
    next: LoadedRevision | undefined,
  ): DynamicSwapKind | null {
    const restyles = (mod: LoadedRevision | undefined) =>
      mod !== undefined &&
      (mod.css !== null || mod.linked.some((linked) => linked.contribution.kind === "override"));
    if (!restyles(previous) && !restyles(next)) return null;
    return previous && next ? "override" : next ? "css" : "revert";
  }

  async function activate(next: LoadedRevision): Promise<void> {
    const previous = mods.get(next.modId);
    const swap = () => {
      if (previous) disposeRevision(previous);
      if (next.css) {
        try {
          const allowNetwork =
            next.live.capabilities.includes("network") &&
            decision(next.live, "network") === "allow";
          applyModCss(doc, next.modId, next.css, { allowNetwork });
        } catch (error) {
          reportError(next.modId, next.revision, toRuntimeError(error, "css"));
          removeModCss(doc, next.modId);
        }
      } else {
        removeModCss(doc, next.modId);
      }
      mods.set(next.modId, next);
      publish();
    };
    const kind = swapKind(previous, next);
    if (kind === null || booting) swap();
    else await runSwapTransition(swap, kind);
    startEffects(next);
    setModRuntime(next.modId, {
      load: "loaded",
      loadedRevision: next.revision,
      blockedReason: null,
      errors: registry
        .get(modRuntimeAtom(next.modId))
        .errors.filter((error) => error.revision >= next.revision),
    });
    if (!booting && !previous && next.live.state === "pending-add") {
      for (const linked of next.linked) {
        if (linked.contribution.kind === "panel" && linked.contribution.openOnAdd !== false) {
          getDynamicPanelHost()?.open(next.modId, linked.contribution.id);
          break;
        }
      }
    }
    void reportMounted(next);
  }

  async function reportMounted(mod: LoadedRevision): Promise<void> {
    await Promise.all([settle(), ...mod.effects.map(({ run }) => run.ready)]);
    if (disposed || mods.get(mod.modId) !== mod) return;
    const contributions = mod.linked.map((linked) => {
      const itemKey = itemKeyOf(mod.modId, linked.key);
      return {
        key: linked.key,
        itemKey,
        contribution: linked.contribution,
        failed: mod.failed.has(itemKey) || mod.failed.has(linked.key),
      };
    });
    transport.report({
      _tag: "Mounted",
      modId: mod.modId,
      revision: mod.revision,
      contributions: contributionMounts(doc, contributions, anchors.matchCount),
      css: cssMount(doc, modSheet(mod.modId)),
      unstyledClasses: unstyledClasses(doc, mod.modId),
    });
  }

  async function unload(modId: string): Promise<void> {
    const mod = mods.get(modId);
    if (!mod) return;
    const swap = () => {
      disposeRevision(mod);
      removeModCss(doc, modId);
      mods.delete(modId);
      storage.forget(modId);
      publish();
    };
    const kind = swapKind(mod, undefined);
    if (kind === null) swap();
    else await runSwapTransition(swap, kind);
    const panelHost = getDynamicPanelHost();
    for (const linked of mod.linked) {
      if (linked.contribution.kind === "panel") panelHost?.close(modId, linked.contribution.id);
    }
    setModRuntime(modId, { load: "idle", loadedRevision: null });
  }

  function load(live: DynamicLiveMod): Promise<void> {
    const existing = loading.get(live.id);
    if (existing?.bundleHash === live.bundleHash) return existing.done;
    if (!mods.has(live.id)) setModRuntime(live.id, { load: "loading" });
    const done = prepareRevision(live).then(
      async (prepared) => {
        if (loading.get(live.id)?.done !== done) {
          if (prepared) disposeRevision(prepared);
          return;
        }
        loading.delete(live.id);
        const wanted = desired.get(live.id);
        if (!prepared || disposed || wanted?.bundleHash !== live.bundleHash) {
          if (prepared) disposeRevision(prepared);
          return;
        }
        await activate(prepared);
      },
      (error: unknown) => {
        if (loading.get(live.id)?.done === done) loading.delete(live.id);
        const phase = isDynamicLoadError(error) ? error.phase : "load";
        reportError(live.id, live.revision, toRuntimeError(error, phase));
        setModRuntime(live.id, { load: mods.has(live.id) ? "loaded" : "failed" });
      },
    );
    loading.set(live.id, { bundleHash: live.bundleHash, done });
    return done;
  }

  let desired = new Map<string, DynamicLiveMod>();

  function unloadAll(): void {
    desired = new Map();
    loading.clear();
    for (const mod of mods.values()) {
      disposeRevision(mod);
      removeModCss(doc, mod.modId);
      storage.forget(mod.modId);
      setModRuntime(mod.modId, { load: "idle", loadedRevision: null });
    }
    mods.clear();
    for (const { timer } of leaving.values()) view.clearTimeout(timer);
    leaving.clear();
    publish();
  }

  function runCommand(callerModId: string, commandId: string): void {
    const [modId, id] = commandId.includes("/")
      ? commandId.split("/", 2)
      : [callerModId, commandId];
    const command = currentSurfaces.commands.find(
      (entry) => entry.modId === modId && entry.commandId === id,
    );
    if (!command) throw new Error(`No command "${commandId}" is loaded.`);
    void command.run();
  }

  return {
    /**
     * Brings the loaded mods in line with `next`. Resolves when the loads it started settle.
     * With `active` false (safe mode, mods off) everything unloads.
     */
    async sync(next: DynamicUiIndex, options: { readonly active: boolean }): Promise<void> {
      if (disposed) return;
      index = next;
      const live =
        options.active && next.modsEnabled
          ? next.live
              .filter((mod) => mod.status !== "quarantined")
              .slice(0, DYNAMIC_MOD_LIMITS.liveMods)
          : [];
      desired = new Map(live.map((mod) => [mod.id, mod]));
      const work: Promise<void>[] = [];
      for (const modId of mods.keys()) {
        if (!desired.has(modId)) work.push(unload(modId));
      }
      for (const modId of loading.keys()) {
        if (!desired.has(modId)) loading.delete(modId);
      }
      let metadataChanged = false;
      for (const mod of live) {
        const loaded = mods.get(mod.id);
        if (loaded && loaded.revision === mod.revision && loaded.bundleHash === mod.bundleHash) {
          if (loaded.live !== mod) {
            loaded.live = mod;
            metadataChanged = true;
          }
          if (loading.has(mod.id)) loading.delete(mod.id);
          continue;
        }
        work.push(load(mod));
      }
      if (metadataChanged) publish();
      await Promise.allSettled(work);
      booting = false;
    },

    /** Unloads every mod now, without waiting for motion: the panic key and safe mode. */
    unloadAll,

    probe(probe: DynamicProbe, route: string): DynamicProbeResult {
      try {
        return inspectDocument(doc, probe, route);
      } catch (error) {
        return { kind: "error", message: errorMessage(error).slice(0, 2000) };
      }
    },

    applyStorage(modId: string, key: string, value: Json): void {
      storage.applyRemote(modId, key, value);
    },

    reportWindowError({ location, error }: AttributedError): void {
      reportError(location.modId, location.revision, error);
    },

    snapshot(): DynamicRuntimeSnapshot {
      return {
        mods: [...mods.values()].map((mod) => ({ modId: mod.modId, revision: mod.revision })),
        timers: [...mods.values()].reduce((sum, mod) => sum + mod.timers.active(), 0),
        anchorMounts: doc.querySelectorAll("[data-dynamic-mount]").length,
        sheets: [...mods.keys()].filter((modId) => modSheet(modId) !== null).length,
      };
    },

    dispose(): void {
      unloadAll();
      anchors.dispose();
      events.dispose();
      if (flushTimer !== 0) view.clearTimeout(flushTimer);
      flushErrors();
      disposed = true;
    },
  };
}

export type DynamicRuntime = ReturnType<typeof createDynamicRuntime>;
