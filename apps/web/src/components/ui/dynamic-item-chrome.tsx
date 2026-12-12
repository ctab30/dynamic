import type { ComponentProps, CSSProperties } from "react";

import { cn } from "~/lib/utils";

/*
 * The calm marks Dynamic puts on an agent-made item (design doctrine §8): a 6px accent dot while
 * the change is unsaved, and on hover or focus a 1px accent ring plus a small glass pill with the
 * item's controls. The pill reveals with CSS alone, so hovering never re-renders the item.
 */

export type DynamicItemChromeState = "pending" | "kept" | "errored";

/** Wraps an item that has its own box. The pill and dot sit in its corners. */
function Root({
  state,
  className,
  ...props
}: ComponentProps<"div"> & { readonly state: DynamicItemChromeState }) {
  return (
    <div
      data-slot="dynamic-item"
      data-state={state}
      className={cn(
        "group/dynamic-item pointer-events-auto relative rounded-md",
        // Inset: an ancestor's overflow would clip a ring outside the item.
        "data-[state=pending]:hover:ring-1 data-[state=pending]:hover:ring-system-accent/40 data-[state=pending]:hover:ring-inset",
        "data-[state=pending]:has-focus-visible:ring-1 data-[state=pending]:has-focus-visible:ring-system-accent/40 data-[state=pending]:has-focus-visible:ring-inset",
        className,
      )}
      {...props}
    />
  );
}

/**
 * For an item without a box of its own (an override or an anchor): a fixed frame laid over the
 * measured content. Only the pill takes pointer events.
 */
function Overlay({
  state,
  rect,
  active,
  className,
  style,
  ...props
}: ComponentProps<"div"> & {
  readonly state: DynamicItemChromeState;
  readonly rect: {
    readonly top: number;
    readonly left: number;
    readonly width: number;
    readonly height: number;
  };
  readonly active: boolean;
}) {
  const frameStyle: CSSProperties = {
    ...style,
    top: rect.top,
    left: rect.left,
    width: rect.width,
    height: rect.height,
  };
  return (
    <div
      data-slot="dynamic-item-overlay"
      data-state={state}
      data-active={active ? "" : undefined}
      style={frameStyle}
      className={cn(
        "group/dynamic-item pointer-events-none fixed z-40 rounded-md",
        "data-[state=pending]:data-active:ring-1 data-[state=pending]:data-active:ring-system-accent/40 data-[state=pending]:data-active:ring-inset",
        className,
      )}
      {...props}
    />
  );
}

/**
 * The unsaved-change mark: echoes the dot in a Mac window's close button. It sits where the
 * pill's Keep button appears and fades out as the pill fades in, so the dot becomes ✕ and ✓.
 */
function Dot({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      aria-hidden
      data-slot="dynamic-item-dot"
      className={cn(
        "pointer-events-none absolute top-4 right-4.5 z-10 size-1.5 translate-x-1/2 -translate-y-1/2 rounded-full bg-system-accent",
        "transition-opacity duration-150 ease-fade starting:opacity-0",
        "group-hover/dynamic-item:opacity-0 group-hover/dynamic-item:duration-100",
        "group-has-focus-visible/dynamic-item:opacity-0 group-data-active/dynamic-item:opacity-0 pointer-coarse:opacity-0",
        className,
      )}
      {...props}
    />
  );
}

/** The pill of controls, top trailing. Always shown on touch screens, which cannot hover. */
function Pill({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      role="toolbar"
      data-slot="dynamic-item-pill"
      className={cn(
        "surface-glass pointer-events-auto absolute top-1 right-1 z-20 flex h-7 items-center gap-0.5 rounded-full px-0.5 shadow-[var(--glass-rim),var(--elevation-glass)] sm:h-6",
        "opacity-0 transition-opacity duration-150 ease-fade",
        "group-hover/dynamic-item:opacity-100 group-hover/dynamic-item:duration-100",
        "group-has-focus-visible/dynamic-item:opacity-100 focus-within:opacity-100",
        "group-data-active/dynamic-item:opacity-100 pointer-coarse:opacity-100",
        className,
      )}
      {...props}
    />
  );
}

export const DynamicItemChrome = { Root, Overlay, Dot, Pill };
