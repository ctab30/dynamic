import type { ComponentProps } from "react";

import { cn } from "~/lib/utils";

/*
 * The bar that holds unsaved interface changes (design doctrine §8, Native §11). Over a page it is a
 * full-width 36pt info bar pinned under the toolbar, like Mail's and Xcode's: the count leads, then
 * Discard, then the region's one prominent action. On the composer it is a quiet line attached to
 * its top edge. Spacing separates them, never interpuncts. Never at the window bottom.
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
        "pointer-events-auto flex min-w-0 items-center gap-3 text-body",
        placement === "overlay"
          ? "h-9 w-full bg-fill-3 ps-4 pe-3"
          : "h-8 w-full max-w-(--chat-content-max-width) ps-3 pe-1",
        "transition-opacity duration-150 ease-(--ease-fade) starting:opacity-0",
        className,
      )}
      {...props}
    />
  );
}

/**
 * Positions the bar: on the composer's top edge, or under the toolbar in the main column.
 * The overlay bar starts after the expanded sidebar so it does not cover the sidebar search.
 */
function Anchor({
  placement,
  className,
  ...props
}: ComponentProps<"div"> & { readonly placement: DynamicPendingBarPlacement }) {
  return (
    <div
      data-slot="dynamic-pending-bar-anchor"
      className={cn(
        "pointer-events-none flex",
        placement === "composer"
          ? "absolute inset-x-0 bottom-full justify-center px-3"
          : "fixed top-(--workspace-topbar-height) right-0 left-0 z-30 md:group-data-[sidebar-state=expanded]/sidebar-wrapper:left-(--sidebar-width)",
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
      className={cn("me-auto min-w-0 truncate text-label-2 tabular-nums", className)}
      {...props}
    />
  );
}

function Actions({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="dynamic-pending-bar-actions"
      className={cn("ms-auto flex shrink-0 items-center gap-2", className)}
      {...props}
    />
  );
}

export const DynamicPendingBar = { Root, Anchor, Count, Actions };
