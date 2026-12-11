import type {
  DynamicContribution,
  DynamicContributionMount,
  DynamicCssMount,
  DynamicRect,
} from "@t3tools/contracts";

import { isItemMounted } from "./ModItem";

/**
 * What a mod looks like on screen right after it loads (docs/dynamic/ENGINE_SPEC.md §7.2):
 * which contributions rendered and where, CSS selectors that matched nothing, and class names
 * no stylesheet defines (Tailwind only has CSS for classes the app already uses).
 */

export interface MountedContribution {
  readonly key: string;
  readonly itemKey: string;
  readonly contribution: DynamicContribution;
  /** Its boundary caught an error, or its setup failed. */
  readonly failed: boolean;
}

const itemSelector = (itemKey: string) => `[data-dynamic-item="${CSS.escape(itemKey)}"]`;

/** The box of a `display: contents` frame: the union of its children's boxes. */
function frameRect(frame: Element): DynamicRect | undefined {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  const visit = (element: Element) => {
    for (const child of element.children) {
      const rect = child.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) {
        visit(child);
        continue;
      }
      left = Math.min(left, rect.left);
      top = Math.min(top, rect.top);
      right = Math.max(right, rect.right);
      bottom = Math.max(bottom, rect.bottom);
    }
  };
  visit(frame);
  if (left === Infinity) return undefined;
  return {
    x: Math.round(left),
    y: Math.round(top),
    width: Math.round(right - left),
    height: Math.round(bottom - top),
  };
}

export function contributionMounts(
  doc: Document,
  contributions: ReadonlyArray<MountedContribution>,
  anchorMatches: (itemKey: string) => number,
): DynamicContributionMount[] {
  return contributions.map(({ key, itemKey, contribution, failed }): DynamicContributionMount => {
    if (failed) return { key, mounted: false, reason: "error" };
    switch (contribution.kind) {
      case "command":
      case "effect":
        return { key, mounted: true };
      case "override":
        if (contribution.mode !== "before" && contribution.mode !== "after") {
          return isItemMounted(itemKey)
            ? { key, mounted: true }
            : { key, mounted: false, reason: "not-on-screen" };
        }
        break;
      case "anchor":
        if (anchorMatches(itemKey) === 0)
          return { key, mounted: false, reason: "selector-no-match" };
        break;
      default:
        break;
    }
    const frame = doc.querySelector(itemSelector(itemKey));
    if (frame === null) return { key, mounted: false, reason: "not-on-screen" };
    const rect = frameRect(frame);
    return rect ? { key, mounted: true, rect } : { key, mounted: true };
  });
}

// Pseudo-classes and elements that only match in some states, or never in querySelector.
const STATEFUL_PSEUDO =
  /::?(?:hover|focus|focus-visible|focus-within|active|visited|target|before|after|placeholder|selection|marker|first-line|first-letter|backdrop|file-selector-button|placeholder-shown|-webkit-[a-z-]+|-moz-[a-z-]+)(?![\w-])/g;

function styleRules(rules: CSSRuleList, into: CSSStyleRule[]): void {
  for (const rule of rules) {
    if (rule instanceof CSSStyleRule) into.push(rule);
    else if ("cssRules" in rule && rule.cssRules instanceof CSSRuleList)
      styleRules(rule.cssRules, into);
  }
}

/** Splits a selector list at its top-level commas. */
function splitSelectorList(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const char of text) {
    if (char === "(" || char === "[") depth += 1;
    else if (char === ")" || char === "]") depth -= 1;
    if (char === "," && depth === 0) {
      parts.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

export function cssMount(doc: Document, sheet: CSSStyleSheet | null): DynamicCssMount | null {
  if (sheet === null) return null;
  const rules: CSSStyleRule[] = [];
  styleRules(sheet.cssRules, rules);
  const unmatched: string[] = [];
  for (const rule of rules) {
    for (const selector of splitSelectorList(rule.selectorText)) {
      const probe = selector.replace(STATEFUL_PSEUDO, "").trim() || "*";
      let matches = true;
      try {
        matches = doc.querySelector(probe) !== null;
      } catch {
        matches = true;
      }
      if (!matches && !unmatched.includes(selector)) unmatched.push(selector);
      if (unmatched.length >= 50) break;
    }
    if (unmatched.length >= 50) break;
  }
  return { rules: sheet.cssRules.length, unmatchedSelectors: unmatched };
}

const CLASS_IN_SELECTOR = /\.((?:\\.|[\w-])+)/g;

function definedClasses(doc: Document): Set<string> {
  const classes = new Set<string>();
  const sheets = [...Array.from(doc.styleSheets), ...doc.adoptedStyleSheets];
  for (const sheet of sheets) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    const styles: CSSStyleRule[] = [];
    styleRules(rules, styles);
    for (const rule of styles) {
      for (const match of rule.selectorText.matchAll(CLASS_IN_SELECTOR)) {
        classes.add(match[1]!.replace(/\\(.)/g, "$1"));
      }
    }
  }
  return classes;
}

/** Class names inside the mod's items that no stylesheet in the document defines. */
export function unstyledClasses(doc: Document, modId: string): string[] {
  const frames = doc.querySelectorAll(`[data-dynamic-mod="${CSS.escape(modId)}"]`);
  if (frames.length === 0) return [];
  const used = new Set<string>();
  for (const frame of frames) {
    for (const element of frame.querySelectorAll("[class]")) {
      for (const name of element.classList) used.add(name);
    }
  }
  if (used.size === 0) return [];
  const defined = definedClasses(doc);
  return [...used].filter((name) => !defined.has(name)).slice(0, 100);
}
