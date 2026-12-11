import type { DynamicAnchorPlacement } from "@t3tools/contracts";
import { DYNAMIC_MOD_LIMITS } from "@t3tools/contracts";

import type { DynamicAnchorMount, DynamicRenderEntry } from "../store";

/**
 * Anchors (docs/dynamic/ENGINE_SPEC.md §6.3): an item placed next to any element a selector
 * matches. One body MutationObserver, alive only while anchors exist and batched to one pass per
 * frame, keeps a `display: contents` mount node at each match. `<DynamicHost/>` portals into them.
 */

export interface AnchorTarget {
  readonly entry: DynamicRenderEntry;
  readonly selector: string;
  readonly placement: DynamicAnchorPlacement;
  readonly limit?: number;
}

interface AnchorState {
  target: AnchorTarget;
  readonly mounts: Map<Element, { readonly id: string; readonly node: HTMLElement }>;
  invalid: boolean;
}

const DYNAMIC_MOUNT_ATTRIBUTE = "data-dynamic-mount";
const OWN_CONTENT = `[${DYNAMIC_MOUNT_ATTRIBUTE}],[data-dynamic-item]`;

const expectedParent = (element: Element, placement: DynamicAnchorPlacement) =>
  placement === "prepend" || placement === "append" ? element : element.parentNode;

function insert(element: Element, node: HTMLElement, placement: DynamicAnchorPlacement): void {
  switch (placement) {
    case "prepend":
      element.prepend(node);
      return;
    case "append":
      element.append(node);
      return;
    case "before":
      element.before(node);
      return;
    case "after":
      element.after(node);
      return;
  }
}

export interface AnchorController {
  setAnchors(targets: ReadonlyArray<AnchorTarget>): void;
  /** Elements the anchor's selector currently matches, after the limit. */
  matchCount(entryKey: string): number;
  dispose(): void;
}

export function createAnchorController(
  doc: Document,
  options: {
    readonly onMounts: (mounts: ReadonlyArray<DynamicAnchorMount>) => void;
    readonly onInvalidSelector: (entry: DynamicRenderEntry, error: unknown) => void;
  },
): AnchorController {
  const view = doc.defaultView ?? window;
  const states = new Map<string, AnchorState>();
  let observer: MutationObserver | null = null;
  let frame = 0;
  let published: ReadonlyArray<DynamicAnchorMount> = [];
  let mountCount = 0;

  const publish = () => {
    const next: DynamicAnchorMount[] = [];
    for (const state of states.values()) {
      for (const { id, node } of state.mounts.values()) {
        next.push({ id, entry: state.target.entry, node });
      }
    }
    const same =
      next.length === published.length &&
      next.every(
        (mount, index) =>
          mount.id === published[index]!.id && mount.entry === published[index]!.entry,
      );
    if (same) return;
    published = next;
    options.onMounts(next);
  };

  const reconcileOne = (state: AnchorState) => {
    const { selector, placement, entry } = state.target;
    let matched: Element[];
    try {
      matched = Array.from(doc.querySelectorAll(selector));
    } catch (error) {
      if (!state.invalid) options.onInvalidSelector(entry, error);
      state.invalid = true;
      matched = [];
    }
    const limit = Math.min(
      state.target.limit ?? DYNAMIC_MOD_LIMITS.anchorMatches,
      DYNAMIC_MOD_LIMITS.anchorMatches,
    );
    // Never anchor inside mod content, or a broad selector would anchor into its own mounts.
    const elements = matched
      .filter((element) => element.closest(OWN_CONTENT) === null)
      .slice(0, limit);
    const keep = new Set(elements);
    for (const [element, mount] of state.mounts) {
      if (keep.has(element) && element.isConnected) continue;
      mount.node.remove();
      state.mounts.delete(element);
    }
    for (const element of elements) {
      const parent = expectedParent(element, placement);
      if (parent === null) continue;
      const existing = state.mounts.get(element);
      if (existing && existing.node.isConnected && existing.node.parentNode === parent) continue;
      existing?.node.remove();
      const node = doc.createElement("div");
      node.className = "contents";
      node.setAttribute(DYNAMIC_MOUNT_ATTRIBUTE, entry.key);
      insert(element, node, placement);
      mountCount += 1;
      state.mounts.set(element, { id: `${entry.key}#${mountCount}`, node });
    }
  };

  const reconcile = () => {
    frame = 0;
    for (const state of states.values()) reconcileOne(state);
    publish();
  };

  const schedule = () => {
    if (frame === 0) frame = view.requestAnimationFrame(reconcile);
  };

  const removeState = (state: AnchorState) => {
    for (const { node } of state.mounts.values()) node.remove();
    state.mounts.clear();
  };

  return {
    setAnchors(targets) {
      const keys = new Set(targets.map((target) => target.entry.key));
      for (const [key, state] of states) {
        if (keys.has(key)) continue;
        removeState(state);
        states.delete(key);
      }
      for (const target of targets) {
        const state = states.get(target.entry.key);
        if (
          state &&
          state.target.selector === target.selector &&
          state.target.placement === target.placement
        ) {
          state.target = target;
        } else {
          if (state) removeState(state);
          states.set(target.entry.key, { target, mounts: new Map(), invalid: false });
        }
      }
      if (states.size > 0 && observer === null) {
        observer = new view.MutationObserver(schedule);
        observer.observe(doc.body, { childList: true, subtree: true });
      } else if (states.size === 0 && observer !== null) {
        observer.disconnect();
        observer = null;
      }
      reconcile();
    },
    matchCount: (entryKey) => states.get(entryKey)?.mounts.size ?? 0,
    dispose() {
      if (frame !== 0) view.cancelAnimationFrame(frame);
      frame = 0;
      observer?.disconnect();
      observer = null;
      for (const state of states.values()) removeState(state);
      states.clear();
      publish();
    },
  };
}
