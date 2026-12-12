import { walkthroughTodoSeedItems } from "@t3tools/shared/dynamic/walkthroughTodo";
import { describe, expect, it } from "vite-plus/test";

import {
  advanceWalkthrough,
  closeWalkthrough,
  closedWalkthrough,
  openWalkthrough,
  readWalkthroughSeen,
  retreatWalkthrough,
  shouldShowWalkthroughPrompt,
  WALKTHROUGH_SEEN_KEY,
  WALKTHROUGH_STEPS,
  walkthroughStepNumber,
  writeWalkthroughSeen,
  type WalkthroughStorage,
} from "./logic";

function memoryStorage(
  initial?: string,
): WalkthroughStorage & { readonly values: Map<string, string> } {
  const values = new Map<string, string>();
  if (initial !== undefined) values.set(WALKTHROUGH_SEEN_KEY, initial);
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
  };
}

describe("walkthrough to-do seed", () => {
  it("returns the same three distinct tasks every time", () => {
    const first = walkthroughTodoSeedItems();
    const again = walkthroughTodoSeedItems();
    expect(again).toEqual(first);
    expect(first.map((item) => item.text)).toEqual([
      "Check the live layout",
      "Keep this list in a view",
      "Undo a change",
    ]);
    expect(new Set(first.map((item) => item.id)).size).toBe(first.length);
  });
});

describe("walkthrough state", () => {
  it("walks intro to finish and back, and closes without losing the step", () => {
    let state = openWalkthrough();
    expect(state).toEqual({ open: true, step: "intro" });
    expect(retreatWalkthrough(state)).toEqual(state);

    for (const step of WALKTHROUGH_STEPS.slice(1)) {
      state = advanceWalkthrough(state);
      expect(state.step).toBe(step);
      expect(state.open).toBe(true);
    }

    expect(walkthroughStepNumber("todo")).toBe(2);
    expect(walkthroughStepNumber("finish")).toBe(WALKTHROUGH_STEPS.length);
    expect(advanceWalkthrough(state)).toEqual({ open: false, step: "finish" });
    expect(retreatWalkthrough(state).step).toBe("history");
    expect(closeWalkthrough(state)).toEqual({ open: false, step: "finish" });
    expect(closedWalkthrough.open).toBe(false);
  });

  it("offers the first-run prompt once, then stays quiet after dismiss or completion", () => {
    const fresh = memoryStorage();
    expect(readWalkthroughSeen(fresh)).toBeNull();
    expect(shouldShowWalkthroughPrompt(null)).toBe(true);

    writeWalkthroughSeen(fresh, "dismissed");
    expect(readWalkthroughSeen(fresh)).toBe("dismissed");
    expect(shouldShowWalkthroughPrompt("dismissed")).toBe(false);
    expect(shouldShowWalkthroughPrompt("completed")).toBe(false);
    expect(readWalkthroughSeen(memoryStorage("completed"))).toBe("completed");
    expect(readWalkthroughSeen(memoryStorage("later"))).toBeNull();

    const blocked: WalkthroughStorage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(readWalkthroughSeen(blocked)).toBe("dismissed");
    expect(() => writeWalkthroughSeen(blocked, "completed")).not.toThrow();
  });
});
