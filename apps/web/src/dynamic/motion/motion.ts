import { waitForDraftHeroTransition } from "../../components/chat/draftHeroTransition";
import { ensureDynamicMotionSheet } from "./motionSheet";
import {
  itemArea,
  planEmerge,
  planMelt,
  type ItemMotionInput,
  type MotionTrack,
  staggerDelayMs,
} from "./plans";
import { prefersReducedTransparency, readDynamicMotionLevel } from "./preference";
import { DYNAMIC_DURATION, DYNAMIC_EASE_FADE, DYNAMIC_MOTION_BUDGET } from "./tokens";

type MotionOrigin = Element | DOMRect;

const EMERGING_ATTRIBUTE = "data-dynamic-emerging";
const LEAVING_ATTRIBUTE = "data-dynamic-leaving";
const INTERRUPT_EVENTS = ["pointerdown", "keydown", "wheel"] as const;

let activeItems = 0;
const runningEmerges = new Set<Animation>();
let batchIndex = 0;
let batchFrame = 0;

function interruptEmerges() {
  for (const animation of runningEmerges) {
    try {
      animation.finish();
    } catch {
      animation.cancel();
    }
  }
}

function onVisibilityChange() {
  if (document.hidden) interruptEmerges();
}

// Pointer, key or scroll input jumps every running emerge to its end state, so motion never
// stands between the user and what they are doing.
function trackEmerge(animation: Animation) {
  if (runningEmerges.size === 0) {
    for (const type of INTERRUPT_EVENTS) {
      window.addEventListener(type, interruptEmerges, { capture: true, passive: true });
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
  }
  runningEmerges.add(animation);
  const release = () => {
    if (!runningEmerges.delete(animation) || runningEmerges.size > 0) return;
    for (const type of INTERRUPT_EVENTS) {
      window.removeEventListener(type, interruptEmerges, { capture: true });
    }
    document.removeEventListener("visibilitychange", onVisibilityChange);
  };
  animation.finished.then(release, release);
}

/** Items that start in the same frame stagger in call order, which is React's commit order. */
function nextStaggerDelay(): number {
  if (batchFrame === 0) {
    batchIndex = 0;
    batchFrame = window.requestAnimationFrame(() => {
      batchFrame = 0;
    });
  }
  return staggerDelayMs(batchIndex++);
}

function originPoint(origin: MotionOrigin | undefined): { x: number; y: number } | null {
  if (origin instanceof DOMRect) return rectCenter(origin);
  if (origin) return rectCenter(origin.getBoundingClientRect());
  return defaultOrigin();
}

function rectCenter(rect: DOMRect) {
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

/** Changes come from the composer when it is on screen, else from the bottom of the window. */
function defaultOrigin(): { x: number; y: number } {
  const composer = document.querySelector("[data-chat-composer-form]");
  const rect = composer?.getBoundingClientRect();
  if (rect && rect.width > 0 && rect.bottom > 0 && rect.top < window.innerHeight) {
    return rectCenter(rect);
  }
  return { x: window.innerWidth / 2, y: window.innerHeight };
}

function isInFlow(style: CSSStyleDeclaration): boolean {
  return (
    (style.position === "static" || style.position === "relative") &&
    style.display !== "contents" &&
    style.display !== "inline"
  );
}

function animateTracks(
  element: Element,
  tracks: ReadonlyArray<MotionTrack>,
  onStart?: (animation: Animation) => void,
): Promise<void> {
  const animations = tracks.map((track) => {
    const animation = element.animate(
      track.keyframes as Keyframe[],
      track.target === "glass" ? { ...track.options, pseudoElement: "::before" } : track.options,
    );
    onStart?.(animation);
    return animation;
  });
  return Promise.all(animations.map((animation) => animation.finished.catch(() => undefined))).then(
    () => undefined,
  );
}

interface PreparedItem {
  readonly input: ItemMotionInput;
  readonly restore: () => void;
}

function prepareItem(
  element: Element,
  attribute: string,
  options: { readonly from?: MotionOrigin; readonly delayMs?: number },
): PreparedItem | null {
  const level = readDynamicMotionLevel();
  if (level === "off" || document.hidden || !(element instanceof HTMLElement)) return null;
  const style = getComputedStyle(element);
  const rect = element.getBoundingClientRect();
  const opaqueGlass =
    prefersReducedTransparency() || itemArea(rect) > DYNAMIC_MOTION_BUDGET.blurMaxArea;
  const inFlow = isInFlow(style);
  const previous = {
    position: element.style.position,
    overflow: element.style.overflow,
    willChange: element.style.willChange,
  };
  ensureDynamicMotionSheet();
  element.setAttribute(attribute, opaqueGlass ? "opaque" : "glass");
  if (style.position === "static") element.style.position = "relative";
  if (inFlow) element.style.overflow = "clip";
  element.style.willChange = "transform, opacity";
  return {
    input: {
      level,
      box: rect,
      origin: originPoint(options.from),
      inFlow,
      opaqueGlass,
      overBudget: activeItems >= DYNAMIC_MOTION_BUDGET.maxConcurrent,
      delayMs: options.delayMs ?? nextStaggerDelay(),
    },
    restore: () => {
      element.removeAttribute(attribute);
      element.style.position = previous.position;
      element.style.overflow = previous.overflow;
      element.style.willChange = previous.willChange;
    },
  };
}

/**
 * A new item condenses out of glass into place. Resolves when it has settled, at once when
 * motion is off, and early when the user interrupts it.
 */
export async function emerge(
  element: Element,
  options: { readonly from?: MotionOrigin; readonly delayMs?: number } = {},
): Promise<void> {
  const prepared = prepareItem(element, EMERGING_ATTRIBUTE, options);
  if (!prepared) return;
  activeItems += 1;
  try {
    await animateTracks(element, planEmerge(prepared.input), trackEmerge);
  } finally {
    activeItems -= 1;
    prepared.restore();
  }
}

/**
 * The item leaves: a short fade toward its origin, then its slot closes. The element ends hidden
 * (`fill: forwards`) so the caller can unmount it without a flash.
 */
export async function melt(
  element: Element,
  options: { readonly to?: MotionOrigin } = {},
): Promise<void> {
  const prepared = prepareItem(element, LEAVING_ATTRIBUTE, {
    ...(options.to === undefined ? {} : { from: options.to }),
    delayMs: 0,
  });
  if (!prepared) return;
  activeItems += 1;
  try {
    await animateTracks(element, planMelt(prepared.input));
  } finally {
    activeItems -= 1;
    prepared.restore();
  }
}

type StartViewTransition = (update: () => void | Promise<void>) => {
  readonly finished: Promise<void>;
  readonly updateCallbackDone: Promise<void>;
};

/**
 * Applies `swap` under one root crossfade. `swap` must change the DOM before it returns (wrap a
 * React update in `flushSync`), because the browser snapshots the new state right after it.
 * Waits for the draft hero transition so the two never fight over the snapshot.
 */
async function crossfade(swap: () => void | Promise<void>, durationMs: number): Promise<void> {
  await waitForDraftHeroTransition();
  const level = readDynamicMotionLevel();
  const start = (document as Document & { startViewTransition?: StartViewTransition })
    .startViewTransition;
  if (level === "off" || document.hidden || typeof start !== "function") {
    await swap();
    return;
  }
  ensureDynamicMotionSheet();
  const root = document.documentElement;
  root.setAttribute("data-dynamic-transition", "");
  root.style.setProperty("--dynamic-transition-duration", `${durationMs}ms`);
  try {
    const transition = start.call(document, swap);
    await transition.updateCallbackDone;
    await transition.finished.catch(() => undefined);
  } finally {
    root.removeAttribute("data-dynamic-transition");
    root.style.removeProperty("--dynamic-transition-duration");
  }
}

/** A mod's CSS, an override swap or a revert: one 150 ms crossfade. */
export function restyle(swap: () => void | Promise<void>): Promise<void> {
  return crossfade(swap, DYNAMIC_DURATION.restyle);
}

/** Switching view, discarding every change or undoing several: one 250 ms crossfade, no emerges. */
export function sceneChange(swap: () => void | Promise<void>): Promise<void> {
  return crossfade(swap, DYNAMIC_DURATION.viewSwitch);
}

/** For mods that changed something in place: the target fades up from 60% once. */
export async function wave(target?: Element | DOMRect): Promise<void> {
  if (!(target instanceof Element) || readDynamicMotionLevel() === "off" || document.hidden) {
    return;
  }
  await target
    .animate([{ opacity: 0.6 }, { opacity: 1 }], {
      duration: DYNAMIC_DURATION.restyle,
      easing: DYNAMIC_EASE_FADE,
    })
    .finished.catch(() => undefined);
}
