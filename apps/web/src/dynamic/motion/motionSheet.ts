// The engine's own adopted sheet, so `index.css` stays untouched (ENGINE_SPEC §10.3). The glass
// layer uses theme variables only, so a theme or a later restyle changes it with the tokens.
const DYNAMIC_MOTION_CSS = `
[data-dynamic-emerging]::before {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  opacity: 0;
  background: color-mix(in srgb, var(--background) 72%, transparent);
  box-shadow:
    inset 0 0.5px 0 color-mix(in srgb, var(--background) 80%, transparent),
    inset 0 0 0 0.5px color-mix(in srgb, var(--background) 40%, transparent),
    0 0 0 0.5px color-mix(in srgb, var(--foreground) 8%, transparent),
    0 1px 2px color-mix(in srgb, var(--foreground) 6%, transparent),
    0 4px 14px color-mix(in srgb, var(--foreground) 8%, transparent);
}
[data-dynamic-emerging="opaque"]::before {
  background: var(--muted);
}
@media (prefers-reduced-transparency: reduce) {
  [data-dynamic-emerging]::before {
    background: var(--muted);
  }
}
:root[data-dynamic-transition]::view-transition-old(root),
:root[data-dynamic-transition]::view-transition-new(root) {
  animation-duration: var(--dynamic-transition-duration, 150ms);
  animation-timing-function: cubic-bezier(0.4, 0, 0.6, 1);
}
`;

let installed: CSSStyleSheet | null = null;

export function ensureDynamicMotionSheet(): void {
  if (installed !== null || typeof document === "undefined") return;
  if (typeof CSSStyleSheet === "undefined" || !("adoptedStyleSheets" in document)) return;
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(DYNAMIC_MOTION_CSS);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  installed = sheet;
}
