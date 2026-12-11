import { useLayoutEffect, type ReactNode } from "react";

import {
  type DynamicItem,
  type DynamicItemDecorator,
  type DynamicRenderEntry,
  useItemDecorators,
} from "../store";
import { ModBoundary } from "./ModBoundary";

function renderItemError(
  decorators: ReadonlyArray<DynamicItemDecorator>,
  item: DynamicItem,
  error: unknown,
  retry: () => void,
): ReactNode {
  for (const decorator of decorators) {
    const rendered = decorator.renderError?.(item, error, retry);
    if (rendered !== undefined) return rendered;
  }
  return null;
}

/**
 * One contribution in a slot, anchor, panel or page: a `display: contents` frame the mount report
 * and inspect can find, the decorators (chrome, motion), and a boundary around the mod's component.
 */
export function ModItem({
  entry,
  props,
}: {
  readonly entry: DynamicRenderEntry;
  readonly props: Record<string, unknown>;
}) {
  const decorators = useItemDecorators();
  const { Component } = entry;
  let content: ReactNode = (
    <ModBoundary
      resetKeys={[entry.revision, Component]}
      onError={entry.report}
      fallback={(error, retry) => renderItemError(decorators, entry, error, retry)}
    >
      <Component {...props} />
    </ModBoundary>
  );
  for (const decorator of decorators) {
    if (decorator.wrap) content = decorator.wrap(entry, content);
  }
  return (
    <div
      className="contents"
      data-dynamic-item={entry.key}
      data-dynamic-mod={entry.modId}
      data-dynamic-phase={entry.phase}
    >
      {content}
    </div>
  );
}

const mountedItems = new Map<string, number>();

/** Whether a contribution with no element of its own (`props`, `wrap`, `replace`) is rendered. */
export function isItemMounted(key: string): boolean {
  return (mountedItems.get(key) ?? 0) > 0;
}

/** Renders nothing; counts the mounted instances of `itemKey` for the mount report. */
export function DynamicMountSignal({ itemKey }: { readonly itemKey: string }) {
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Counts mounted instances in the engine's registry outside React, read by the mount report.
  useLayoutEffect(() => {
    mountedItems.set(itemKey, (mountedItems.get(itemKey) ?? 0) + 1);
    return () => {
      const count = (mountedItems.get(itemKey) ?? 1) - 1;
      if (count > 0) mountedItems.set(itemKey, count);
      else mountedItems.delete(itemKey);
    };
  }, [itemKey]);
  return null;
}
