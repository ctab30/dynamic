import { isMacPlatform } from "@t3tools/shared/keybindingMatching";

import { SAFE_MODE_OFF, type DynamicSafeMode, type DynamicSafeModeReason } from "../store";

/**
 * Safe mode (docs/dynamic/ENGINE_SPEC.md §9.4-9.5) is per session and changes nothing on the
 * server: no bundles, no blob imports, no mod CSS. The ways in that run before any mod loads live
 * here: the URL parameter, the session flag, the crash-loop sentinel and the panic key.
 */

/** The contract with the desktop shell, which appends it to the app URL (WP-F). */
const DYNAMIC_SAFE_MODE_PARAM = "dynamic-safe-mode";
const SESSION_KEY = "dynamic:safe-mode";
const BOOT_KEY = "dynamic:boot";
/** A boot that keeps mods active this long without the page going away is healthy. */
export const DYNAMIC_HEALTHY_BOOT_MS = 10_000;
/** Unhealthy boots in a row before the next one starts in safe mode. */
const CRASH_LOOP_BOOTS = 2;

export interface DynamicBootRecord {
  readonly at: string;
  readonly mods: ReadonlyArray<string>;
  readonly healthy: boolean;
  /** Unhealthy boots in a row, this one included. */
  readonly streak: number;
}

/** The desktop shell names why it reloaded with mods off, so the banner can say so. */
const PARAM_REASONS: Readonly<Record<string, DynamicSafeModeReason>> = {
  "1": "url",
  crash: "crash-loop",
  unresponsive: "unresponsive",
};

/** Why `href` asks for safe mode, if it does, and the address without the parameter. */
export function readSafeModeParam(href: string): {
  readonly reason: DynamicSafeModeReason | null;
  readonly strippedHref: string | null;
} {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return { reason: null, strippedHref: null };
  }
  const value = url.searchParams.get(DYNAMIC_SAFE_MODE_PARAM);
  if (value === null) return { reason: null, strippedHref: null };
  url.searchParams.delete(DYNAMIC_SAFE_MODE_PARAM);
  return {
    reason: Object.hasOwn(PARAM_REASONS, value) ? PARAM_REASONS[value]! : null,
    strippedHref: url.href,
  };
}

const SAFE_MODE_REASONS = new Set<DynamicSafeModeReason>([
  "url",
  "crash-loop",
  "panic",
  "user",
  "unresponsive",
]);

function parseSessionFlag(raw: string | null): DynamicSafeMode | null {
  if (raw === null) return null;
  try {
    const parsed = JSON.parse(raw) as { reason?: unknown; pausedModIds?: unknown };
    const reason = SAFE_MODE_REASONS.has(parsed.reason as DynamicSafeModeReason)
      ? (parsed.reason as DynamicSafeModeReason)
      : "user";
    const paused = Array.isArray(parsed.pausedModIds)
      ? parsed.pausedModIds.filter((id): id is string => typeof id === "string")
      : [];
    return { active: true, reason, pausedModIds: paused };
  } catch {
    return { active: true, reason: "user", pausedModIds: [] };
  }
}

function parseBootRecord(raw: string | null): DynamicBootRecord | null {
  if (raw === null) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<DynamicBootRecord>;
    if (typeof parsed.healthy !== "boolean" || typeof parsed.streak !== "number") return null;
    return {
      at: typeof parsed.at === "string" ? parsed.at : "",
      mods: Array.isArray(parsed.mods) ? parsed.mods.filter((id) => typeof id === "string") : [],
      healthy: parsed.healthy,
      streak: parsed.streak,
    };
  } catch {
    return null;
  }
}

/**
 * The session's starting state. The URL wins, then a flag this session already set, then the
 * crash-loop sentinel left by earlier boots.
 */
export function decideInitialSafeMode(input: {
  readonly urlReason: DynamicSafeModeReason | null;
  readonly sessionFlag: string | null;
  readonly bootRecord: string | null;
}): DynamicSafeMode {
  const boot = parseBootRecord(input.bootRecord);
  const pausedFromBoot = boot?.mods ?? [];
  if (input.urlReason !== null)
    return { active: true, reason: input.urlReason, pausedModIds: pausedFromBoot };
  const session = parseSessionFlag(input.sessionFlag);
  if (session) return session;
  if (boot && !boot.healthy && boot.streak >= CRASH_LOOP_BOOTS) {
    return { active: true, reason: "crash-loop", pausedModIds: boot.mods };
  }
  return SAFE_MODE_OFF;
}

export interface SafeModeStorage {
  readonly session: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  readonly local: Pick<Storage, "getItem" | "setItem" | "removeItem">;
}

export function readSafeModeInputs(storage: SafeModeStorage) {
  return {
    sessionFlag: storage.session.getItem(SESSION_KEY),
    bootRecord: storage.local.getItem(BOOT_KEY),
  };
}

export function persistSafeMode(storage: SafeModeStorage, mode: DynamicSafeMode): void {
  if (mode.active) {
    storage.session.setItem(
      SESSION_KEY,
      JSON.stringify({ reason: mode.reason, pausedModIds: mode.pausedModIds }),
    );
  } else {
    storage.session.removeItem(SESSION_KEY);
    // Turning mods back on starts the crash-loop count over.
    storage.local.removeItem(BOOT_KEY);
  }
}

/** Written before mods activate. The record turns healthy after `DYNAMIC_HEALTHY_BOOT_MS`. */
export function recordBootActivation(
  storage: SafeModeStorage,
  mods: ReadonlyArray<string>,
  now: Date,
): DynamicBootRecord {
  const previous = parseBootRecord(storage.local.getItem(BOOT_KEY));
  const record: DynamicBootRecord = {
    at: now.toISOString(),
    mods,
    healthy: false,
    streak: previous && !previous.healthy ? previous.streak + 1 : 1,
  };
  storage.local.setItem(BOOT_KEY, JSON.stringify(record));
  return record;
}

export function markBootHealthy(storage: SafeModeStorage): void {
  const record = parseBootRecord(storage.local.getItem(BOOT_KEY));
  if (!record || record.healthy) return;
  storage.local.setItem(BOOT_KEY, JSON.stringify({ ...record, healthy: true, streak: 0 }));
}

/** ⌘⌥⇧. on macOS, Ctrl+Alt+Shift+. elsewhere. */
export function isPanicKey(event: KeyboardEvent, platform: string): boolean {
  const primary = isMacPlatform(platform) ? event.metaKey : event.ctrlKey;
  return primary && event.altKey && event.shiftKey && event.code === "Period" && !event.repeat;
}

/** Listens in the capture phase on the window, ahead of anything a mod registers. */
export function installPanicKey(target: Window, onPanic: () => void): () => void {
  const listener = (event: KeyboardEvent) => {
    if (!isPanicKey(event, target.navigator.platform)) return;
    event.preventDefault();
    event.stopPropagation();
    onPanic();
  };
  target.addEventListener("keydown", listener, true);
  return () => target.removeEventListener("keydown", listener, true);
}
