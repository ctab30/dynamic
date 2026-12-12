export const WALKTHROUGH_STEPS = ["intro", "todo", "keep", "history", "finish"] as const;

export type WalkthroughStepId = (typeof WALKTHROUGH_STEPS)[number];

export type WalkthroughSeen = "dismissed" | "completed";

export interface WalkthroughState {
  readonly open: boolean;
  readonly step: WalkthroughStepId;
}

export const WALKTHROUGH_SEEN_KEY = "dynamic:walkthrough:v1";

export const WALKTHROUGH_OPEN_EVENT = "dynamic-walkthrough-open";

export const closedWalkthrough: WalkthroughState = { open: false, step: "intro" };

export interface WalkthroughStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function openWalkthrough(): WalkthroughState {
  return { open: true, step: "intro" };
}

export function advanceWalkthrough(state: WalkthroughState): WalkthroughState {
  const index = WALKTHROUGH_STEPS.indexOf(state.step);
  const next = WALKTHROUGH_STEPS[index + 1];
  if (next === undefined) return { open: false, step: state.step };
  return { open: true, step: next };
}

export function retreatWalkthrough(state: WalkthroughState): WalkthroughState {
  const index = WALKTHROUGH_STEPS.indexOf(state.step);
  const previous = WALKTHROUGH_STEPS[index - 1];
  if (previous === undefined) return state;
  return { open: true, step: previous };
}

export function closeWalkthrough(state: WalkthroughState): WalkthroughState {
  return { open: false, step: state.step };
}

export function walkthroughStepNumber(step: WalkthroughStepId): number {
  return WALKTHROUGH_STEPS.indexOf(step) + 1;
}

export function readWalkthroughSeen(storage: WalkthroughStorage): WalkthroughSeen | null {
  try {
    const value = storage.getItem(WALKTHROUGH_SEEN_KEY);
    return value === "dismissed" || value === "completed" ? value : null;
  } catch {
    return "dismissed";
  }
}

export function writeWalkthroughSeen(storage: WalkthroughStorage, seen: WalkthroughSeen): void {
  try {
    storage.setItem(WALKTHROUGH_SEEN_KEY, seen);
  } catch {
    // A private window that blocks storage still has the palette and the Views page.
  }
}

/** The first-run chip shows once. Dismiss and completion both hide it for good. */
export function shouldShowWalkthroughPrompt(seen: WalkthroughSeen | null): boolean {
  return seen === null;
}

/** Asks the mounted walkthrough host to open. Safe to call before the host mounts. */
export function requestDynamicWalkthrough(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(WALKTHROUGH_OPEN_EVENT));
}
