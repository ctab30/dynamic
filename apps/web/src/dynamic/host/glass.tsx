import type { ComponentProps, ReactNode } from "react";

import { cn } from "../../lib/utils";

/**
 * `@dynamic/ui/glass`: the app's frosted surface, for mod cards and panels.
 * @public
 */
export function Glass({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("surface-glass rounded-2xl border border-border/60 shadow-sm", className)}
      {...props}
    />
  );
}

/**
 * A rounded glass chip for short labels and counts.
 * @public
 */
export function Pill({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "surface-glass inline-flex items-center gap-1 rounded-full border border-border/60 px-2 py-0.5 text-xs text-foreground",
        className,
      )}
      {...props}
    />
  );
}

/**
 * A labelled number, such as "Running 3".
 * @public
 */
export function Stat({
  label,
  value,
  className,
}: {
  readonly label: ReactNode;
  readonly value: ReactNode;
  readonly className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-0.5", className)}>
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-lg font-semibold tabular-nums text-foreground">{value}</span>
    </div>
  );
}
