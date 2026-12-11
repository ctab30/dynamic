import type { ComponentProps } from "react";

import { cn } from "~/lib/utils";

/*
 * The bar that holds unsaved interface changes (design doctrine §8): one small-glass capsule with a
 * count, then Discard, then the region's one prominent action. Spacing separates them, never
 * interpuncts. It sits on the composer's top edge, or floats top center under the toolbar on
 * pages without a composer; never at the window bottom.
 */

export type DynamicPendingBarPlacement = "composer" | "overlay";

function Root({
  placement,
  className,
  ...props
}: ComponentProps<"div"> & { readonly placement: DynamicPendingBarPlacement }) {
  return (
    <div
      role="region"
      data-slot="dynamic-pending-bar"
      data-placement={placement}
      className={cn(
        "surface-glass pointer-events-auto flex h-9 max-w-full items-center gap-3 rounded-full ps-4 pe-1 text-sm shadow-md sm:h-8",
        "transition-opacity duration-150 ease-[cubic-bezier(0.4,0,0.6,1)] starting:opacity-0",
        "[@media(prefers-reduced-transparency:reduce)]:bg-popover",
        className,
      )}
      {...props}
    />
  );
}

/** Positions the bar: centered above the composer, or fixed top center under the toolbar. */
function Anchor({
  placement,
  className,
  ...props
}: ComponentProps<"div"> & { readonly placement: DynamicPendingBarPlacement }) {
  return (
    <div
      data-slot="dynamic-pending-bar-anchor"
      className={cn(
        "pointer-events-none flex justify-center",
        placement === "composer"
          ? "absolute inset-x-0 bottom-full mb-2 px-3"
          : "fixed inset-x-0 top-[calc(var(--workspace-topbar-height)+8px)] z-50 px-3",
        className,
      )}
      {...props}
    />
  );
}

function Count({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      data-slot="dynamic-pending-bar-count"
      className={cn("min-w-0 truncate text-muted-foreground tabular-nums", className)}
      {...props}
    />
  );
}

function Actions({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="dynamic-pending-bar-actions"
      className={cn("flex shrink-0 items-center gap-1", className)}
      {...props}
    />
  );
}

export const DynamicPendingBar = { Root, Anchor, Count, Actions };
