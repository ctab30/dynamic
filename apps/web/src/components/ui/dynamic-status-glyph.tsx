import type { ComponentProps } from "react";

import { cn } from "~/lib/utils";

/*
 * Mod status without pills (design doctrine R11): every status has its own shape, readable in
 * grayscale, in a fixed 16px slot. The words always travel with it as the accessible name.
 */

export type DynamicStatusGlyphKind =
  | "pending"
  | "kept"
  | "live"
  | "errored"
  | "quarantined"
  | "disabled"
  | "saved";

function Shape({ kind }: { readonly kind: DynamicStatusGlyphKind }) {
  switch (kind) {
    case "pending":
      return <circle cx="8" cy="8" r="3" className="fill-system-accent" />;
    case "kept":
      return (
        <path
          d="M5 8.2l2 2 4-4.4"
          fill="none"
          className="stroke-muted-foreground"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    case "live":
      return (
        <circle
          cx="8"
          cy="8"
          r="3"
          fill="none"
          className="stroke-muted-foreground"
          strokeWidth="1.5"
        />
      );
    case "errored":
      return (
        <path
          d="M5.5 5.5l5 5M10.5 5.5l-5 5"
          fill="none"
          className="stroke-destructive"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      );
    case "quarantined":
      return (
        <g fill="none" className="stroke-destructive" strokeWidth="1.5" strokeLinecap="round">
          <circle cx="8" cy="8" r="3.5" />
          <path d="M5.5 10.5l5-5" />
        </g>
      );
    case "disabled":
      return (
        <circle
          cx="8"
          cy="8"
          r="3.5"
          fill="none"
          className="stroke-muted-foreground"
          strokeWidth="1.5"
          strokeDasharray="2 1.7"
        />
      );
    case "saved":
      return null;
  }
}

export function DynamicStatusGlyph({
  kind,
  label,
  className,
  ...props
}: Omit<ComponentProps<"svg">, "children"> & {
  readonly kind: DynamicStatusGlyphKind;
  readonly label: string;
}) {
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox="0 0 16 16"
      data-slot="dynamic-status-glyph"
      data-kind={kind}
      className={cn("size-4 shrink-0", className)}
      {...props}
    >
      <Shape kind={kind} />
    </svg>
  );
}
