import * as Schema from "effect/Schema";

import { readLocalStorageValue, useLocalStorage } from "../../hooks/useLocalStorage";
import { getClientSettings } from "../../hooks/useSettings";

/** The user's choice in Settings, Dynamic, Motion. Saved on this device. */
export const DynamicMotionSetting = Schema.Literals(["on", "reduced", "off"]);
export type DynamicMotionSetting = typeof DynamicMotionSetting.Type;

/** What actually plays: the full emerge, a 150 ms opacity fade, or nothing. */
export type DynamicMotionLevel = "full" | "reduced" | "off";

const DYNAMIC_MOTION_STORAGE_KEY = "dynamic:motion:v1";
const DEFAULT_DYNAMIC_MOTION_SETTING: DynamicMotionSetting = "on";
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const REDUCED_TRANSPARENCY_QUERY = "(prefers-reduced-transparency: reduce)";

function resolveDynamicMotionLevel(input: {
  readonly setting: DynamicMotionSetting;
  readonly prefersReducedMotion: boolean;
  readonly panelAnimationsOn: boolean;
}): DynamicMotionLevel {
  if (input.setting === "off") return "off";
  if (input.setting === "reduced" || input.prefersReducedMotion || !input.panelAnimationsOn) {
    return "reduced";
  }
  return "full";
}

function readDynamicMotionSetting(): DynamicMotionSetting {
  return readLocalStorageValue(
    DYNAMIC_MOTION_STORAGE_KEY,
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

function matches(query: string): boolean {
  return typeof window !== "undefined" && window.matchMedia?.(query).matches === true;
}

/** Read at the moment an animation starts, so a settings change applies to the next one. */
export function readDynamicMotionLevel(): DynamicMotionLevel {
  return resolveDynamicMotionLevel({
    setting: readDynamicMotionSetting(),
    prefersReducedMotion: matches(REDUCED_MOTION_QUERY),
    panelAnimationsOn: getClientSettings().panelAnimationDurationMs > 0,
  });
}

export function prefersReducedTransparency(): boolean {
  return matches(REDUCED_TRANSPARENCY_QUERY);
}
