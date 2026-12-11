import type { ReactNode } from "react";

import { emerge } from "./motion";

/** `@dynamic/host`'s `<Emerge>`: its children condense into place once, when it mounts. */
export function Emerge({ children, delayMs }: { children: ReactNode; delayMs?: number }) {
  return (
    <div
      ref={(node) => {
        if (node) void emerge(node, delayMs === undefined ? {} : { delayMs });
      }}
    >
      {children}
    </div>
  );
}
