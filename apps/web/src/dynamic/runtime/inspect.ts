import type {
  DynamicInspectNode,
  DynamicInspectProblem,
  DynamicInspectResult,
  DynamicProbe,
  DynamicRect,
} from "@t3tools/contracts";
import { DYNAMIC_MOD_LIMITS } from "@t3tools/contracts";

import { readLayoutMap } from "./layout";

/**
 * `ui_inspect` (docs/dynamic/ENGINE_SPEC.md §7.2): an outline of what this window shows, so the
 * agent can check a mod's result. Breadth-first from the scope, visible elements only, with stable
 * attributes, short text and problems such as zero size, clipping or low contrast.
 */

const SKIPPED_TAGS = new Set(["SCRIPT", "STYLE", "TEMPLATE", "NOSCRIPT", "LINK", "META"]);
const TEXT_LIMIT = 200;

const clip = (text: string, max = TEXT_LIMIT) =>
  text.length <= max ? text : `${text.slice(0, max - 1)}…`;

const toRect = (rect: DOMRect): DynamicRect => ({
  x: Math.round(rect.x),
  y: Math.round(rect.y),
  width: Math.round(rect.width),
  height: Math.round(rect.height),
});

function stableAttributes(element: Element): Record<string, string> {
  const attributes: Record<string, string> = {};
  for (const name of element.getAttributeNames()) {
    if (name === "id" || name === "role" || name.startsWith("data-") || name.startsWith("aria-")) {
      attributes[name] = clip(element.getAttribute(name) ?? "");
    }
  }
  return attributes;
}

function ownText(element: Element): string {
  let text = "";
  for (const child of element.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) text += child.textContent ?? "";
  }
  return text.replace(/\s+/g, " ").trim();
}

// ── Contrast ─────────────────────────────────────────────────────────────────────

type Rgba = readonly [number, number, number, number];

function parseColor(value: string): Rgba | null {
  const match = /rgba?\(([^)]+)\)/.exec(value);
  if (!match) return null;
  const parts = match[1]!
    .split(/[\s,/]+/)
    .filter(Boolean)
    .map(Number);
  if (parts.length < 3 || parts.some((part) => Number.isNaN(part))) return null;
  return [parts[0]!, parts[1]!, parts[2]!, parts[3] ?? 1];
}

const luminance = ([r, g, b]: Rgba) => {
  const channel = (value: number) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};

function contrastRatio(foreground: Rgba, background: Rgba): number {
  const [a, b] = [luminance(foreground), luminance(background)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function effectiveBackground(element: Element, view: Window): Rgba | null {
  for (let current: Element | null = element; current; current = current.parentElement) {
    const color = parseColor(view.getComputedStyle(current).backgroundColor);
    if (color && color[3] >= 0.95) return color;
  }
  return null;
}

// ── Walk ─────────────────────────────────────────────────────────────────────────

function scopeRoots(doc: Document, probe: DynamicProbe): Element[] {
  if (probe.selector) return Array.from(doc.querySelectorAll(probe.selector));
  if (probe.modId) {
    return Array.from(doc.querySelectorAll(`[data-dynamic-mod="${CSS.escape(probe.modId)}"]`));
  }
  return [doc.body];
}

export function inspectDocument(
  doc: Document,
  probe: DynamicProbe,
  route: string,
): DynamicInspectResult {
  const view = doc.defaultView ?? window;
  const maxNodes = Math.min(probe.maxNodes, DYNAMIC_MOD_LIMITS.inspectNodes);
  const nodes: DynamicInspectNode[] = [];
  const problems: DynamicInspectProblem[] = [];
  const queue: Array<{ readonly element: Element; readonly parent: number | null }> = scopeRoots(
    doc,
    probe,
  ).map((element) => ({ element, parent: null }));
  let truncated = false;
  while (queue.length > 0) {
    const { element, parent } = queue.shift()!;
    if (SKIPPED_TAGS.has(element.tagName)) continue;
    const style = view.getComputedStyle(element);
    if (style.display === "none" || style.visibility === "hidden") continue;
    const contents = style.display === "contents";
    if (!contents) {
      if (nodes.length >= maxNodes) {
        truncated = true;
        break;
      }
      const rect = element.getBoundingClientRect();
      const id = nodes.length;
      const item = element.closest("[data-dynamic-item]");
      const text = ownText(element);
      const label = element.getAttribute("aria-label");
      const role = element.getAttribute("role");
      nodes.push({
        id,
        parent,
        tag: element.tagName.toLowerCase(),
        ...(role ? { role } : {}),
        ...(label ? { label: clip(label) } : {}),
        ...(text ? { text: clip(text) } : {}),
        attributes: stableAttributes(element),
        rect: toRect(rect),
        ...(item?.getAttribute("data-dynamic-mod")
          ? { modId: item.getAttribute("data-dynamic-mod")! }
          : {}),
        ...(item
          ? { contributionKey: clip(item.getAttribute("data-dynamic-item") ?? "", 600) }
          : {}),
      });
      if ((rect.width === 0 || rect.height === 0) && (text || element.children.length > 0)) {
        // oxlint-disable-next-line t3code/no-untranslated-copy -- probe output read by the agent, not the user
        problems.push({ kind: "zero-size", node: id, detail: "Has content but no area." });
      } else if (
        rect.right < 0 ||
        rect.bottom < 0 ||
        rect.left > view.innerWidth ||
        rect.top > view.innerHeight
      ) {
        // oxlint-disable-next-line t3code/no-untranslated-copy -- probe output read by the agent, not the user
        problems.push({ kind: "offscreen", node: id, detail: "Outside the viewport." });
      }
      const clipsX = element.scrollWidth > element.clientWidth + 1 && style.overflowX !== "visible";
      const clipsY =
        element.scrollHeight > element.clientHeight + 1 && style.overflowY !== "visible";
      if ((clipsX && style.overflowX === "hidden") || (clipsY && style.overflowY === "hidden")) {
        // oxlint-disable-next-line t3code/no-untranslated-copy -- probe output read by the agent, not the user
        problems.push({ kind: "clipped", node: id, detail: "Content overflows and is hidden." });
      }
      if (text) {
        const foreground = parseColor(style.color);
        const background = effectiveBackground(element, view);
        if (foreground && background) {
          const ratio = contrastRatio(foreground, background);
          if (ratio < 3) {
            problems.push({
              kind: "low-contrast",
              node: id,
              // oxlint-disable-next-line t3code/no-untranslated-copy -- probe output read by the agent, not the user
              detail: `Text contrast ${ratio.toFixed(2)}:1, below 3:1.`,
            });
          }
        }
      }
      for (const child of element.children) queue.push({ element: child, parent: id });
    } else {
      for (const child of element.children) queue.push({ element: child, parent });
    }
  }
  return {
    kind: "inspect",
    route,
    appearance: doc.documentElement.classList.contains("dark") ? "dark" : "light",
    viewport: {
      width: view.innerWidth,
      height: view.innerHeight,
      devicePixelRatio: view.devicePixelRatio,
    },
    nodes,
    problems,
    truncated,
    layout: readLayoutMap(doc, route),
  };
}
