import { describe, expect, it } from "vite-plus/test";

import { planEmerge, planMelt, staggerDelayMs, trackEndMs, type ItemMotionInput } from "./plans";
import { DYNAMIC_DURATION, DYNAMIC_MOTION_BUDGET } from "./tokens";

const small = { left: 0, top: 0, width: 200, height: 40 };
const large = { left: 0, top: 0, width: 800, height: 600 };

function input(overrides: Partial<ItemMotionInput>): ItemMotionInput {
  return {
    level: "full",
    box: small,
    origin: { x: 100, y: 900 },
    inFlow: true,
    opaqueGlass: false,
    overBudget: false,
    ...overrides,
  };
}

const usesFilter = (keyframes: ReadonlyArray<Keyframe>, property: "filter" | "backdropFilter") =>
  keyframes.some((frame) => property in frame);

describe("planEmerge and planMelt", () => {
  it("play nothing when motion is off and only an opacity fade when reduced or over budget", () => {
    expect(planEmerge(input({ level: "off" }))).toEqual([]);
    expect(planMelt(input({ level: "off" }))).toEqual([]);
    for (const plan of [
      planEmerge(input({ level: "reduced" })),
      planEmerge(input({ overBudget: true })),
      planMelt(input({ level: "reduced" })),
    ]) {
      expect(plan).toHaveLength(1);
      expect(plan[0]?.options.duration).toBe(DYNAMIC_DURATION.fade);
      expect(plan[0]?.keyframes.every((frame) => Object.keys(frame).join() === "opacity")).toBe(
        true,
      );
    }
  });

  it("keeps blur off large items and backdrop blur off opaque glass", () => {
    const full = planEmerge(input({}));
    expect(trackEndMs(full)).toBeLessThanOrEqual(
      DYNAMIC_DURATION.emerge + DYNAMIC_DURATION.emergeContentDelay,
    );
    expect(full.some((track) => usesFilter(track.keyframes, "filter"))).toBe(true);
    expect(full.some((track) => usesFilter(track.keyframes, "backdropFilter"))).toBe(true);

    const big = planEmerge(input({ box: large }));
    expect(large.width * large.height).toBeGreaterThan(DYNAMIC_MOTION_BUDGET.blurMaxArea);
    expect(big.some((track) => usesFilter(track.keyframes, "filter"))).toBe(false);

    const opaque = planEmerge(input({ opaqueGlass: true }));
    expect(opaque.some((track) => usesFilter(track.keyframes, "backdropFilter"))).toBe(false);
  });

  it("only animates height for items in normal flow", () => {
    expect(planEmerge(input({})).some((track) => track.target === "slot")).toBe(true);
    expect(planEmerge(input({ inFlow: false })).some((track) => track.target === "slot")).toBe(
      false,
    );
    expect(planMelt(input({ inFlow: false })).some((track) => track.target === "slot")).toBe(false);
  });
});

describe("staggerDelayMs", () => {
  it("staggers the first six items and starts the rest with the sixth", () => {
    expect([0, 1, 5, 6, 40].map(staggerDelayMs)).toEqual([
      0,
      DYNAMIC_MOTION_BUDGET.staggerMs,
      5 * DYNAMIC_MOTION_BUDGET.staggerMs,
      5 * DYNAMIC_MOTION_BUDGET.staggerMs,
      5 * DYNAMIC_MOTION_BUDGET.staggerMs,
    ]);
  });
});
