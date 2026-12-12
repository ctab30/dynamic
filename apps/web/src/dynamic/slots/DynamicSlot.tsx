import { useAtomValue } from "@effect/atom-react";
import type { DynamicSlotId } from "@t3tools/shared/dynamic/catalog";
import type { SlotContext } from "@t3tools/shared/dynamic/hostApi";
import { use } from "react";

import { ModItem } from "../runtime/ModItem";
import { DynamicSuppressContext, slotAtom } from "../store";

const NO_CONTEXT: SlotContext = Object.freeze({});

/**
 * `contain: paint` makes `position: fixed` inside a flow slot stick to the slot instead of the
 * window, so a mod cannot cover the header or composer by accident. An occupied `app.overlay`
 * is a fixed layer over the window. It stays empty (`display: contents`) until a mod mounts,
 * so the layer never blocks the page.
 */
function slotClass(name: DynamicSlotId): string {
  if (name === "app.overlay") return "pointer-events-none fixed inset-0 z-30";
  if (name === "chat.header.trailing") {
    return "flex min-w-0 max-w-48 shrink flex-col [contain:paint]";
  }
  return "flex w-full min-w-0 max-w-full flex-col [contain:paint]";
}

/**
 * Where mods add items (docs/dynamic/ENGINE_SPEC.md §6.1). An empty slot keeps a contents marker
 * so layout inspection can see the place; each contribution renders as a ModItem.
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
  if (suppressed) return null;
  if (entries.length === 0) {
    return <div data-dynamic-slot={name} className="contents" />;
  }
  return (
    <div data-dynamic-slot={name} className={slotClass(name)}>
      {entries.map((entry) => (
        <ModItem key={entry.key} entry={entry} props={{ slot: name, context }} />
      ))}
    </div>
  );
}
