import type { ReactNode } from "react";

import { cn } from "~/lib/utils";
import { EmptyMedia } from "./ui/empty";

/** A page's empty state: icon, title and line, with hint tiles or actions under them. */
export function PageEmptyState({
  icon,
  title,
  description,
  children,
  className,
}: {
  icon: ReactNode;
  title: ReactNode;
  description: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mx-auto flex w-full max-w-150 flex-col items-center gap-6 text-center [&_[data-slot=empty-media]]:mb-0",
        className,
      )}
    >
      <EmptyMedia variant="icon">{icon}</EmptyMedia>
      <div className="flex max-w-120 flex-col gap-1.5">
        <h2 className="text-title3 font-semibold text-foreground">{title}</h2>
        <p className="text-balance text-sm text-label-2">{description}</p>
      </div>
      {children}
    </div>
  );
}

/** Hints under an empty state, as a list of rows, as wide as its text unless `wide`. */
export function PageEmptyTiles({
  title,
  wide = false,
  children,
}: {
  title?: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex w-full flex-col gap-2 text-left", !wide && "max-w-105")}>
      {title ? (
        <h3 className="flex min-h-7 items-center px-3 text-caption font-semibold text-label-2">
          {title}
        </h3>
      ) : null}
      <div className="flex flex-col gap-0.5">{children}</div>
    </div>
  );
}

/** A hint row: glyph, title and a caption line. `aside` trails the title; children follow the text. */
export function PageEmptyTile({
  icon,
  title,
  description,
  aside,
  children,
}: {
  icon: ReactNode;
  title: ReactNode;
  description: ReactNode;
  aside?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-lg px-3 py-2">
      <span className="flex items-center gap-2 text-sm text-foreground [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:text-label-2">
        {icon}
        <span className="min-w-0 flex-1">{title}</span>
        {aside ? <span className="shrink-0 text-caption text-label-2">{aside}</span> : null}
      </span>
      <span className="ps-5.5 text-caption text-label-2">{description}</span>
      {/* A ghost button inside starts on the text edge. */}
      {children ? <div className="-ml-2 flex ps-5.5 pt-1">{children}</div> : null}
    </div>
  );
}
