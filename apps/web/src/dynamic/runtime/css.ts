import { sanitizeThemeCss, subscribeThemeCss } from "../../themeCss";

/**
 * Mod CSS (docs/dynamic/ENGINE_SPEC.md §6.4): one constructed sheet per mod, unlayered, adopted
 * after the theme's sheet so it wins ties. Sanitized like theme CSS unless the mod may fetch.
 * Pop-outs mirror the sheets through `subscribeDynamicSheets`.
 */

interface ModSheet {
  readonly modId: string;
  readonly sheet: CSSStyleSheet;
}

let modSheets: ReadonlyArray<ModSheet> = [];
const sheetListeners = new Set<() => void>();

function notifySheets(): void {
  for (const listener of sheetListeners) listener();
}

/** Mod CSS as applied, one text per mod in order, for documents that need their own copies. */
export function readDynamicSheetsCss(): ReadonlyArray<string> {
  return modSheets.map(({ sheet }) =>
    Array.from(sheet.cssRules, (rule) => rule.cssText).join("\n"),
  );
}

export function subscribeDynamicSheets(listener: () => void): () => void {
  sheetListeners.add(listener);
  return () => sheetListeners.delete(listener);
}

/** Keeps the mod sheets last, also after the theme adds its sheet. */
function syncAdoptedSheets(doc: Document): void {
  const ours = new Set(modSheets.map(({ sheet }) => sheet));
  doc.adoptedStyleSheets = [
    ...doc.adoptedStyleSheets.filter((sheet) => !ours.has(sheet)),
    ...modSheets.map(({ sheet }) => sheet),
  ];
}

let stopThemeWatch: (() => void) | null = null;

/** Applies a mod's CSS, replacing what it had. Throws when the browser rejects the text. */
export function applyModCss(
  doc: Document,
  modId: string,
  css: string,
  options: { readonly allowNetwork: boolean },
): CSSStyleSheet {
  const sheet = new CSSStyleSheet();
  if (options.allowNetwork) sheet.replaceSync(css);
  else sanitizeThemeCss(sheet, css);
  const existing = modSheets.findIndex((entry) => entry.modId === modId);
  modSheets =
    existing === -1
      ? [...modSheets, { modId, sheet }]
      : modSheets.map((entry, index) => (index === existing ? { modId, sheet } : entry));
  stopThemeWatch ??= subscribeThemeCss(() => syncAdoptedSheets(doc));
  syncAdoptedSheets(doc);
  notifySheets();
  return sheet;
}

export function removeModCss(doc: Document, modId: string): void {
  const removed = modSheets.find((entry) => entry.modId === modId);
  if (!removed) return;
  modSheets = modSheets.filter((entry) => entry !== removed);
  doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter((sheet) => sheet !== removed.sheet);
  if (modSheets.length === 0) {
    stopThemeWatch?.();
    stopThemeWatch = null;
  }
  notifySheets();
}

export function modSheet(modId: string): CSSStyleSheet | null {
  return modSheets.find((entry) => entry.modId === modId)?.sheet ?? null;
}
