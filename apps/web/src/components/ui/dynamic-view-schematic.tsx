import type { ComponentProps } from "react";

import { cn } from "~/lib/utils";

/*
 * A 64x40 sketch of the window for a View that has no preview image. Regions its mods touch are
 * drawn in ink; the rest stay faint. Tone only, no hue.
 */

export type DynamicSchematicRegion =
  | "sidebar"
  | "sidebarNav"
  | "header"
  | "banner"
  | "composer"
  | "canvas"
  | "panel"
  | "overlay"
  | "page";

const REGION_RECTS: Readonly<
  Record<DynamicSchematicRegion, { x: number; y: number; width: number; height: number }>
> = {
  sidebar: { x: 2, y: 2, width: 14, height: 36 },
  sidebarNav: { x: 4, y: 32, width: 10, height: 4 },
  header: { x: 18, y: 2, width: 44, height: 5 },
  banner: { x: 22, y: 9, width: 30, height: 3 },
  canvas: { x: 22, y: 14, width: 30, height: 14 },
  composer: { x: 22, y: 30, width: 30, height: 7 },
  panel: { x: 54, y: 9, width: 8, height: 29 },
  overlay: { x: 36, y: 16, width: 16, height: 10 },
  page: { x: 18, y: 9, width: 44, height: 29 },
};

const BASE_REGIONS: ReadonlyArray<DynamicSchematicRegion> = [
  "sidebar",
  "header",
  "canvas",
  "composer",
];

export function DynamicViewSchematic({
  regions,
  className,
  ...props
}: Omit<ComponentProps<"svg">, "children"> & {
  readonly regions: ReadonlySet<DynamicSchematicRegion>;
}) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 64 40"
      data-slot="dynamic-view-schematic"
      className={cn("h-10 w-16 shrink-0 rounded-md bg-muted/60", className)}
      {...props}
    >
      {BASE_REGIONS.filter((region) => !regions.has(region)).map((region) => (
        <rect key={region} rx="1.5" className="fill-foreground/8" {...REGION_RECTS[region]} />
      ))}
      {[...regions].map((region) => (
        <rect key={region} rx="1.5" className="fill-foreground/45" {...REGION_RECTS[region]} />
      ))}
    </svg>
  );
}
