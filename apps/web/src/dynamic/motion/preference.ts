import * as Schema from "effect/Schema";

import { useMediaQuery } from "../../hooks/useMediaQuery";
import {
  readLocalStorageValue,
  useLocalStorage,
  writeLocalStorageValue,
} from "../../hooks/useLocalStorage";

/** The user's choice in Settings, Dynamic, Motion. Saved on this device. */
export const DynamicMotionSetting = Schema.Literals(["on", "reduced", "off"]);
export type DynamicMotionSetting = typeof DynamicMotionSetting.Type;

/** What actually plays: the full emerge, a 150 ms opacity fade, or nothing. */
export type DynamicMotionLevel = "full" | "reduced" | "off";

const DYNAMIC_MOTION_STORAGE_KEY = "dynamic:motion:v1";
const DEFAULT_DYNAMIC_MOTION_SETTING: DynamicMotionSetting = "on";
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const REDUCED_TRANSPARENCY_QUERY = "(prefers-reduced-transparency: reduce)";

/**
 * The system's Reduce Motion always wins over a "Full" choice. The panel animation setting does
 * not count: it is off by default to save layout work on panel resizes, not as a motion choice.
 */
function resolveDynamicMotionLevel(input: {
  readonly setting: DynamicMotionSetting;
  readonly prefersReducedMotion: boolean;
}): DynamicMotionLevel {
  if (input.setting === "off") return "off";
  if (input.setting === "reduced" || input.prefersReducedMotion) return "reduced";
  return "full";
}

function readDynamicMotionSetting(): DynamicMotionSetting {
  return readLocalStorageValue(
    DYNAMIC_MOTION_STORAGE_KEY,
    DEFAULT_DYNAMIC_MOTION_SETTING,
    DynamicMotionSetting,
  );
}

export function writeDynamicMotionSetting(setting: DynamicMotionSetting): void {
  writeLocalStorageValue(
    DYNAMIC_MOTION_STORAGE_KEY,
    setting,
    DEFAULT_DYNAMIC_MOTION_SETTING,
    DynamicMotionSetting,
  );
}

export function useDynamicMotionSetting() {
  return useLocalStorage(
    DYNAMIC_MOTION_STORAGE_KEY,
    DEFAULT_DYNAMIC_MOTION_SETTING,
    DynamicMotionSetting,
  );
}

/** The same level as `readDynamicMotionLevel`, kept current for React (mods' `useReducedMotion`). */
export function useDynamicMotionLevel(): DynamicMotionLevel {
  const [setting] = useDynamicMotionSetting();
  const prefersReducedMotion = useMediaQuery(REDUCED_MOTION_QUERY);
  return resolveDynamicMotionLevel({ setting, prefersReducedMotion });
}

function matches(query: string): boolean {
  return typeof window !== "undefined" && window.matchMedia?.(query).matches === true;
}

/** Read at the moment an animation starts, so a settings change applies to the next one. */
export function readDynamicMotionLevel(): DynamicMotionLevel {
  return resolveDynamicMotionLevel({
    setting: readDynamicMotionSetting(),
    prefersReducedMotion: matches(REDUCED_MOTION_QUERY),
  });
}

export function prefersReducedTransparency(): boolean {
  return matches(REDUCED_TRANSPARENCY_QUERY);
}
