import type { ReactNode } from "react";

import { DynamicSuppressContext } from "../store";

/**
 * Renders its children with every slot, override and anchor stock, so a broken mod cannot hide
 * the screens that remove it: Settings, Mods and Views.
 */
export function DynamicSuppress({ children }: { readonly children: ReactNode }) {
  return <DynamicSuppressContext value={true}>{children}</DynamicSuppressContext>;
}
