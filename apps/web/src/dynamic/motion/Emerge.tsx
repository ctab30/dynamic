import type { ReactNode } from "react";

import { emerge } from "./motion";

// The emerge plays once per element, however often React re-attaches the ref.
const emerged = new WeakSet<Element>();

/** `@dynamic/host`'s `<Emerge>`: its children condense into place once, when it mounts. */
export function Emerge({ children, delayMs }: { children: ReactNode; delayMs?: number }) {
  return (
    <div
      ref={(node) => {
        if (node === null || emerged.has(node)) return;
        emerged.add(node);
        void emerge(node, delayMs === undefined ? {} : { delayMs });
      }}
    >
      {children}
    </div>
  );
}
