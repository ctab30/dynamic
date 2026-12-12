import {
  DYNAMIC_MOD_LIMITS,
  type DynamicLayoutFlow,
  type DynamicLayoutMap,
  type DynamicLayoutOccupant,
  type DynamicLayoutRegion,
  type DynamicLayoutWarning,
  type DynamicRect,
} from "@t3tools/contracts";
import {
  DYNAMIC_ANCHOR_HOOKS,
  DYNAMIC_SLOTS,
  type DynamicSlotId,
} from "@t3tools/shared/dynamic/catalog";

/**
 * Live layout for `ui_inspect` and the mount report. Slots and anchors come from the catalog;
 * panels, pages, and chrome are whatever is in this document. Overlap checks run on the mod's
 * own boxes after it mounts.
 */

const MOD_ID = /^[a-z0-9][a-z0-9-]{1,47}$/;
const MIN_OVERLAP_AREA = 64;
const CLIP_SLOP = 8;

const FLOW_SLOTS = new Set<DynamicSlotId>([
  "sidebar.top",
  "sidebar.footer",
  "sidebar.nav",
  "chat.header.trailing",
  "chat.banner",
  "composer.above",
  "thread.row.trailing",
]);

const LANDMARKS = [
  { id: "sidebar", selector: '[data-sidebar="sidebar"]' },
  { id: "chat.header", selector: "[data-chat-header]" },
  { id: "chat.timeline", selector: "[data-timeline-root]" },
  { id: "composer", selector: "[data-chat-composer-stack]" },
  { id: "rightPanel", selector: "[data-right-panel-surface-content]" },
  { id: "pendingBar", selector: '[data-slot="dynamic-pending-bar"]' },
] as const;

const toRect = (rect: DOMRect): DynamicRect => ({
  x: Math.round(rect.x),
  y: Math.round(rect.y),
  width: Math.round(rect.width),
  height: Math.round(rect.height),
});

function flowOf(style: CSSStyleDeclaration): DynamicLayoutFlow {
  if (style.display === "contents") return "contents";
  if (style.display === "grid" || style.display === "inline-grid") return "grid";
  if (style.display === "flex" || style.display === "inline-flex") {
    return style.flexDirection.startsWith("column") ? "column" : "row";
  }
  return "block";
}

function intersectsViewport(rect: DOMRect, view: Window): boolean {
  return (
    rect.width > 0 &&
    rect.height > 0 &&
    rect.bottom > 0 &&
    rect.right > 0 &&
    rect.top < view.innerHeight &&
    rect.left < view.innerWidth
  );
}

function occupantsIn(root: Element): DynamicLayoutOccupant[] {
  const seen = new Set<string>();
  const occupants: DynamicLayoutOccupant[] = [];
  const frames = root.matches("[data-dynamic-mod]")
    ? [root, ...root.querySelectorAll<Element>("[data-dynamic-mod]")]
    : [...root.querySelectorAll<Element>("[data-dynamic-mod]")];
  for (const frame of frames) {
    const modId = frame.getAttribute("data-dynamic-mod") ?? "";
    if (!MOD_ID.test(modId) || seen.has(modId)) continue;
    seen.add(modId);
    const key = frame.getAttribute("data-dynamic-item");
    occupants.push(key ? { modId, key: key.slice(0, 600) } : { modId });
    if (occupants.length >= 20) break;
  }
  return occupants;
}

/** The element's own box, or the union of its descendants when the element is `display: contents`. Never a parent, so an empty slot cannot claim the sidebar. */
function boxOf(element: Element, view: Window): DOMRect | null {
  const style = view.getComputedStyle(element);
  if (style.display === "none" || style.visibility === "hidden") return null;
  if (style.display !== "contents") {
    const rect = element.getBoundingClientRect();
    if (rect.width >= 1 || rect.height >= 1) return rect;
  }
  let left = Number.POSITIVE_INFINITY;
  let top = Number.POSITIVE_INFINITY;
  let right = Number.NEGATIVE_INFINITY;
  let bottom = Number.NEGATIVE_INFINITY;
  let found = false;
  const visit = (node: Element) => {
    for (const child of node.children) {
      const childStyle = view.getComputedStyle(child);
      if (childStyle.display === "none" || childStyle.visibility === "hidden") continue;
      if (childStyle.display === "contents") {
        visit(child);
        continue;
      }
      const rect = child.getBoundingClientRect();
      if (rect.width < 1 && rect.height < 1) continue;
      found = true;
      left = Math.min(left, rect.left);
      top = Math.min(top, rect.top);
      right = Math.max(right, rect.right);
      bottom = Math.max(bottom, rect.bottom);
    }
  };
  visit(element);
  return found ? new DOMRect(left, top, right - left, bottom - top) : null;
}

function regionFromElement(
  element: Element,
  id: string,
  kind: DynamicLayoutRegion["kind"],
  view: Window,
): DynamicLayoutRegion {
  const style = view.getComputedStyle(element);
  const hidden = style.display === "none" || style.visibility === "hidden";
  const rect = boxOf(element, view);
  const visible = !hidden && rect !== null && intersectsViewport(rect, view);
  return {
    id,
    kind,
    mounted: true,
    visible,
    ...(rect === null ? {} : { rect: toRect(rect) }),
    flow: flowOf(style),
    available: {
      width: Math.round(rect?.width ?? element.clientWidth),
      height: Math.round(rect?.height ?? element.clientHeight),
    },
    occupants: occupantsIn(element),
  };
}

function absent(id: string, kind: DynamicLayoutRegion["kind"]): DynamicLayoutRegion {
  return { id, kind, mounted: false, visible: false, occupants: [] };
}

function readPanel(doc: Document, view: Window): DynamicLayoutMap["panel"] {
  const surface = doc.querySelector("[data-right-panel-surface-content]");
  if (surface === null) return { open: false };
  const rect = surface.getBoundingClientRect();
  const flaggedOpen = surface.getAttribute("data-right-panel-open") !== "false";
  const id = surface.getAttribute("data-right-panel-surface");
  return {
    open: flaggedOpen && rect.width > 8 && rect.height > 8 && intersectsViewport(rect, view),
    ...(id ? { surface: id.slice(0, 200) } : {}),
  };
}

/** Every catalog slot and anchor, plus live panels, pages, and chrome landmarks. */
export function readLayoutMap(doc: Document, route: string): DynamicLayoutMap {
  const view = doc.defaultView ?? window;
  const regions: DynamicLayoutRegion[] = [];
  const push = (region: DynamicLayoutRegion) => {
    if (regions.length < DYNAMIC_MOD_LIMITS.layoutRegions) regions.push(region);
  };

  for (const slot of DYNAMIC_SLOTS) {
    const nodes = [...doc.querySelectorAll(`[data-dynamic-slot="${CSS.escape(slot.id)}"]`)];
    const visible = nodes.find((node) => {
      const box = node.parentElement ?? node;
      return intersectsViewport(box.getBoundingClientRect(), view);
    });
    if (nodes.length === 0) {
      push(absent(slot.id, "slot"));
      continue;
    }
    const measured = regionFromElement(visible ?? nodes[0]!, slot.id, "slot", view);
    const merged = new Map<string, DynamicLayoutOccupant>();
    for (const node of nodes) {
      for (const occupant of occupantsIn(node)) merged.set(occupant.modId, occupant);
    }
    push({ ...measured, occupants: [...merged.values()].slice(0, 20) });
  }

  for (const hook of DYNAMIC_ANCHOR_HOOKS) {
    let match: Element | null = null;
    try {
      match = doc.querySelector(hook.selector);
    } catch {
      match = null;
    }
    push(
      match === null
        ? absent(hook.selector, "anchor")
        : regionFromElement(match, hook.selector, "anchor", view),
    );
  }

  for (const panel of doc.querySelectorAll("[data-dynamic-panel]")) {
    const id =
      panel.getAttribute("data-dynamic-panel-id") ??
      panel.getAttribute("data-dynamic-panel") ??
      "panel";
    push(regionFromElement(panel, id.slice(0, 160), "panel", view));
  }
  for (const page of doc.querySelectorAll("[data-dynamic-page]")) {
    const id =
      page.getAttribute("data-dynamic-page-id") ?? page.getAttribute("data-dynamic-page") ?? "page";
    push(regionFromElement(page, id.slice(0, 160), "page", view));
  }
  for (const landmark of LANDMARKS) {
    const node = doc.querySelector(landmark.selector);
    push(
      node === null
        ? absent(landmark.id, "landmark")
        : regionFromElement(node, landmark.id, "landmark", view),
    );
  }

  return { route: route.slice(0, 2048), panel: readPanel(doc, view), regions };
}

function intersection(a: DynamicRect, b: DynamicRect): DynamicRect | null {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const bottom = Math.min(a.y + a.height, b.y + b.height);
  if (right - x < 1 || bottom - y < 1) return null;
  return {
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(right - x),
    height: Math.round(bottom - y),
  };
}

function area(rect: DynamicRect): number {
  return Math.round(rect.width * rect.height);
}

interface ModBox {
  readonly element: Element;
  readonly rect: DynamicRect;
  readonly position: string;
  readonly slotId: string | null;
  readonly contributionKey: string | null;
}

const HOST_CHROME =
  "[data-slot='dynamic-item'], [data-slot='dynamic-item-overlay'], [data-slot='dynamic-item-pill'], [data-slot='dynamic-item-dot']";

/** The host draws Keep and the unsaved ring inside the mod frame. Those boxes are not the mod. */
function isHostChrome(element: Element): boolean {
  return element.matches(HOST_CHROME);
}

function modBoxes(doc: Document, modId: string): ModBox[] {
  const view = doc.defaultView ?? window;
  const boxes: ModBox[] = [];
  const push = (frame: Element, element: Element) => {
    const style = view.getComputedStyle(element);
    if (style.display === "none" || style.visibility === "hidden" || style.display === "contents") {
      return;
    }
    const rect = toRect(element.getBoundingClientRect());
    if (rect.width < 1 || rect.height < 1) return;
    const slot = element.closest("[data-dynamic-slot]");
    boxes.push({
      element,
      rect,
      position: style.position,
      slotId: slot?.getAttribute("data-dynamic-slot") ?? null,
      contributionKey: frame.getAttribute("data-dynamic-item"),
    });
  };
  for (const frame of doc.querySelectorAll(`[data-dynamic-mod="${CSS.escape(modId)}"]`)) {
    const style = view.getComputedStyle(frame);
    const roots = style.display === "contents" ? [...frame.children] : [frame];
    for (const root of roots) {
      if (!isHostChrome(root)) push(frame, root);
      for (const nested of root.querySelectorAll<Element>("*")) {
        if (isHostChrome(nested)) continue;
        const nestedStyle = view.getComputedStyle(nested);
        if (nestedStyle.position === "fixed" || nestedStyle.position === "absolute") {
          push(frame, nested);
        }
      }
    }
  }
  return boxes;
}

function landmarkBoxes(doc: Document): Array<{ id: string; element: Element; rect: DynamicRect }> {
  const found: Array<{ id: string; element: Element; rect: DynamicRect }> = [];
  for (const landmark of LANDMARKS) {
    const element = doc.querySelector(landmark.selector);
    if (element === null) continue;
    const rect = toRect(element.getBoundingClientRect());
    if (rect.width < 1 || rect.height < 1) continue;
    found.push({ id: landmark.id, element, rect });
  }
  return found;
}

function overlapSuggestion(target: string, slotId: string | null): string {
  if (slotId === "app.overlay" || slotId === null) {
    // oxlint-disable-next-line t3code/no-untranslated-copy -- layout warnings are read by the agent, not shown in the UI
    return `This covers ${target}. app.overlay is only for a transient popover. Put a widget that stays in sidebar.footer, chat.banner, composer.above, chat.header.trailing, or a panel, and remove position:fixed.`;
  }
  // oxlint-disable-next-line t3code/no-untranslated-copy -- layout warnings are read by the agent, not shown in the UI
  return `This covers ${target}. Stay inside ${slotId}, drop position:fixed, or move the mod to sidebar.footer, chat.banner, composer.above, or a panel.`;
}

function pushWarning(warnings: DynamicLayoutWarning[], warning: DynamicLayoutWarning) {
  if (warnings.length >= DYNAMIC_MOD_LIMITS.layoutWarnings) return;
  const key = `${warning.kind}:${warning.target}:${warning.contributionKey ?? ""}`;
  if (
    warnings.some((entry) => `${entry.kind}:${entry.target}:${entry.contributionKey ?? ""}` === key)
  ) {
    return;
  }
  warnings.push(warning);
}

/**
 * Overlap, clipping, and fixed-in-flow findings for one mounted mod. A mod that sits in normal
 * flow inside a landmark is not a collision with that landmark.
 */
export function detectLayoutWarnings(
  doc: Document,
  modId: string,
): {
  readonly layoutWarnings: DynamicLayoutWarning[];
  readonly collisions: DynamicLayoutWarning[];
} {
  if (!MOD_ID.test(modId)) return { layoutWarnings: [], collisions: [] };
  const view = doc.defaultView ?? window;
  const viewport: DynamicRect = { x: 0, y: 0, width: view.innerWidth, height: view.innerHeight };
  const boxes = modBoxes(doc, modId);
  const landmarks = landmarkBoxes(doc);
  const warnings: DynamicLayoutWarning[] = [];

  for (const box of boxes) {
    const placed = box.position === "fixed" || box.position === "absolute";
    const flowSlot = box.slotId !== null && FLOW_SLOTS.has(box.slotId as DynamicSlotId);
    const contributionKey = box.contributionKey ?? undefined;
    if (flowSlot && placed) {
      pushWarning(warnings, {
        kind: "fixed-in-flow",
        modId,
        ...(contributionKey === undefined ? {} : { contributionKey }),
        target: box.slotId ?? "flow",
        suggestion: `Remove position:${box.position} inside ${box.slotId}. Flow slots size with the page. Use app.overlay only for a transient popover.`,
      });
    }

    for (const landmark of landmarks) {
      const inside =
        landmark.element.contains(box.element) &&
        box.position !== "fixed" &&
        box.position !== "absolute";
      if (inside) continue;
      const overlap = intersection(box.rect, landmark.rect);
      if (overlap === null || area(overlap) < MIN_OVERLAP_AREA) continue;
      pushWarning(warnings, {
        kind: "overlap",
        modId,
        ...(contributionKey === undefined ? {} : { contributionKey }),
        target: landmark.id,
        overlap: { area: area(overlap), rect: overlap },
        suggestion: overlapSuggestion(landmark.id, box.slotId),
      });
    }

    for (const other of doc.querySelectorAll("[data-dynamic-mod]")) {
      const otherId = other.getAttribute("data-dynamic-mod") ?? "";
      if (otherId === modId || !MOD_ID.test(otherId)) continue;
      if (other.contains(box.element) || box.element.contains(other)) continue;
      const otherRect = toRect(other.getBoundingClientRect());
      const overlap = intersection(box.rect, otherRect);
      if (overlap === null || area(overlap) < MIN_OVERLAP_AREA) continue;
      pushWarning(warnings, {
        kind: "overlap",
        modId,
        ...(contributionKey === undefined ? {} : { contributionKey }),
        target: otherId,
        overlap: { area: area(overlap), rect: overlap },
        suggestion: `This covers the ${otherId} mod. Give them different slots, or stack them in one column with width 100% and min-width 0.`,
      });
    }

    const outside = intersection(box.rect, viewport);
    const visibleArea = outside === null ? 0 : area(outside);
    if (visibleArea + CLIP_SLOP < area(box.rect)) {
      pushWarning(warnings, {
        kind: "offscreen",
        modId,
        ...(contributionKey === undefined ? {} : { contributionKey }),
        target: "viewport",
        suggestion:
          "Part of the mod is outside the window. Anchor it to a flow slot or a panel instead of a fixed position.",
      });
    }

    let clipper: Element | null = box.element.parentElement;
    while (clipper !== null) {
      if (isHostChrome(clipper)) {
        clipper = clipper.parentElement;
        continue;
      }
      const style = view.getComputedStyle(clipper);
      const clips =
        style.overflowX === "hidden" ||
        style.overflowX === "clip" ||
        style.overflowX === "auto" ||
        style.overflowX === "scroll" ||
        style.overflowY === "hidden" ||
        style.overflowY === "clip" ||
        style.overflowY === "auto" ||
        style.overflowY === "scroll" ||
        style.contain.includes("paint");
      if (clips) {
        const host = toRect(clipper.getBoundingClientRect());
        const shown = intersection(box.rect, host);
        if (shown === null || area(shown) + CLIP_SLOP < area(box.rect)) {
          const slot = clipper.getAttribute("data-dynamic-slot") ?? "its container";
          pushWarning(warnings, {
            kind: "clipped",
            modId,
            ...(contributionKey === undefined ? {} : { contributionKey }),
            target: slot,
            suggestion: `The mod overflows ${slot}. Use width 100%, min-width 0, and no position:fixed so it stays inside the slot.`,
          });
          break;
        }
      }
      clipper = clipper.parentElement;
    }
  }

  return {
    layoutWarnings: warnings,
    collisions: warnings.filter((warning) => warning.kind === "overlap"),
  };
}
