import type { ComponentProps } from "react";

import { cn } from "../../lib/utils";

export function SettingsGroup({
  variant = "grouped",
  divided = true,
  className,
  ...props
}: ComponentProps<"div"> & {
  variant?: "grouped" | "plain";
  divided?: boolean;
}) {
  return (
    <div
      data-slot="settings-group"
      {...props}
      className={cn(
        "relative overflow-visible text-foreground",
        variant === "grouped"
          ? // Inset-grouped (System Settings): canvas rows on the under-page ground, no border.
            "rounded-xl bg-background"
          : "space-y-1",
        variant === "grouped" &&
          divided &&
          // Hairlines between rows, inset to the row's text.
          "*:not-first:relative *:not-first:before:pointer-events-none *:not-first:before:absolute *:not-first:before:inset-x-3 *:not-first:before:top-0 *:not-first:before:h-(--hairline) *:not-first:before:bg-sep sm:*:not-first:before:inset-x-4 [&>[data-slot=settings-row]]:rounded-none",
        className,
      )}
    />
  );
}
