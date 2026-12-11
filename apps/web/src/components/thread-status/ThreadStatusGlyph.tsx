import type { ComponentProps, ReactNode } from "react";

import { cn } from "~/lib/utils";
import type { ThreadStatusKind } from "./resolveThreadStatus";

/*
 * Status glyphs (design doctrine §5, R11): 8px marks drawn on a 16-unit grid with round caps, in a
 * fixed 16px slot that stays reserved when empty so titles align. Every kind has its own shape, so
 * the three needs-you states read as a disc, a ring and a square even in grayscale. The Working arc
 * is the app's only infinite animation; it holds still under Reduce Motion.
 */

const STROKE = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

/** The glyph's geometry on the 16-unit grid, or null for a status shown by absence. */
export function threadStatusShape(kind: ThreadStatusKind): ReactNode {
  switch (kind) {
    case "working":
      return (
        <circle
          cx="8"
          cy="8"
          r="3.5"
          {...STROKE}
          strokeWidth={1.5}
          strokeDasharray="16.5 22"
          // At least 1.2s per turn (doctrine R10).
          style={{ animationDuration: "1.2s" }}
          className="origin-center animate-spin motion-reduce:animate-none"
        />
      );
    case "approval":
    case "request":
      return <circle cx="8" cy="8" r="4" fill="currentColor" />;
    case "input":
      return <circle cx="8" cy="8" r="3.4" {...STROKE} />;
    case "plan":
      return <rect x="4.3" y="4.3" width="7.4" height="7.4" rx="1.4" {...STROKE} />;
    case "done":
      return <path d="M4.6 8.3 7 10.6l4.4-5" {...STROKE} />;
    case "failed":
      return <path d="M5 5l6 6M11 5l-6 6" {...STROKE} />;
    case "waiting":
      return <path d="M4.5 8h7" {...STROKE} />;
    case "connecting":
      return (
        <g fill="currentColor">
          <circle cx="4.6" cy="8" r="1.05" />
          <circle cx="8" cy="8" r="1.05" />
          <circle cx="11.4" cy="8" r="1.05" />
        </g>
      );
    case "offline":
      return (
        <g {...STROKE} strokeWidth={1.5}>
          <circle cx="8" cy="8" r="3.5" />
          <path d="M4 12 12 4" />
        </g>
      );
    case "limited":
      return <path d="M6.2 5.2v5.6M9.8 5.2v5.6" {...STROKE} />;
    case "woke":
    case "idle":
      return null;
  }
}

/** The glyph's ink: the accent only for needs-you states, alert red only for a failure. */
export const THREAD_STATUS_TONE_CLASS_NAME: Record<ThreadStatusKind, string> = {
  working: "text-muted-foreground",
  approval: "text-system-accent",
  input: "text-system-accent",
  plan: "text-system-accent",
  request: "text-system-accent",
  done: "text-muted-foreground",
  failed: "text-destructive",
  waiting: "text-muted-foreground",
  connecting: "text-muted-foreground",
  offline: "text-muted-foreground",
  limited: "text-caution",
  woke: "text-muted-foreground",
  idle: "text-muted-foreground",
};

export function ThreadStatusGlyph({
  kind,
  label,
  className,
  ...props
}: Omit<ComponentProps<"span">, "children"> & {
  readonly kind: ThreadStatusKind;
  /** The status in words. Omit it where the same words already sit beside the glyph. */
  readonly label?: string | undefined;
}) {
  const shape = threadStatusShape(kind);
  const named = label !== undefined && shape !== null;
  return (
    <span
      data-slot="thread-status-glyph"
      data-kind={kind}
      {...(named ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
      className={cn(
        "inline-flex size-4 shrink-0 items-center justify-center",
        THREAD_STATUS_TONE_CLASS_NAME[kind],
        className,
      )}
      {...props}
    >
      {shape === null ? null : (
        <svg aria-hidden viewBox="0 0 16 16" className="size-4 overflow-visible">
          {shape}
        </svg>
      )}
    </span>
  );
}
