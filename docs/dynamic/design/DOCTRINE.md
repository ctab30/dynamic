# Dynamic design doctrine

Version 1, 2026-12-11. Owner's direction: "a zen, Apple-inspired, timeless design. No AI slop."
Built from `research-apple.md`, `research-zen.md`, `research-slop.md` and `research-audit.md` in this folder.
Every number here is either Apple-measured, computed (scripts in `scripts-doctrine/`), or a director's call marked **[call]**.
Where the four research files disagreed, this document decides. Designers do not reopen those decisions inside a mockup.

---

## 1. Manifesto

1. Dynamic speaks the Mac's own grammar, so nothing in it needs explaining.
2. The base interface is an empty vessel. The user and their agent fill it, so the chrome stays quiet enough for their changes to be heard.
3. Space separates, tone ranks, color means something: one accent for "you", one red for "failed", and nothing else.
4. At rest, nothing moves. Motion answers an action or marks a real change, then stops.
5. The single moment of wonder is a new thing arriving: it condenses out of glass into place, and then it is simply there.
6. Every element earns its place. Whatever can wait, waits behind a hover, a click or a key.
7. Timeless means unfashionable: no glow, no gradient, no sparkle, nothing we would be embarrassed by in five years.

---

## 2. Hard rules (each one is checkable)

| #   | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | How it is checked                                                   |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| R1  | **Hue budget.** Outside code and diff views, at most two chromatic hues are visible (OKLCH C > 0.03): the accent, plus alert red only when something failed or is destructive (caution orange takes red's slot for non-failure warnings).                                                                                                                                                                                                                                                      | Pixel-sample the screenshot; inspect computed colors.               |
| R2  | **Accent roles.** The accent appears in at most three roles per screen: (a) the one prominent action of a region, (b) "needs you" status glyphs and the unsaved-mod dot, (c) selection and focus. Never on resting icons, never on the background of more than one control per region.                                                                                                                                                                                                         | Count accent-colored elements by role.                              |
| R3  | **Contrast floor.** Information-bearing text is at least 4.5:1 and informational glyphs at least 3:1 against the composited surface, in light, dark, Increase Contrast and Reduce Transparency. `label-3` and `label-4` never carry information.                                                                                                                                                                                                                                               | Contrast script on every text/surface pair.                         |
| R4  | **Type.** `system-ui` (SF Pro) for all UI; mono only for code, paths, hashes, diffs and terminal. Sizes only from the ramp (§3.5). At most 4 sizes per pane. Weights 400 and 600 only. No `letter-spacing` (Chromium applies SF tracking itself, measured). No `text-transform: uppercase`. Nothing under 11px.                                                                                                                                                                                | Grep CSS; computed-style audit.                                     |
| R5  | **Spacing.** Only scale values (§3.7) or the listed platform constants. The gap between groups is at least 2x the gap within a group.                                                                                                                                                                                                                                                                                                                                                          | Computed margins/gaps.                                              |
| R6  | **Shape.** Radii only from the scale (§3.6). Nested radii are concentric: `r_inner = max(r_outer - inset, 4)`. No rectangular container above 16px radius. Capsules only for floating single-line controls. Web content never draws window corners.                                                                                                                                                                                                                                            | Inspect border-radius pairs.                                        |
| R7  | **Glass allowlist.** `backdrop-filter` only on: sidebar, toolbar and header control groups, right-panel tab bar, composer, pending bar, mod chip, menus/popovers/palette, and an emerging item for at most 600ms. Never on content at rest, never glass inside glass. At most 4 glass regions at rest (all header capsules together count as one), plus the pending bar while changes are pending. Regular variant only (fill alpha at least 0.72 light / 0.78 dark), no refraction over text. | Grep `backdrop-filter` selectors; count regions at rest.            |
| R8  | **Lines.** Zero borders on in-flow content. One hairline (§3.3) only at pane seams, under pinned headers, and on unfilled text inputs. Never two parallel lines closer than 8px. Floating surfaces have no CSS `border`: their edge lives inside the shadow token.                                                                                                                                                                                                                             | Grep `border`; visual check for doubled rules.                      |
| R9  | **Shadow.** Only floating layers cast shadows. Neutral black only, at most 3 layers, never colored, never zero-offset glow.                                                                                                                                                                                                                                                                                                                                                                    | Grep `box-shadow` colors.                                           |
| R10 | **Stillness.** No infinite animation except the Working arc (at least 1.2s per turn, only while an agent runs, paused when hidden). No easing outside [0,1] (no overshoot). 0ms for selection, thread switch, tab switch, typing and palette open. UI transitions at most 250ms perceptual; the emerge at most 400ms perceptual. All motion interruptible. Reduce Motion: opacity crossfades of 150ms or less, nothing else.                                                                   | Grep `infinite`, inspect curves, record a screen.                   |
| R11 | **Status without pills.** No status pill, badge or colored row. Every status has a unique glyph shape, and its words are always available (tooltip, header, `aria-label`).                                                                                                                                                                                                                                                                                                                     | Render all 9 statuses in grayscale; each must stay distinguishable. |
| R12 | **Disclosure budgets at rest.** Sidebar row: at most 3 visible elements. Chat header: at most 5 controls. Composer: at most 7 controls. Message: 0 action buttons. Every hidden control is reachable by keyboard focus, context menu, menu bar command and touch. Revealing never shifts layout.                                                                                                                                                                                               | Count in a resting screenshot; tab through.                         |
| R13 | **Stable core.** Send, model picker, sidebar toggle, right-panel tabs and Commit & Push keep their position and size in every View. Agent mods never move them as a side effect. Nothing critical sits at the window bottom except the composer and what is attached to it.                                                                                                                                                                                                                    | Diff core-control bounding boxes across Views.                      |
| R14 | **Copy.** HIG capitalization (title-style for buttons, menu items, segments, page titles; sentence-style elsewhere). Verb + object. No em dashes, exclamation marks, emoji, "AI", "magic" or sparkle language. Meta lines carry at most 2 facts. No success toasts; errors appear where they happened and name the fix.                                                                                                                                                                        | Grep strings.                                                       |
| R15 | **Evidence.** No mockup is reviewed without light, dark, Increase Contrast and Reduce Transparency, plus empty, loading, error, long-title, 40+ threads and 900px-wide states, all with real T3 data (real repo names, real diffs).                                                                                                                                                                                                                                                            | Review packet completeness.                                         |

---

## 3. Token system

Delivery: ship as a built-in theme (palette roles plus the theme `css` field), not `:root` edits. Themed tokens sit behind `html[data-theme-id]:not([data-theme-id=""])` and outrank `:root` (audit §1). Interpretations override only the values marked as theirs in §11.

### 3.1 Layers

| Layer          | What lives there                                                                                                                           | Surface rule                              |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------- |
| **Content**    | Transcript (bubbles, prose, code, tool rows, diffs), Views page, Settings forms, right-panel contents (terminal, browser page, file, diff) | Opaque. No glass, no shadow, no border.   |
| **Functional** | Sidebar, toolbar control groups, composer, pending bar, mod chip, menus, popovers, command palette, sheets                                 | May use glass (R7). Floats above content. |

### 3.2 Backgrounds (baseline values; Native uses them verbatim)

| Token                  | Light                                      | Dark                                | Use                                                                                   |
| ---------------------- | ------------------------------------------ | ----------------------------------- | ------------------------------------------------------------------------------------- |
| `--bg-canvas`          | `#FFFFFF`                                  | `#1E1E1E`                           | Window and content background (Apple `windowBackgroundColor`, measured)               |
| `--bg-under`           | `#F6F6F6`                                  | `#282828`                           | Behind grouped forms (Settings), drag ghosts (Apple `underPageBackgroundColor`)       |
| `--bg-sidebar`         | native vibrancy; opaque fallback `#F4F4F6` | native vibrancy; fallback `#262628` | Sidebar (fallback used when vibrancy is off, Reduce Transparency, or window inactive) |
| `--bg-selected-unemph` | `#DCDCDC`                                  | `#464646`                           | Selection when the sidebar or window is not focused (Apple, measured)                 |
| `--bg-text-selection`  | `#B3D7FF`                                  | `#3F638B`                           | Text selection (Apple, measured)                                                      |

Dark is never `#000` (today's T3 dark background is `#000`; audit §2.3).

### 3.3 Labels, fills, separators

Labels are alpha over whatever surface they sit on, so they adapt to glass and tonal fills.

| Token       | Light             | Dark                    | Contrast on canvas (L / D)                       | Use                                                                     |
| ----------- | ----------------- | ----------------------- | ------------------------------------------------ | ----------------------------------------------------------------------- |
| `--label-1` | `rgba(0,0,0,.85)` | `rgba(255,255,255,.85)` | 15.1 / 12.3                                      | Primary text, active icons                                              |
| `--label-2` | `rgba(0,0,0,.58)` | `rgba(255,255,255,.55)` | 5.3 / 5.9 (at least 5.1 on every opaque surface) | Secondary text, placeholder, informational glyphs, resting chrome icons |
| `--label-3` | `rgba(0,0,0,.26)` | `rgba(255,255,255,.25)` | 1.9 / 2.3                                        | Decoration only: breadcrumb slash, disabled, empty slots                |
| `--label-4` | `rgba(0,0,0,.10)` | `rgba(255,255,255,.10)` | n/a                                              | Watermarks, drag ghosts                                                 |

**[call]** Light `--label-2` is raised from Apple's measured 0.50 to 0.58: Apple's value is 3.95:1 on white and fails AA. Dark keeps Apple's 0.55 (5.9:1).

| Token        | Light                               | Dark                     | Use                                                                   |
| ------------ | ----------------------------------- | ------------------------ | --------------------------------------------------------------------- |
| `--fill-1`   | `rgba(0,0,0,.098)`                  | `rgba(255,255,255,.098)` | Selected tab or segment, switch track off                             |
| `--fill-2`   | `rgba(0,0,0,.078)`                  | `rgba(255,255,255,.078)` | Pressed state, active borderless button                               |
| `--fill-3`   | `rgba(0,0,0,.047)`                  | `rgba(255,255,255,.06)`  | Tonal surfaces: user bubble, code block, inline code, opaque composer |
| `--fill-4`   | `rgba(0,0,0,.027)`                  | `rgba(255,255,255,.035)` | Row hover                                                             |
| `--sep`      | `rgba(0,0,0,.10)`                   | `rgba(255,255,255,.12)`  | The one hairline (Apple `separatorColor`)                             |
| `--hairline` | `0.5px` at 2dppx and up, else `1px` | same                     | One device pixel                                                      |

Fills are Apple's five system fills; dark `--fill-3`/`--fill-4` are nudged up one step because `#1E1E1E` needs more lift to read.

### 3.4 Accent and semantic color

**One accent, the user's own.** Dynamic follows the macOS accent (HIG: the system "applies their color throughout your app"). Electron exposes it (`AccentColor` CSS keyword and `systemPreferences.getAccentColor()`, both verified in Electron 44).

| Token           | Light                                                                      | Dark                                  | Rule                                                                                 |
| --------------- | -------------------------------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------ |
| `--accent`      | system accent (fallback `#007AFF`)                                         | same                                  | Selection fill, focus, the unsaved dot, needs-you glyphs                             |
| `--accent-text` | system `link` color (fallback `#0068DA`, 5.3:1)                            | fallback `#419CFF`, 5.9:1             | Accent-colored text and links. `#007AFF` itself is only 4.0:1, so it never sets text |
| `--accent-fill` | system selected-content background (fallback `#0064E1`, white label 5.4:1) | fallback `#0059D1`, white label 6.3:1 | Background of the one prominent button                                               |
| `--on-accent`   | `#FFFFFF`                                                                  | `#FFFFFF`                             | Label on `--accent-fill`. If a user accent yields under 4.5:1, switch to `#000000`   |
| `--focus-ring`  | `rgba(0,103,244,.50)`                                                      | `rgba(26,169,255,.50)`                | 3px outer ring, offset 1px (Apple `keyboardFocusIndicatorColor`)                     |

If the system accent isn't blue, derive `--accent-text` and `--accent-fill` by moving OKLCH lightness until they pass 4.5:1. Never change hue or chroma. The hue ban in the slop gate covers Dynamic's own colors; a purple system accent the user chose is theirs.

| Token                          | Light                             | Dark                              | Allowed on                                                                                                                  |
| ------------------------------ | --------------------------------- | --------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `--alert`                      | `#D70015` (5.4:1)                 | `#FF6165` (5.7:1)                 | Failed glyph, error text, destructive button label. Never a fill except destructive confirmation                            |
| `--caution`                    | `#C55300`                         | `#FF9230`                         | Glyph only (rate limited, context nearly full). Its text stays `--label-1` (`#C55300` is 4.2:1 on tonal, too weak for text) |
| `--diff-add` / `--diff-add-bg` | `#008932` / `rgba(52,199,89,.10)` | `#30D158` / `rgba(48,209,88,.12)` | Diff and code views only                                                                                                    |
| `--diff-del` / `--diff-del-bg` | `--alert` / `rgba(255,56,60,.08)` | `--alert` / `rgba(255,66,69,.12)` | Diff and code views only                                                                                                    |

Increase Contrast: `--label-2` goes to .72 light / .70 dark, `--sep` to .30 / .35, fallback accent to `#1E6EF4` / `#5CB8FF`, glass becomes opaque with a 1px `--label-2` border.

Syntax highlighting uses at most 4 hues at OKLCH chroma 0.10 or less, none of them in the 235 to 300 degree HSL band.

### 3.5 Type

Stack: `--font-ui: system-ui, -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif;` (Chromium ignores `-apple-system`; `system-ui` resolves to SF Pro with Apple's per-size tracking, measured to 0.01px). Inter stays only as a non-Mac fallback and must never render on macOS.
`--font-mono: "SF Mono Local", ui-monospace, Menlo, monospace;` where "SF Mono Local" is an `@font-face` reading `/System/Library/Fonts/SFNSMono.ttf` through an app protocol (license check open, §12). Until then Menlo.

| Token        | Size / line                                         | Weight                              | Use                                                                         |
| ------------ | --------------------------------------------------- | ----------------------------------- | --------------------------------------------------------------------------- |
| `caption`    | 11 / 14                                             | 400 (600 for sidebar group headers) | Timestamps, kbd hints, row age, metadata, group headers                     |
| `small`      | 12 / 15                                             | 400                                 | Tool and work-log rows, composer control labels, panel tab labels, tooltips |
| `body`       | 13 / 16                                             | 400, 600 emphasized                 | Sidebar rows, menus, buttons, header title, form rows                       |
| `read`       | 14 / 22 **or** 13 / 20 (interpretation chooses one) | 400, 600 for bold                   | Transcript prose, user bubbles                                              |
| `title3`     | 15 / 20                                             | 600                                 | Markdown h2, Settings section heads                                         |
| `title2`     | 17 / 22                                             | 600                                 | Markdown h1, sheet and dialog titles                                        |
| `title1`     | 22 / 26                                             | 600                                 | Page titles (Views, Settings)                                               |
| `largeTitle` | 26 / 32                                             | 400                                 | The one line in an empty thread. Nowhere else                               |
| `code`       | 12 / 18                                             | 400                                 | Code blocks, diffs, terminal. Inline code at 0.92em of its parent           |

- Sizes 11 to 26 and their leading are Apple's macOS text styles. **[call]** Headline's Bold becomes 600 so the app runs on two weights; the selected sidebar item is 600 as in macOS 27.
- Markdown h3 is `read` at 600. Headings get 24 above and 8 below.
- Prose measure: `max-width: 46em` of the `read` size (644px at 14px, 598px at 13px). Code blocks and diffs may widen to 64em.
- Counts, times, durations, token counts and diff stats use `font-variant-numeric: tabular-nums` in the UI font, never mono.

### 3.6 Radius and concentricity

| Token      | px         | Use                                                                             |
| ---------- | ---------- | ------------------------------------------------------------------------------- |
| `--r-xs`   | 4          | Inline code, kbd, checkbox, thumbnails under 40px. The minimum radius           |
| `--r-sm`   | 6          | Controls: buttons, fields, pop-ups, segments, menu-item highlight               |
| `--r-md`   | 8          | Sidebar selection, row hover, code blocks, diff blocks, View thumbnails         |
| `--r-lg`   | 12         | User bubbles, menus, popovers, Settings groups, multi-line composer             |
| `--r-xl`   | 16         | Command palette, sheets                                                         |
| `--r-full` | height / 2 | Pending bar, mod chip, toolbar glass groups, single-line composer (Quiet glass) |

Pairs that must hold: menu 12 with 6 inset gives item highlight 6. Palette 16 with 8 inset gives rows 8. Composer 12 with 6 inset gives controls 6. Window corners are the system's (16 to 20pt); a surface touching a window corner uses `window_radius - inset`.
Continuous corners: where an interpretation allows it, `@supports (corner-shape: squircle)` on radii of 12 or more only, with the radius multiplied by 1.6 and tuned by eye against a native popover. Plain `border-radius` is the fallback.

### 3.7 Spacing

| px      | Use                                                       |
| ------- | --------------------------------------------------------- |
| 2, 4, 6 | Inside controls only (icon to label, label to field is 6) |
| 8       | Default sibling gap, gap within a turn                    |
| 12      | Group padding, paragraph gap, composer padding            |
| 16      | Pane padding, sidebar group gap                           |
| 24      | Between turns, space above headings, section gap          |
| 32      | Minimum transcript side margin, between major sections    |
| 48      | Above page titles                                         |
| 64      | Empty-state top offset                                    |

Platform constants allowed off-scale: 10 (sidebar selection inset), 13 (indent per level), 19 (traffic-light x in a 52pt toolbar), and heights 24, 28, 32, 36, 40, 52 (Apple control and bar heights, measured).
Structure: unified toolbar 52pt, traffic lights at x 19, centered. Sidebar rows 28 or 32 (interpretation), at most two levels (projects, threads). Hit targets at least 24x24, 28x28 by default.

### 3.8 Shadows

| Token            | Light                                                                                | Dark                                                                                              | On                               |
| ---------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- | -------------------------------- |
| `--shadow-float` | `0 0 0 .5px rgba(0,0,0,.10), 0 2px 6px rgba(0,0,0,.06), 0 10px 30px rgba(0,0,0,.14)` | `0 0 0 .5px rgba(0,0,0,.55), inset 0 0 0 .5px rgba(255,255,255,.08), 0 12px 36px rgba(0,0,0,.45)` | Menus, popovers, palette, sheets |
| `--shadow-glass` | `0 1px 2px rgba(0,0,0,.06), 0 4px 14px rgba(0,0,0,.08)`                              | `0 1px 2px rgba(0,0,0,.30), 0 6px 18px rgba(0,0,0,.30)`                                           | Floating glass controls          |
| `--shadow-drag`  | `0 6px 20px rgba(0,0,0,.16)`                                                         | `0 6px 20px rgba(0,0,0,.45)`                                                                      | A row being dragged              |

The 0.5px ring inside `--shadow-float` is the contact edge Apple draws on menus. It counts as part of the shadow, not as a border.

### 3.9 Liquid Glass, restrained (floating controls only)

Regular variant only. Clear glass is never used: Dynamic has no media backgrounds behind its chrome.

```css
/* small glass: toolbar groups, composer, pending bar, mod chip */
--glass-fill: rgba(252, 252, 253, 0.72); /* dark: rgba(40,40,42,.78) */
--glass-filter: blur(16px) saturate(170%);
--glass-rim:
  inset 0 0.5px 0 rgba(255, 255, 255, 0.8), /* top specular */
  inset 0 0 0 0.5px rgba(255, 255, 255, 0.4), /* rim light */
  0 0 0 0.5px rgba(0, 0, 0, 0.08); /* macOS 27 darkened edge */
/* dark rim: inset 0 .5px 0 rgba(255,255,255,.16), inset 0 0 0 .5px rgba(255,255,255,.07), 0 0 0 .5px rgba(0,0,0,.50) */
/* thick glass: menus, popovers, palette */
--glass-thick-fill: rgba(250, 250, 252, 0.86); /* dark: rgba(38,38,40,.86) */
--glass-thick-filter: blur(32px) saturate(180%);
/* large glass: sidebar, when not using native vibrancy */
--glass-sidebar-fill: rgba(244, 244, 246, 0.78); /* dark: rgba(30,30,32,.72) */
--glass-sidebar-filter: blur(30px) saturate(180%);
```

- Fill alphas are floors, computed: at 0.72 light and 0.78 dark, `--label-2` stays at or above 4.5:1 even over bright content behind. Lower values fail.
- Nearby controls share one glass container (one `backdrop-filter` surface), never one per button.
- Press feedback: fill lightens one step (+0.06 white) for the press. No scale, no bounce, no glow.
- No glass on glass: a control inside a glass surface uses `--fill-2`/`--fill-1`.
- Non-interactive text (titles, status) never sits on glass: it "looks like a button" (HIG).
- No SVG refraction anywhere text is behind. Specular rim only.
- `prefers-reduced-transparency`: every glass fill becomes opaque (`#F6F6F6` light / `#2C2C2E` dark), `backdrop-filter: none`.
- Window inactive (`data-window-active="false"` from BrowserWindow focus/blur): glass goes opaque, selection uses `--bg-selected-unemph`, the prominent button drops to `--fill-1` with `--label-1` text. The Working arc keeps turning.
- Scroll edge effects replace dividers: under a bar with free-floating title text, a **hard** edge (opaque backing, 0.9 alpha); under floating controls, a **soft** edge (`backdrop-filter: blur(12px)` masked `linear-gradient(#000 40%, transparent)`, bar height + 16px). One per edge, never stacked.

---

## 4. Iconography

- **One family.** Lucide (already in 376 files), restyled to SF Symbols metrics. Custom glyphs (status, checkmark) are drawn on the same 24-unit grid with round caps and joins. No second family, no emoji, no brand illustrations.
- **Size to the text.** 14px box next to 12px text, 16px next to 13 to 14px text, 18px in the toolbar. Status glyphs are 8px inside a fixed 16px slot.
- **Stroke to the text stem.** Rendered stroke 1.15 to 1.2px next to 400 text: `stroke-width` 2.0 at 14px, 1.75 at 16px, 1.56 at 18px. Add 0.25 next to 600 text.
- **Tone.** `--label-2` at rest, `--label-1` on hover or when active. Accent only for needs-you glyphs and the Keep check mark's one moment.
- **Variants.** Outline by default; filled only for on and selected states. No enclosures (circles, squares) except status glyphs. Never a tinted icon tile.
- **Menus.** No icon on menu items (macOS 27 cut them back), except one glyph introducing a group of related items, or a glyph that identifies the object itself (file type, provider).
- **Rows.** No favicons or brand logos in work-log rows at rest; one monochrome tool glyph per row type. Project icons are monochrome glyphs or initials in `--label-2`; the 34-entry hue palette (`projectIconColors.ts`) is retired. Context chips collapse to neutral ink; the glyph tells the kind.
- **Forbidden.** Sparkles, wands, starbursts or robot heads for "AI". Keep is a check mark (SF `checkmark`), never a star.
- **Toolbar.** Symbol buttons are borderless and grouped on one glass piece. Text buttons sit in their own container. Never an outlined circle around a symbol.

---

## 5. Status language (no pills)

The sidebar row has a fixed 16px leading status slot (reserved even when empty, so titles align). Glyphs are 8px. Weight 600 on the title means "something here is new for you".

| Status               | Glyph                                | Tone        | Motion                                                                                      | Title weight                                                      | Words (tooltip, header, aria)             |
| -------------------- | ------------------------------------ | ----------- | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ----------------------------------------- |
| Working              | three-quarter ring, 1.5px stroke     | `--label-2` | Rotates 1.2s per turn, linear. Paused when the window is hidden. Static under Reduce Motion | 400                                                               | "Working" plus elapsed time in the header |
| Pending Approval     | filled disc                          | `--accent`  | none                                                                                        | 600                                                               | "Waiting for your approval"               |
| Awaiting Input       | ring with a 3px center dot           | `--accent`  | none                                                                                        | 600                                                               | "Waiting for your answer"                 |
| Plan Ready           | hollow ring                          | `--accent`  | none                                                                                        | 600                                                               | "Plan ready for review"                   |
| Completed, unseen    | small check                          | `--label-2` | none                                                                                        | 600                                                               | "Finished"                                |
| Completed, seen      | nothing                              | n/a         | n/a                                                                                         | 400                                                               | Absence is the status                     |
| Failed               | small x                              | `--alert`   | none                                                                                        | 600 until seen, then 400 (the x stays until retried or dismissed) | "Failed: <reason>"                        |
| Waiting              | short horizontal bar                 | `--label-2` | none                                                                                        | 400                                                               | "Queued"                                  |
| Connecting / Offline | dashed ring / dashed ring with slash | `--label-2` | none                                                                                        | 400                                                               | "Connecting" / "Offline"                  |

- A collapsed project shows its children's strongest glyph (needs you, then failed, then working). No numeric counts in the sidebar.
- The Dock badge carries the count of needs-you threads. That is the only number.
- The chat header states the status in words, `small` size, `--label-2`, after the title.
- The command palette and search use the same glyphs. One resolver feeds the sidebar, palette and header (today there are two disconnected systems; audit §2.4).
- No colored row backgrounds, no colored left stripes, no pulse.

---

## 6. Progressive disclosure

| Surface          | At rest                                                                                                                                           | Revealed by hover, focus, tap or context menu                                                               |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Sidebar row      | Status slot, title, age (`caption`, `--label-2`)                                                                                                  | Age is replaced in place by up to 3 actions (pin, archive, more)                                            |
| Project header   | Name                                                                                                                                              | Disclosure chevron, new-thread "+"                                                                          |
| Sidebar footer   | Settings only                                                                                                                                     | PRs, Issues and Usage move to the palette and menu bar                                                      |
| Chat header      | Sidebar toggle, `project / thread` title, PR chip (only if a PR exists), Commit & Push (only if there is something to commit), right-panel toggle | Terminal, maximize and thread-panel toggles appear on hover of the trailing group; all are in the View menu |
| Composer         | Field, model, effort, mode (text pop-up buttons), attach, mic, send. Permission mode hidden while it equals the default (existing behavior)       | Chevrons on the pop-ups; extra options in the overflow                                                      |
| Message          | Content only                                                                                                                                      | Copy, retry, fork; model, tokens and duration in `caption`                                                  |
| Work log         | One summary line per group: "Read 6 files, ran 3 commands, edited 2"                                                                              | Full rows. The running step stays visible with elapsed seconds                                              |
| Diffs            | More than 40 changed lines collapse to `+42 -7, 3 files` plus the first hunk                                                                      | Full diff                                                                                                   |
| Tool output      | More than 12 lines collapse                                                                                                                       | "Show 84 More Lines"                                                                                        |
| Right-panel tabs | Text labels                                                                                                                                       | "+" and overflow on hover of the tab bar                                                                    |

- Reveal: hover-in fades 100ms, hover-out 150ms after leave. Slots are reserved, so nothing shifts.
- Never hidden: send, the model, the thread title, needs-you status, errors.
- Tool-call visibility defaults to `hideSuccessful` with the one-line fold, not `zen` (that mode hides live work; audit §3).
- Empty thread: a ready composer and at most one `largeTitle` line naming the project ("What should change in t3code?"). No greeting, no suggestion chips.

---

## 7. Motion

Apple springs, no bounce anywhere. One curve serves every spring: a critically damped spring sampled over 1.5x its perceptual duration (computed, `scripts-doctrine/springs.py`), so only the duration changes.

```css
--ease-spring: linear(
  0,
  0.082,
  0.243,
  0.413,
  0.562,
  0.682,
  0.774,
  0.841,
  0.89,
  0.925,
  0.949,
  0.965,
  0.977,
  0.984,
  0.99,
  0.993,
  0.995,
  0.997,
  0.998,
  0.999,
  1
);
--dur-quick: 300ms; /* perceptual 0.20s, 90% at 124ms */
--dur-standard: 375ms; /* perceptual 0.25s, 90% at 155ms */
--dur-emerge: 600ms; /* perceptual 0.40s, 90% at 248ms, 99% at 423ms */
--ease-fade: cubic-bezier(0.4, 0, 0.6, 1); /* apple.com opacity easing */
--ease-out: cubic-bezier(0.25, 0.1, 0.3, 1); /* apple.com transform easing */
```

| Interaction                                                                       | Duration                                   | Curve           | What moves                                        |
| --------------------------------------------------------------------------------- | ------------------------------------------ | --------------- | ------------------------------------------------- |
| Selection, thread switch, tab switch, typing, scrolling, palette open, hover fill | 0ms                                        | none            | nothing                                           |
| Hover-revealed controls                                                           | 100ms in, 150ms out                        | `--ease-fade`   | opacity                                           |
| Menu, popover open                                                                | `--dur-quick`                              | `--ease-spring` | opacity, scale 0.98 to 1 from the source anchor   |
| Menu, popover, palette close                                                      | 100ms                                      | `--ease-fade`   | opacity                                           |
| Disclosure, sidebar and right-panel toggle                                        | `--dur-standard`                           | `--ease-spring` | height (`interpolate-size`) or width              |
| Pending bar appear and leave                                                      | 150ms                                      | `--ease-fade`   | opacity only. The count changes without animation |
| A mod changes a property                                                          | 150ms                                      | `--ease-fade`   | crossfade                                         |
| A mod adds an item                                                                | `--dur-emerge`                             | see below       | the emerge                                        |
| A mod item is removed                                                             | 120ms fade, then `--dur-standard` collapse |                 |                                                   |
| Applying a saved View                                                             | 250ms                                      | `--ease-fade`   | one crossfade of the affected regions. No emerge  |
| Exits                                                                             | 0.8x the entrance                          |                 |                                                   |

Ma in time: two unrelated regions never animate at once. The pending bar updates only after an emerge completes.

### 7.1 The emerge

The one signature moment. Glass is allowed in the content layer here only because the HIG permits it transiently. The item arrives as glass and settles into an ordinary surface.

| Time         | Slot (neighbors)                                                    | Glass layer (`::before` of the item)                                                                            | Item content                                                                                               |
| ------------ | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| 0            | Starts opening, height 0 to auto on `--ease-spring`, `--dur-emerge` | Blur 0, saturate 100%, rim 0, scale 0.98                                                                        | Opacity 0                                                                                                  |
| 0 to 250ms   | About 90% open                                                      | Lensing ramps in: blur to 12px, saturate to 160%, rim and `--shadow-glass` to full, scale to 1                  | From 60ms: opacity to 1 on `--ease-spring`, `--dur-quick`. Optional 2px blur to 0 on items under 400x400px |
| 250 to 600ms | Settles                                                             | Condenses: crossfades into the item's resting surface while blur, rim and shadow go to 0 (`--ease-fade`, 350ms) | Crisp                                                                                                      |
| 600ms        | Done. `backdrop-filter` and `will-change` removed                   | Gone                                                                                                            | The unsaved dot fades in (150ms)                                                                           |

- No light sweep, no sheen, no overshoot, no delay before start.
- Several items: 40ms stagger in reading order, at most 6 staggered. The rest start with the sixth.
- Interruptible: pointer down, key press or scroll jumps every running emerge to its end state.
- Plays once per mod item id. Never on reload, re-render, scroll into view or View switch. Items inserted off-screen appear without animation and carry the dot.
- On a glass host (composer, toolbar group) there is no glass layer: `--fill-2` fades out instead (no glass on glass).
- Reduce Motion: 150ms opacity crossfade, no scale, no blur, layout jumps. Reduce Transparency: same timing, but the glass layer is an opaque `--fill-3` that fades out.

---

## 8. Agent mods, distinguished calmly

| State                            | What the user sees                                                                                                                                                                                                             |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Unsaved**                      | One 6px `--accent` disc just outside the item's top-leading corner (inside if the item touches a pane edge). It echoes the unsaved-document dot in a Mac window's close button. Nothing else: no outline, no stripe, no badge. |
| **Hovered or focused, unsaved**  | A 1px `--accent` ring at 40% alpha, concentric outside the item (`radius + 2`), plus the mod chip at the top-trailing corner, offset 8px out.                                                                                  |
| **Mod chip**                     | Capsule, 24px tall, small glass (fill-only on a glass host). Two borderless glyph buttons, 24x24 targets, 12px glyphs in `--label-2`: x "Remove Change" and check mark "Keep Change".                                          |
| **Kept**                         | The check mark turns `--accent` for 600ms, the dot fades (150ms), and the item becomes native. No marker remains.                                                                                                              |
| **Saved into a View**            | Same as kept.                                                                                                                                                                                                                  |
| **Changed property (not added)** | Crossfade 150ms, plus the dot. No emerge.                                                                                                                                                                                      |

- Context menu on any mod item: Keep Change, Remove Change, Show in Conversation (jumps to the turn that made it).
- The turn that made a change carries a quiet receipt row in `small`, `--label-2`: "Added Deploy button to the toolbar" with an Undo text button.
- Keyboard: focus reveals the chip; Delete removes the focused unsaved item; Command-Z undoes the last mod.
- **Pending bar**: "3 changes" (`body`, `--label-2`, tabular) then Discard (plain) then Save as View... (the region's one prominent action; the ellipsis because it asks for a name). Spacing separates them, never interpuncts. Allowed placements: under the toolbar, floating top-center under the toolbar, or attached to the composer's top edge. Never free-floating at the window bottom, never a toast. Discard has no dialog: the bar shows "Discarded 3 changes" with Undo for 8 seconds, then fades.
- **Views library**: content layer, `title1` left-aligned with 48 above. Each View shows its name (`body` 600), "6 changes, saved Dec 9" (`caption`, `--label-2`), and optionally a real screenshot of the View. The active View has a check glyph. No icon tiles, no stats, no cards with shadows. Empty state is one sentence: "No saved Views yet. Keep changes from any chat to save one."

---

## 9. Surfaces at a glance (baseline)

| Surface                  | Treatment                                                                                                                                                                                                                                                                                                                          |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sidebar                  | Edge-to-edge, functional layer, no right border (tone or vibrancy separates). Selection `--r-md`, inset 10, full row height; `--accent` fill with white text when the sidebar has focus, `--bg-selected-unemph` otherwise; selected title 600. Group headers `caption` 600 `--label-2`, sentence case. No grain, no stage artwork. |
| Chat header              | 52pt, hard scroll edge, no border-bottom. `project` in `--label-2`, slash in `--label-3`, thread in `--label-1` 600. PR chip is glyph plus `#123`, no fill. Commit & Push is the toolbar's one prominent action, shown only when there is something to commit.                                                                     |
| Transcript               | Opaque canvas. Assistant prose unbubbled. User bubble `--fill-3`, `--r-lg`, no border, right-aligned, max 80%. Code blocks `--fill-3`, `--r-md`, language label and copy on hover, no fake window chrome. Turn gap 24.                                                                                                             |
| Composer                 | One surface, `--r-lg`, padding 12, controls `--r-sm`. Focus is one fill step and the system focus ring on the field, never a glow. Send is the only filled control: `--accent-fill` with text present, `--fill-1` when empty.                                                                                                      |
| Right panel              | An inspector: edge-to-edge beside the content, hairline seam, contents opaque. Tabs are text; the active tab is `--label-1` on `--fill-1`; inactive `--label-2`. No ring, no primary tint, no underline.                                                                                                                           |
| Menus, popovers, palette | Thick glass, `--shadow-float`, open from their source. Palette is the one Spotlight-like surface: `--r-xl`, rows `--r-md`, shortcuts shown beside actions in `caption` `--label-2`.                                                                                                                                                |
| Settings                 | Inset-grouped rows on `--bg-under`: groups `--r-lg` on `--bg-canvas`, inset hairlines between rows, no shadows. Row labels `body`, descriptions `caption` `--label-2`.                                                                                                                                                             |
| Branding                 | No wordmark inside the window. "Dynamic" appears in the menu bar, About and the Dock only. The window title is never the app name.                                                                                                                                                                                                 |

---

## 10. Slop gate (non-negotiable)

Score every mockup in light and dark. Any **[HARD]** failure rejects it outright. Otherwise count the failures: 0 ships; 1 to 2 revise; 3 or more goes back to concept.

**Color and surface**

1. **[HARD]** No Dynamic-chosen color in the 235 to 300 degree HSL band (indigo, violet, purple). This rules out Apple Indigo (244) for Plan Ready and GitHub's purple for merged PRs.
2. **[HARD]** No decorative gradient on any background, button, border or text. Scroll-edge masks are the only gradients.
3. **[HARD]** No glow: no colored, zero-offset or wide-blur colored shadow, no text glow, no haloed focus.
4. No translucency outside the R7 allowlist; no text over blurred text.
5. R1 hue budget holds.
6. No neon or electric accent (lime, cyan, magenta, ultraviolet) on dark.
7. No cream, beige, terracotta, clay, beige-and-brass, or tinted near-black (`#0B0B0B` to `#111`) used as a look. Neutral chroma is 0.006 OKLCH or less, and a light canvas is L 0.98 or higher.
8. Dark mode is the same hierarchy, dimmed. It needs no light effects to look finished.
9. R3 contrast floor holds.

**Type** 10. **[HARD]** No display or trend face anywhere (Instrument Serif, Fraunces, Playfair, Syne, Space Grotesk, Clash Display, Geist, Inter on macOS). No serif in the UI at all. 11. **[HARD]** No single accented word in a heading (italic, color, weight or gradient) and no gradient text. 12. No tracked ALL-CAPS eyebrows, kickers or section labels. 13. Mono only on code, paths, hashes, diffs and terminal. 14. R4 sizes and weights hold. 15. No template strings: no `A · B · C` chains past 2 facts, no `WORD — fragment` labels, no arrows on non-navigating controls, no `01 / 02 / 03` on non-sequences.

**Layout** 16. **[HARD]** No bordered or shadowed container inside another bordered or shadowed container. 17. **[HARD]** No grid of equal icon-heading-sentence tiles, no bento. 18. **[HARD]** No stat tiles or hero metrics unless the number is real and the user acts on it. 19. Messages, tool calls and list items are rows, not cards. 20. At most one badge per row; no "New", "Beta", "Live", "Pro" or "AI" pills. 21. Left-aligned on a grid; centering only for one-line empty states. 22. R6 radii hold; no hairline-plus-wide-shadow card; no side-stripe accent. 23. Every region has exactly one prominent action.

**Decoration** 24. **[HARD]** No emoji in chrome. 25. **[HARD]** No sparkle, wand or starburst for AI, and no "AI" label. 26. **[HARD]** No background ornament: grid, dots, grain, noise, orbs, blobs, aurora, mesh, beams, particles. (Set `--surface-grain: none`; retire sidebar stage art.) 27. No animated, shimmering, rainbow or conic borders. 28. No icon tiles, no fake window chrome on code blocks, no mascots. 29. One icon family at one matched stroke (§4). 30. **[HARD] Zen clichés:** no ensō, brush or calligraphic type, kanji as decoration, washi or rice-paper grain, sand ripples, stones, bamboo, cherry blossom, red hanko seal, koi, ink-wash gradients, or any feature named "Zen mode". 31. **[HARD] Apple clichés:** no glass in the content layer at rest, no glass on glass, no Clear glass, no refraction over text, no icon on every menu item, no custom traffic lights or window frame, no Tahoe-style floating inset sidebar, no glass click bounce.

**Copy** 32. R14 holds: verb + object, HIG capitalization, no selling words (magic, supercharge, unlock, seamless, effortless, next-gen), no em dashes, no exclamation marks. 33. Empty states offer the next real action. No greeting with suggestion chips. 34. Real content only: real repo and thread names, a long title that truncates, real diffs. No Acme, Jane Doe, lorem or round fake numbers. 35. Errors name what failed and the fix. Never "Something went wrong".

**Motion** 36. **[HARD]** Nothing pulses, pings, shimmers, breathes or loops at rest. The Working arc is the single exception and only while an agent runs. 37. R10 holds: no overshoot, no scale from 0, no animation on high-frequency actions, durations within budget. 38. Routine renders (streaming text, rows loading, panels) appear without choreography. No per-token fade, no blinking caret, no skeleton shimmer (static tonal placeholders only). 39. No hover zoom, tilt or glow. Hover is a fill change.

**Use, not screenshot** 40. R15 evidence packet complete. 41. No landing-page grammar inside the app: no hero, no centered big headline, no feature grid, no decorative charts. 42. Accessibility floor: system focus ring, targets at least 24px, Reduce Motion, Reduce Transparency, Increase Contrast and window-inactive states all designed.

**The three rejected directions are banned outright:** luminous dark with amber and teal glow; editorial serif on paper; kinetic volt-lime and ultraviolet. A mockup that drifts toward any of them fails, however well executed.

Automated pre-check before human review: grep the mockup CSS for `infinite` (only `.working-arc` allowed), `letter-spacing`, `text-transform`, `gradient(` (only scroll-edge masks), `backdrop-filter` (allowlist only), `font-family` (only the two tokens), font sizes and weights not in §3.5, and raw hex colors not in the token set.

---

## 11. Three interpretations

All three obey sections 1 to 10. They differ only in the levers listed. Each designer explores one, end to end, with the full R15 evidence packet.

### Interpretation 1: Native

_As if Apple shipped Dynamic in macOS 27. The reaction should be "of course"._

- **Color:** system accent verbatim; Apple's measured neutrals (canvas `#FFFFFF` / `#1E1E1E`), chroma 0.
- **Materials:** native behind-window vibrancy for an edge-to-edge sidebar; unified 52pt toolbar with a hard scroll edge; toolbar symbols grouped on one small-glass capsule; composer is small glass, `--r-lg`; menus thick glass.
- **Sidebar:** 32pt rows, titles `--label-1`, accent selection when focused (Finder behavior), leading status slot.
- **Type:** `read` = 13/20. Continuous corners on radii of 12 and up.
- **Pending bar:** a full-width 36pt banner pinned under the toolbar in the chat column (like Mail's and Xcode's info bars): `--fill-3`, count leading, Discard and Save as View... trailing.
- **Views library:** a "Views" section in the sidebar (like Notes folders); selecting one shows a detail pane with a real screenshot and an inset-grouped list of its changes, Apply as the prominent action.
- **Right panel:** inspector with a segmented control for tabs.
- **Emerge:** the reference recipe in §7.1, exactly.
- **Must not become:** a Tahoe pastiche (floating inset sidebar, 26pt corners, icons on every menu item, tinted toolbar).

### Interpretation 2: Stone and paper

_The quietest room. Matte, opaque, more space, chrome a tone below the content._

- **Color:** neutrals warmed to OKLCH chroma 0.004 to 0.005 at hue 78 (computed: light canvas `#FCFAF7`, sidebar `#F4F2EF`, tonal `#F3F1EE`; dark canvas `#181715`, sidebar `#131110`, tonal `#232120`). Labels as opaque OKLCH values: light `#23211E` / `#5D5A57` (6.6:1); dark `#E9E7E5` / `#A9A7A4` (7.5:1).
- **Accent:** a fixed ink blue instead of the system accent, used for focus too so only one hue exists: text `#2A669F` light (5.8:1) / `#79B0E8` dark (7.8:1); fill `#2A669F` light / `#316CA5` dark (white 5.5:1 or better). This trade-off against the HIG accent rule is deliberate and must be defended in review.
- **Materials:** no translucency at rest. Sidebar is a tonal step darker than the canvas, with no line. Composer is an opaque `--fill-3` surface. Menus and palette use the Reduce Transparency fills plus `--shadow-float`. Glass exists only inside the emerge.
- **Sidebar:** 28pt rows, titles in `--label-2` (dimmed chrome), selection `--fill-1` (never an accent fill).
- **Type and space:** `read` = 14/22, turn gap 32, window margins 24, circular corners only (no squircle).
- **Pending bar:** one quiet text line attached to the composer's top edge, no fill: count in `--label-2`, Discard plain, Save as View... in accent text.
- **Views library:** a plain left-aligned text list with optional 64x40 thumbnails, 12 between rows.
- **Emerge:** "condensation" with less lensing: blur peaks at 8px and saturate at 130%, then settles to matte.
- **Must not become:** the rejected editorial-serif paper. No serif, no cream (chroma cap 0.006), no grain, no broadsheet rules, no ALL-CAPS.

### Interpretation 3: Quiet glass

_Liquid Glass forward, but serene. Content is one still, opaque sheet, and every control floats above it on a single plane._

- **Color:** system accent; Apple neutrals with a slightly deeper dark canvas (`#FFFFFF` / `#1C1C1E`, label-2 6.0:1).
- **Materials:** no toolbar bar. The header becomes floating glass capsules (leading: sidebar toggle and title; trailing: PR chip, Commit & Push, panel toggle) over a soft scroll edge, so the transcript runs under the chrome. Edge-to-edge glass sidebar. Exactly the R7 maximum at rest: sidebar, header capsules, right-panel tab bar, composer.
- **Composer:** a floating glass capsule when single-line that morphs to `--r-xl` when multi-line (`--dur-standard`).
- **Pending bar:** a floating small-glass capsule, top-center under the header capsules.
- **Right panel:** its tab bar is a floating glass segmented capsule; panel contents stay opaque.
- **Views library:** a gallery of real screenshots (Photos-like), name and date under each. No icons, no stats.
- **Emerge:** the most glass-forward version: lensing peaks at blur 16px and saturate 180% with the specular top rim, still at most 0.4s perceptual and condensing to solid.
- **Press:** subdued interior illumination (+0.06 white fill) on press. Continuous corners on radii of 12 and up.
- **Must not become:** NN/g's "look at me" glass. No refraction over text, no Clear variant, no glass in content, no glass on glass, no light sweeps, no glass on non-interactive titles.

---

## 12. Open items (not verified; do not present as fact)

1. Native `vibrancy: 'sidebar'` rendering on macOS 27 in Electron 44 is unmeasured. If it reads as legacy material, use `--glass-sidebar-*` or the opaque fallback.
2. Electron `systemPreferences.getColor()` names for link and selected-content background need a one-line check in the main process; the fallbacks above are Apple's measured values.
3. SF Mono loading from `/System/Library/Fonts` and SF Symbols use: license review before shipping.
4. The macOS 27 window radius (16 to 20pt) needs a pixel measurement with Screen Recording permission.
5. Prose measure in characters (46em) should be confirmed by rendering real transcript text at 13 and 14px.
6. Stone and paper's fixed accent contradicts the HIG's "respect the user's accent". The owner makes that call after seeing it.

---

## Owner amendment (2026-12-11, overrides anything above)

**Keep is a check mark, never a star.** The on-item mod control is **✓ Keep** / **✕ Remove** (SF-Symbols-style `checkmark` glyph, same stroke weight as `xmark`). No star glyph anywhere for keeping mods or views. Every mockup, frame and critique must use the check mark.
