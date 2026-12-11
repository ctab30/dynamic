import type { DynamicMotionLevel } from "./preference";
import {
  DYNAMIC_DURATION,
  DYNAMIC_EASE_FADE,
  DYNAMIC_EASE_SPRING,
  DYNAMIC_MOTION_BUDGET,
} from "./tokens";

/** One WAAPI animation: on the item, on its `::before` glass layer, or on its height. */
export interface MotionTrack {
  readonly target: "content" | "glass" | "slot";
  readonly keyframes: ReadonlyArray<Keyframe>;
  readonly options: Readonly<KeyframeAnimationOptions>;
}

export interface Drift {
  readonly dx: number;
  readonly dy: number;
}

interface Point {
  readonly x: number;
  readonly y: number;
}

interface Box {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface ItemMotionInput {
  readonly level: DynamicMotionLevel;
  readonly box: Box;
  /** Where the change came from, usually the composer. */
  readonly origin: Point | null;
  /** In normal flow, so its neighbors make room as it opens and close up as it leaves. */
  readonly inFlow: boolean;
  /** Reduce Transparency, or an item too large for a backdrop blur. */
  readonly opaqueGlass: boolean;
  /** More items are animating than the budget allows, so this one only fades. */
  readonly overBudget: boolean;
  readonly delayMs?: number;
}

const NO_DRIFT: Drift = { dx: 0, dy: 0 };

/** A short drift from the origin's side; the item never travels from the origin itself. */
function driftFromOrigin(box: Box, origin: Point | null): Drift {
  if (origin === null) return NO_DRIFT;
  const dx = origin.x - (box.left + box.width / 2);
  const dy = origin.y - (box.top + box.height / 2);
  const distance = Math.hypot(dx, dy);
  if (distance < 1) return NO_DRIFT;
  const scale = Math.min(DYNAMIC_MOTION_BUDGET.maxDriftPx, distance) / distance;
  return { dx: Math.round(dx * scale), dy: Math.round(dy * scale) };
}

export function itemArea(box: Box): number {
  return Math.max(0, box.width) * Math.max(0, box.height);
}

function fadeTrack(direction: "in" | "out", delayMs: number): MotionTrack {
  return {
    target: "content",
    keyframes:
      direction === "in" ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0 }],
    options: {
      duration: DYNAMIC_DURATION.fade,
      easing: DYNAMIC_EASE_FADE,
      delay: delayMs,
      fill: direction === "in" ? "backwards" : "forwards",
    },
  };
}

/**
 * The emerge (doctrine §7.1): the slot opens on the spring while a glass layer lenses in for
 * 250 ms and then condenses into the item's own surface. Content fades in from 60 ms.
 */
export function planEmerge(input: ItemMotionInput): ReadonlyArray<MotionTrack> {
  const delay = input.delayMs ?? 0;
  if (input.level === "off") return [];
  if (input.level === "reduced" || input.overBudget) return [fadeTrack("in", delay)];

  const tracks: MotionTrack[] = [];
  const drift = driftFromOrigin(input.box, input.origin);
  const small = itemArea(input.box) <= DYNAMIC_MOTION_BUDGET.blurMaxArea;
  const blur = small ? `blur(${DYNAMIC_MOTION_BUDGET.contentBlurPx}px)` : null;

  if (input.inFlow && input.box.height > 0) {
    tracks.push({
      target: "slot",
      keyframes: [{ height: "0px" }, { height: `${input.box.height}px` }],
      options: {
        duration: DYNAMIC_DURATION.emerge,
        easing: DYNAMIC_EASE_SPRING,
        delay,
        fill: "backwards",
      },
    });
  }

  tracks.push({
    target: "content",
    keyframes: [
      { transform: `translate(${drift.dx}px, ${drift.dy}px)` },
      { transform: "translate(0px, 0px)" },
    ],
    options: {
      duration: DYNAMIC_DURATION.emerge,
      easing: DYNAMIC_EASE_SPRING,
      delay,
      fill: "backwards",
    },
  });
  tracks.push({
    target: "content",
    keyframes:
      blur === null
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [
            { opacity: 0, filter: blur },
            { opacity: 1, filter: "blur(0px)" },
          ],
    options: {
      duration: DYNAMIC_DURATION.quick,
      easing: DYNAMIC_EASE_SPRING,
      delay: delay + DYNAMIC_DURATION.emergeContentDelay,
      fill: "backwards",
    },
  });

  const lensed = DYNAMIC_DURATION.emergeLensing / DYNAMIC_DURATION.emerge;
  const glassFilter = (blurPx: number, saturate: number) =>
    input.opaqueGlass ? {} : { backdropFilter: `blur(${blurPx}px) saturate(${saturate}%)` };
  tracks.push({
    target: "glass",
    keyframes: [
      { offset: 0, opacity: 0, transform: "scale(0.98)", ...glassFilter(0, 100) },
      {
        offset: lensed,
        opacity: 1,
        transform: "scale(1)",
        easing: DYNAMIC_EASE_FADE,
        ...glassFilter(
          DYNAMIC_MOTION_BUDGET.glassBlurPx,
          DYNAMIC_MOTION_BUDGET.glassSaturatePercent,
        ),
      },
      { offset: 1, opacity: 0, transform: "scale(1)", ...glassFilter(0, 100) },
    ],
    options: {
      duration: DYNAMIC_DURATION.emerge,
      easing: DYNAMIC_EASE_SPRING,
      delay,
      fill: "both",
    },
  });
  return tracks;
}

/** The melt: a 120 ms fade toward the origin, then the slot closes on the spring. */
export function planMelt(input: ItemMotionInput): ReadonlyArray<MotionTrack> {
  const delay = input.delayMs ?? 0;
  if (input.level === "off") return [];
  if (input.level === "reduced" || input.overBudget) {
    return [fadeTrack("out", delay)];
  }
  const drift = driftFromOrigin(input.box, input.origin);
  const tracks: MotionTrack[] = [
    {
      target: "content",
      keyframes: [
        { opacity: 1, transform: "translate(0px, 0px)" },
        { opacity: 0, transform: `translate(${drift.dx / 2}px, ${drift.dy / 2}px)` },
      ],
      options: {
        duration: DYNAMIC_DURATION.meltFade,
        easing: DYNAMIC_EASE_FADE,
        delay,
        fill: "forwards",
      },
    },
  ];
  if (input.inFlow && input.box.height > 0) {
    tracks.push({
      target: "slot",
      keyframes: [{ height: `${input.box.height}px` }, { height: "0px" }],
      options: {
        duration: DYNAMIC_DURATION.standard,
        easing: DYNAMIC_EASE_SPRING,
        delay: delay + DYNAMIC_DURATION.meltFade,
        fill: "forwards",
      },
    });
  }
  return tracks;
}

export function trackEndMs(tracks: ReadonlyArray<MotionTrack>): number {
  let end = 0;
  for (const track of tracks) {
    const duration = typeof track.options.duration === "number" ? track.options.duration : 0;
    end = Math.max(end, (track.options.delay ?? 0) + duration);
  }
  return end;
}

/**
 * Start delays for items that change together, in reading order: 40 ms apart for the first six,
 * and every later item starts with the sixth.
 */
export function staggerDelayMs(index: number): number {
  const capped = Math.min(Math.max(index, 0), DYNAMIC_MOTION_BUDGET.maxConcurrent - 1);
  return capped * DYNAMIC_MOTION_BUDGET.staggerMs;
}
