/**
 * Motion tokens from the Dynamic design doctrine (§7): one critically damped spring sampled over
 * 1.5x its perceptual duration, so only the duration changes. Nothing overshoots.
 */
export const DYNAMIC_EASE_SPRING =
  "linear(0, 0.082, 0.243, 0.413, 0.562, 0.682, 0.774, 0.841, 0.89, 0.925, 0.949, 0.965, 0.977, 0.984, 0.99, 0.993, 0.995, 0.997, 0.998, 0.999, 1)";
export const DYNAMIC_EASE_FADE = "cubic-bezier(0.4, 0, 0.6, 1)";

export const DYNAMIC_DURATION = {
  quick: 300,
  standard: 375,
  emerge: 600,
  /** The glass layer lenses in over this span, then condenses for the rest of the emerge. */
  emergeLensing: 250,
  /** Content starts fading in this long after the emerge starts. */
  emergeContentDelay: 60,
  meltFade: 120,
  fade: 150,
  restyle: 150,
  viewSwitch: 250,
  chipIn: 100,
  chipOut: 150,
} as const;

export const DYNAMIC_MOTION_BUDGET = {
  /** At most this many emerges or melts run at once; the rest fade. */
  maxConcurrent: 6,
  staggerMs: 40,
  /** A scene change never takes longer than this. */
  sceneCapMs: 1400,
  /** Blur only on items up to this area (px²); larger items fade without blur. */
  blurMaxArea: 120_000,
  /** How far an item drifts from its origin while it emerges. */
  maxDriftPx: 12,
  contentBlurPx: 2,
  glassBlurPx: 12,
  glassSaturatePercent: 160,
} as const;
