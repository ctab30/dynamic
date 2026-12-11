import { useAtomValue } from "@effect/atom-react";
import type { DynamicSlotId } from "@t3tools/shared/dynamic/catalog";
import type { SlotContext } from "@t3tools/shared/dynamic/hostApi";
import { use } from "react";

import { ModItem } from "../runtime/ModItem";
import { DynamicSuppressContext, slotAtom } from "../store";

const NO_CONTEXT: SlotContext = Object.freeze({});

/**
 * Where mods add items (docs/dynamic/ENGINE_SPEC.md §6.1). Renders nothing until a live mod
 * contributes to `name`; each contribution renders as a ModItem with `{ slot, context }` props.
 */
export function DynamicSlot({
  name,
  context = NO_CONTEXT,
}: {
  readonly name: DynamicSlotId;
  readonly context?: SlotContext;
}) {
  const entries = useAtomValue(slotAtom(name));
  const suppressed = use(DynamicSuppressContext);
  if (suppressed || entries.length === 0) return null;
  return entries.map((entry) => (
    <ModItem key={entry.key} entry={entry} props={{ slot: name, context }} />
  ));
}
