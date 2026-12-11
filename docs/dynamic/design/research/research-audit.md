# Dynamic (T3 Code fork): zen / Apple-like UI audit

Scope: read-only audit of /Users/connor/repos/t3code/apps/web/src (plus packages/shared and packages/contracts where theme and settings live). Goal: what must change to become zen and Apple-like WITHOUT removing any functionality.
Paths below are relative to apps/web/src unless noted. Counts come from grep over the tree (scratch script count.sh).

Tag legend:

- [TOKEN] achievable by editing CSS variables / index.css tokens, or by a built-in theme's `css` field.
- [CONFIG] achievable by changing a settings default (no code beyond a default value).
- [COMPONENT] needs TSX / logic edits.

---

## 0. Headline

1. Most of the zen shift (by surface area, my judgment, not measured) is token + theme CSS + settings defaults. The theme pipeline (58 color roles + a sandboxed `css` field per theme) is the right lever; nothing needs to be rebuilt.
2. The remainder is a short list of component edits: status presentation (two disconnected color systems), `ui/button.tsx` glossy variants, `ui/badge.tsx` tinted pills, the Thread Details card, composer footer density, right-panel tab chips, branding hardcodes, and the project-icon / context-chip rainbows.
3. Several zen levers already exist as features: `toolCallVisibility: "zen"`, `boringSidebarEnabled`, `sidebarRowLayout`, `threadDetailsItems`, `environmentIdentificationMode`, permission chip auto-hide. Use them as defaults or as the base for the zen mode.
4. The font stack already resolves to SF Pro / SF Mono on macOS. Typography work is tracking, scale, and weight, not font swapping.

---

## 1. Theme pipeline (how any redesign is delivered)

- Color roles: `THEME_COLOR_ROLES` (about 58) at packages/shared/src/themePalettes.ts:30-92. `ThemeDefinition` (104-116) has optional `css` ("Custom styles for web and desktop"), `syntax`, `variants`, `sidebarArtwork`.
- Application: apps/web/src/themePalette.ts sets roles as `--app-theme-*` CSS variables on `<html>` (`applyThemePalette` ~1781, `APP_THEME_VARIABLES` map) and sets `data-theme-id`.
- Mapping: index.css:1435-1499 maps `--app-theme-*` to semantic tokens under `html[data-theme-id]:not([data-theme-id=""])`. With no theme, plain `:root` tokens at index.css:1218-1339 apply.
- Theme `css` is sandboxed by apps/web/src/themeCss.ts (adopted CSSStyleSheet; `url()`, `@import`, remote `@font-face` stripped). Max length 100,000 (`THEME_CSS_MAX_LENGTH`, packages/contracts/src/server.ts:1018). Implication: a custom font or an image cannot be loaded from theme CSS; it must be bundled with the app.
- Built-ins: `BUILT_IN_THEMES` = [T3_CHAT, GROVE, OCEAN, EMBER, IRIS] (themePalettes.ts:921-927), each `sidebarArtwork: true`. Dynamic should ship one new built-in (and likely remove or hide the other five from defaults, not delete code).
- Specificity trap: themed overrides sit behind `html[data-theme-id]:not([data-theme-id=""])`, so zen overrides in index.css `:root` lose to a theme. Ship zen as a built-in theme (palette roles + `css`) or raise specificity deliberately. Also respect `@variant dark` and the custom `light:` variant when overriding.
- Contrast layer: `--contrast-*` tokens (index.css:1701-1848) derive from base tokens with `--appearance-contrast-*` boosts and components consume them. Changing base tokens carries through; do not hand-edit contrast tokens.

---

## 2. Noise inventory by category

### 2.1 Borders and hairlines

Counts: plain `border` 318, `border-b` 138, `border-t` 144, `ring-1` 60. Buttons by variant: outline 422, ghost 302, ghost-muted 164, destructive 26.

| Source                                                                                                               | Where                                                       | Zen treatment                                                                                                             | Tag                                                                                                                               |
| -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Outline button (422 uses) with `border-input bg-popover shadow-xs/5` plus before: 1px shadows                        | ui/button.tsx:8-70                                          | Make `outline` a borderless tinted fill (`bg-foreground/5`), no shadow; keep the variant name so call sites do not change | COMPONENT (one file, variant maps)                                                                                                |
| Default button glossy: `inset-shadow [0_1px white/16%] border-primary bg-primary shadow-xs shadow-primary/24`        | ui/button.tsx (default variant)                             | Flat filled pill, no inset highlight, no colored shadow                                                                   | COMPONENT (one file)                                                                                                              |
| Input `rounded-lg border border-input shadow-xs/5` plus before: pseudo                                               | ui/input.tsx                                                | Fill-only field (`bg-foreground/5`), 1px ring only on focus                                                               | COMPONENT (one file)                                                                                                              |
| Switch / checkbox `shadow-xs/5` + `border-input`                                                                     | ui/switch.tsx, ui/checkbox.tsx                              | Remove shadow; keep border at low alpha                                                                                   | COMPONENT (small)                                                                                                                 |
| Sidebar container `border-r` on `variant="sidebar"`                                                                  | ui/sidebar.tsx:417                                          | Remove; separate sidebar from canvas by tone, not line                                                                    | TOKEN (`--sidebar-border` transparent) or one-class edit                                                                          |
| Sidebar rail hover line                                                                                              | ui/sidebar.tsx ~716                                         | Keep (affordance for resize), make it appear on hover only                                                                | TOKEN                                                                                                                             |
| Sidebar empty-state buttons `border border-sidebar-border`                                                           | Sidebar.tsx:3593, 3613                                      | Borderless text buttons                                                                                                   | COMPONENT (2 lines)                                                                                                               |
| Active/selected sidebar row `light:ring-1 ring-inset ring-sidebar-border/70`                                         | sidebar/SidebarThreadRow.tsx:1179-1200                      | Fill only, no ring                                                                                                        | COMPONENT (1 class) or TOKEN (`--sidebar-border` alpha 0)                                                                         |
| Sidebar outline-variant menu button `bg-sidebar-control-surface ring-1 ring-sidebar-border`                          | ui/sidebar.tsx:886-912                                      | Fill only                                                                                                                 | COMPONENT (1 line)                                                                                                                |
| Right panel shell `border-l border-border`                                                                           | preview/PreviewPanelShell.tsx:191-196                       | Remove line; rely on tonal separation                                                                                     | COMPONENT (1 class) or TOKEN (`--border` alpha)                                                                                   |
| Panel subheaders `[data-surface-subheader]` `border-b border-border/60`                                              | files/fileSurfaceChrome.tsx:19-20, DiffPanelShell.tsx:10-19 | Hairline only on scroll, or none. index.css:1044-1049 already hides them in inline mode                                   | TOKEN via `[data-surface-subheader]{border-color:transparent}` in theme css                                                       |
| Work-group header `border-b border-border/60`                                                                        | chat/TimelineWorkGroupRows.tsx:369                          | Remove; spacing separates                                                                                                 | COMPONENT (1 class) or theme css                                                                                                  |
| Tab chip selected `bg-primary/15 ring-1 ring-inset ring-primary/50`                                                  | chat/RightPanelTabs.tsx:1273-1285                           | Selected = subtle fill + stronger label; no ring, no primary tint                                                         | COMPONENT (1 class string)                                                                                                        |
| Settings group `rounded-xl border border-border/60 bg-card/40 shadow-xs/5`, row dividers `border-t border-border/50` | settings/SettingsGroup.tsx:19-26                            | Inset-grouped list (iOS Settings style): fill only, inset hairlines between rows at 0.5 alpha                             | TOKEN via `[data-slot="settings-group"]` / `[data-slot="settings-row"]` in theme css (index.css:1415 already shows the precedent) |
| Composer `--chat-composer-outline` 1px after: border plus dark inset highlight                                       | chat/ComposerSurface.tsx:1-79                               | Keep one soft surface: tonal fill and a very low shadow; outline alpha near 0 at rest, visible on focus                   | TOKEN (`--chat-composer-outline`, `--shadow-composer*` at index.css:213-236)                                                      |
| Command palette footer `border-t border-foreground/[0.07] bg-foreground/[0.025]`                                     | ui/command.tsx ~282                                         | Keep; this is already restrained                                                                                          | none                                                                                                                              |
| Code block (pre) border + radius 0.5rem + muted bg                                                                   | index.css:2347                                              | Fill only, radius 12px                                                                                                    | TOKEN / theme css                                                                                                                 |
| Table styles                                                                                                         | index.css:2460-2500                                         | Remove vertical rules, keep one hairline under header                                                                     | TOKEN / theme css                                                                                                                 |
| t3-chat pink sidebar border special case                                                                             | index.css:1694                                              | Not relevant once a new theme replaces T3_CHAT                                                                            | TOKEN                                                                                                                             |

### 2.2 Pills, badges, chips

- `ui/badge.tsx`: 40 usages across outline / warning / secondary / success / info / destructive. Variants are tinted `bg-X/8` with X-foreground text, `rounded-sm`. Zen: make badge variants text-only at small size with a 4px status dot for state (or a single neutral fill), reserve color for warning/error. COMPONENT (one file; call sites unchanged).
- `rounded-full` appears 240 times. Not all are pills (dots, avatars, send button). Pill-like ones to review: assistant status badge `rounded-full border border-border/70 font-mono text-3xs` (chat/TimelineAssistantRows.tsx:328); guest badge `rounded-full border border-destructive/25` (chat/TimelineUserMessageRow.tsx:558); sidebar drag badge `border border-primary/40 bg-primary/10` (sidebar/SidebarThreadRow.tsx:1227-1232); environment pill Badge (sidebar/SidebarChrome.tsx:92); "From X" info Badge (chat/ChatHeader.tsx:413); update pill in sidebar footer (SidebarChrome.tsx). COMPONENT (each is one class edit).
- Composer pills: `messageActionPillClassName` `rounded-full bg-message-action shadow-xs shadow-message-action/24` (chat/ComposerPrimaryActions.tsx:108-109); send button round with `shadow-xs`, `inset-shadow-control-highlight`, `hover:scale-105` (ComposerPrimaryActions.tsx:518-540). Zen: flat circle, no shadow, no scale on hover (opacity change instead). COMPONENT (2 classes).
- Context chips: `ContextChip.tsx` uses cva with 22 kinds, each mapped to its own `--context-chip-*` accent (ContextChip.tsx:8-45). The accents are defined in lib/contextChipAccents.ts:1-26 (about 22 oklch hues: image, video, file, mention, terminal, element, review-comment, pull-request, pr-open/draft/merged/closed, skill, model, thread, environment, citation, doc-pdf/word/spreadsheet/slides/epub) and contrast-solved per theme in themePalette.ts:781-830 (`contextChipVariables`). Zen: collapse to neutral ink for all kinds, keep tone only for pr-merged/closed and invalid. TOKEN-ish: either override `--context-chip-*` variables in theme css (all 22 are variables) or change the generator in contextChipAccents.ts (one file, no JSX). The neutral kind already exists, so the structural DOM is unaffected.
- Project icons: `projectIconColors.ts` has 34 raw-palette entries with 16+ hues; dimmed projects use `DIMMED_PROJECT_ICON_CLASS_NAME` (opacity-40 grayscale, SidebarThreadRow.tsx:252). Zen: monochrome project glyphs (foreground at 60 percent), one accent only for the selected project. COMPONENT (one data file).
- Kbd hints: sidebar jump hints (SidebarThreadRow.tsx:207-218), tooltips (ui/kbd.tsx). Keep but make text-only (no box) outside the palette footer. COMPONENT (ui/kbd.tsx variant).

### 2.3 Color

- The semantic tokens are used heavily: destructive 344, primary 181, warning 176, success 76, info 54 occurrences. Because components use semantic tokens, flattening these tokens is the cheapest win: set `--info`, `--success`, `--warning` (and their `-foreground`) toward the neutral ramp, keep `--destructive` as the only saturated hue, and keep one accent (`--primary`). TOKEN.
- Raw Tailwind palette hues bypass tokens: 147 occurrences in 11 files (emerald 28, amber 20, violet 17, sky 15, red 14, indigo 9). Top files: projectIconColors.ts (34), Sidebar.logic.ts (14), ChatMarkdown.tsx (10), pullRequestPresentation.tsx (8). These need component edits (replace with semantic classes). COMPONENT.
- `:root` palette at index.css:1218-1339: light background zinc-25, card white, primary `oklch(0.488 0.217 264)` (saturated blue), border zinc-200, sidebar zinc-50; dark background #000, card ~neutral-950, border white/8%, primary `oklch(0.571 0.21 264)`. Zen: pure #000 is harsh and has no depth separation; use an off-black ramp (about 6/9/13 percent L) and a desaturated accent. TOKEN.
- Hardcoded indigo for "Awaiting Input" at sidebar/SidebarThreadRow.tsx:964 (`text-indigo-600 dark:text-indigo-300`) and in V1 pill logic (Sidebar.logic.ts:1272-1388). COMPONENT.
- Tool error / warning row coloring: TimelineWorkEntryRow.tsx:659-677 and TimelineToolActivityIcon.tsx:30 (`text-tool-error-icon/40`). Keep color for errors only; TOKEN for the icon color, COMPONENT for any hardcoded row tint.
- Markdown semantic colors in chat/ChatMarkdown.tsx (10 raw palette hits). COMPONENT.

### 2.4 Status system (two disconnected systems)

- V1 `resolveThreadStatusPill` (Sidebar.logic.ts:1272-1388, interface 878-883) hardcodes: Pending Approval amber, Awaiting Input indigo, Working sky with pulse, Failed red, Plan Ready violet, Completed emerald, Waiting/Connecting/Offline muted. Rendered by ThreadStatusIndicators.tsx:1143-1192 (`ThreadStatusLabel`: 9px dot compact, or 6px dot plus 10px text) and 1194-1299 (`ThreadRowLeadingStatus`); consumed by command palette and search (CommandPaletteThreadItems.tsx:45, 144).
- Live sidebar `runStatus` (sidebar/SidebarThreadRow.tsx:936-996) uses mostly semantic classes (working `text-info-foreground`, approval/limited `text-warning-foreground`, failed `text-error-foreground`, done `text-success-foreground`) but a hardcoded indigo for input (line 964). `topStatus` at 997-1009; `TOP_STATUS_ICONS` (660-670) is a distinct lucide icon per status.
- Folder status dot `FOLDER_DOT_CLASS_NAME` warning/error/success/info (sidebar/SidebarProjectFolderHeader.tsx:19-24).
- Zen treatment: keep all six statuses (functionality), but encode them with shape and motion more than hue. Working = a slow breathing neutral dot or thin progress, Pending Approval and Failed = the only two chromatic states (one warm, one red), Awaiting Input / Plan Ready = a hollow ring in foreground, Completed = no mark at rest (appears on hover or as a faint check), Waiting/Offline = muted dot. Keep `role=status` and aria-labels. Needs component edits in two places plus TOKEN aliasing: COMPONENT (SidebarThreadRow.tsx, Sidebar.logic.ts, ThreadStatusIndicators.tsx, SidebarProjectFolderHeader.tsx).
- Motion: `animate-status-pulse` 7 uses, `animate-skeleton` 8, plus `live-tool-shine` shimmer and `live-activity-focus` utilities (index.css:644-753). Zen: one slow ease (about 2.4s) pulse; shimmer reserved for the active tool row only. TOKEN (keyframes live in index.css).

### 2.5 Icon density

- lucide-react is imported in 376 files. Default stroke is already thinned to 1.75 (index.css:1866).
- Sidebar rows: per-status icons (TOP_STATUS_ICONS), project icon, environment icon, branch icon, terminal / subagent / PR / issue / agent tokens (token-driven layout). Zen: show at most status + title + time at rest; reveal the rest on hover/selection or in the multiline variant. Mostly CONFIG: `sidebarRowLayout` and `boringSidebarMultilineRows` already control layout (packages/contracts/src/settings.ts:595, 567); the per-token set could need a default order change (COMPONENT if the defaults are in code).
- Work log rows: 24px icon cell per tool call (chat/WorkLog.tsx; TimelineWorkEntryRow.tsx), icons can be website favicons or "themed-logo" brand images (TimelineToolActivityIcon.tsx ~100). Zen: single-tone glyphs (no favicon / brand logos at rest), 14px. COMPONENT (TimelineToolActivityIcon.tsx).
- Right panel tabs: size-3 icons with tone colors for PR / terminal / subagent (chat/RightPanelTabs.tsx:914, 980). Zen: label-first tabs, icon only for the "+" and overflow. Color removal is COMPONENT (tone classes).
- Header: PanelLayoutControls (chat/PanelLayoutControls.tsx: thread-panel toggle, terminal, right panel, maximize) are 4 persistent ghost toggles. Zen: keep two persistent (sidebar, right panel), put the rest in a hover-reveal or menu. COMPONENT (conditionally render with the same `data-*` hooks).
- Sidebar footer utility menu: Settings, PRs, Issues, Usage icon buttons plus update pill and warnings (sidebar/SidebarChrome.tsx). Zen: Settings only at rest; others via the command palette or an overflow. COMPONENT.

### 2.6 Shadows

Counts: shadow-sm 23, shadow-xs/5 21, shadow-xs 14, shadow-lg 13, shadow-md 8, shadow-xl 5, shadow-2xl 5.

- Popups: `dropdown-glass rounded-lg shadow-[0_16px_40px_-18px_rgb(0_0_0/55%)]` (dark `0_18px_44px_-18px/80%`) in ui/menu.tsx:69, popover, select, combobox. Dialog `0 24px 64px -24px rgb(0 0 0/65%)` (index.css:501-526). Toast `shadow-xl shadow-black/25` (ui/toast.tsx). Zen: one soft two-layer shadow token, low alpha (about 12 to 18 percent), plus a 0.5px hairline ring; define `--shadow-popup` and reuse. TOKEN for dialog/dropdown-glass (they live in index.css:404-560), COMPONENT for the inline arbitrary-value shadows in menu.tsx.
- Composer: `--shadow-composer` (index.css:213-214) and seam gradients (221-236). Zen: single diffuse shadow, no seam gradient. TOKEN.
- Row drag state `shadow-lg` (SidebarThreadRow.tsx:1179-1200). Keep (functional feedback), soften. COMPONENT (1 class).
- `shadow-xs/5` on settings groups, inputs, switches, outline buttons: remove (see 2.1).

### 2.7 Glass, grain, backdrop

- Glass is already there: `surface-glass`, `dropdown-glass`, `dialog-glass`, `alert-glass`, `dialog-backdrop` (index.css:404-560) driven by `--glass-blur` (12px light / 16px dark), `--glass-opacity` (80%), `--glass-saturation`. Usage: dropdown-glass 10, surface-glass 3, dialog-glass 2. Zen: increase blur (24 to 40px), raise saturation about 1.6 to 1.8 (Apple vibrancy), opacity 60 to 72 percent, and lighten the dialog backdrop. TOKEN only.
- This is the base for the "liquid glass emerge" transition (mods). The `--glass-*` variables are the right transition target.
- Grain: `--surface-grain` SVG noise (index.css:1203-1207, 1911-1928), applied through `surface-grain` on body, sidebar (ui/sidebar.tsx:417 region) and SidebarInset (ui/sidebar.tsx:780). Grain reads as texture, not zen/Apple. Set `--surface-grain: none` (or opacity 0). TOKEN.
- Sidebar stage artwork: `sidebar-stage-backdrop` (index.css:621-642) with per-theme `--stage-art-*` blocks (856-1020), SidebarStageBackdrop.tsx draws stars/sparkles/blueprint SVG for Dev/Nightly only; send button also gets stage art. Off when `environmentIdentificationMode` is off, and `resolveWebAppStageLabel` default "Beta" shows none. CONFIG (and drop `sidebarArtwork: true` in the new theme).
- Theme background image via `--theme-background-image` (themeBackground.ts). Leave unused.

### 2.8 Radius

- `--radius: 0.5rem` (index.css:1220), `--control-radius: 0.5rem` (index.css:110), derived steps at index.css:308-313 (sm = radius-4px, md = -2px, lg = radius, xl = +4, 2xl = +8, 3xl = +12).
- Distribution: rounded-full 240, rounded-md 195, rounded-lg 192, rounded-sm 95, rounded-xl 43, rounded-2xl 30. Mixed radii (sm/md/lg/xl/2xl in one view) is a source of visual noise.
- Zen/Apple: one control radius (10px), one container radius (16px), concentric nesting, continuous-corner feel. Raising `--radius` to 0.625rem and `--control-radius` to 0.625rem moves everything derived at once. TOKEN. Note `rounded-sm` badge corners will scale along.

### 2.9 Typography

- Stack: `--font-sans` = `-apple-system, BlinkMacSystemFont, "Inter Variable", "Segoe UI", system-ui, sans-serif` (index.css:186-189; appearanceFonts.ts:13-14; index.html:405-408). On macOS this resolves to SF Pro. Inter Variable is bundled via @fontsource-variable/inter (main.tsx:4) as fallback. Mono = SF Mono / SFMono-Regular / Menlo. `--font-composer` separately configurable. `smoothing` toggles `-webkit-font-smoothing`.
- Scale in use: text-xs 1126, text-sm 618, text-2xs (11px) 188, text-3xs (10px) 73, text-4xs 3. Weights: font-medium 490, font-semibold 127, font-normal 69, font-bold 3.
- Noise: 11 and 10px text (261 uses) is below Apple's practical floor (11px caption, 12 for most labels). The dominance of `font-medium` (490) makes everything look the same weight; hierarchy then comes from color/borders. Zen: body 13/14px (SF Pro Text), captions 11-12px, headings semibold but lighter tracking (-0.01 to -0.02em at 15px+). Use regular (400) for body, medium (500) only for titles/selected, semibold rare.
- Settings: `fontSizeInterface` default 16 (settings.ts), prompt font size default 14. Root size changes scale rem-based Tailwind sizes. CONFIG for the root size; the 10/11px classes are tokens in `@theme` (text-2xs / text-3xs) so raising them is TOKEN.
- Markdown (index.css:2043-2075): headings 20/18/16/14px at weight 600 with margin `1.25rem 0 .5rem`; inline code at 2327-2340. Zen: lighter heading ladder (h1 22 / h2 18 / h3 16, 600), line-height 1.6 for body, code as fill-only chip. TOKEN / theme css.
- Tracking: SF Pro has optical sizes: tight tracking at large sizes. Needs a new CSS rule (not available as a token today): add `letter-spacing` rules in theme css for `h1,h2,h3` and the draft hero headline (chat/DraftHeroHeadline.tsx:51-68 already uses `text-3xl tracking-tight font-normal`, which is on-brand).
- A bundled alternative face (e.g. a serif for the hero) would have to be bundled: theme css cannot load fonts. Not recommended; SF Pro is the zen/Apple answer.

### 2.10 Density

- Row heights: sidebar rows `flex flex-col gap-px` (Sidebar.tsx list `ul`); work rows `min-h-6`; composer chips `h-7` / `sm:h-6` (ComposerControl.tsx:10-24); tab chips `h-6 max-w-36` (RightPanelTabs.tsx:1273-1285); button sizes include xs / micro. Header height `--workspace-topbar-height` 52px (good).
- Zen: raise touch targets to 28-32px for rows and controls, and add vertical rhythm (4/8/12/16/24 scale) between timeline rows. Most heights are Tailwind classes in components, so this is COMPONENT for rows and chips; the list gap is one class.
- Chat width: `chatWidth` comfortable / wide / full (index.css:2535-2551). Zen default = comfortable (about 720px column), which already matches Apple Notes/Messages readability. CONFIG.
- Messages: user bubble `rounded-2xl max-w-[80%] bg-message p-3`, right aligned, with grouped corners (chat/TimelineUserMessageRow.tsx:1079-1091). Assistant text is un-bubbled (TimelineAssistantRows.tsx, `px-1 py-0.5`), which is already the right zen pattern. Keep both. Bubble could drop to a tonal fill without color (token `--message`). TOKEN.

---

## 3. Persistent controls that can become progressive disclosure

Already progressive (keep as is, document as the pattern):

- Sidebar row Settle / Snooze / Unsettle on hover (SidebarThreadRow.tsx ~1984-2058, `group-any-hover/sidebar-row:opacity-100`).
- Assistant and user message actions on hover (TimelineAssistantRows.tsx:240-250; TimelineUserMessageRow.tsx ~461).
- Work-row chevron on hover (TimelineWorkEntryRow.tsx), header title chevron on hover (ChatHeader.tsx; `data-thread-title-chevron`).
- Diff copy button on hover (index.css:1422-1426).
- Permissions chip hidden when the mode equals the default (ComposerControlsBar.tsx:112-128; `accessDisplay` label|icon|hidden in ComposerFooterControls.tsx:46-96).

Candidates to convert:

| Control                                                                | Where                                                                                                                                       | Proposal                                                                                                                                                                                                                                                                                                                                                                 | Tag                                                                    |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| Thread Details card (Commit & push, PR rows, Changes, details)         | chat/ThreadDetailsCard.tsx:120-135; GitActionsControl.tsx:1614-1820; chat/ThreadDetailsControl.tsx:34-110; chat/threadDetailsPanelStyles.ts | This is the densest persistent surface (split button + Changes row + PR rows in a `dropdown-glass rounded-2xl` card). Zen: collapse to one quiet header chip (branch / diff stat) that expands on click or hover; Commit & push only when there is something to push. Pare via `threadDetailsItems` / `threadDetailsOrder` first (CONFIG), then restyle rows (COMPONENT) | CONFIG + COMPONENT                                                     |
| Header toolbar toggles (thread panel, terminal, right panel, maximize) | chat/PanelLayoutControls.tsx (`data-panel-layout-controls`)                                                                                 | Two at rest, others on hover or in the menu                                                                                                                                                                                                                                                                                                                              | COMPONENT                                                              |
| Composer resting controls row                                          | ChatComposer.tsx:4985 (`text-muted-foreground/70`), ComposerControlsBar.tsx                                                                 | Already has a resting block and overflow menu. Zen: show model name text only at rest; effort / mode / permission appear on focus or hover. Needs component logic for "rest vs active"                                                                                                                                                                                   | COMPONENT                                                              |
| Attach and mic                                                         | ChatComposer.tsx:4420 (`composerAttachButton`)                                                                                              | Keep icon-only, 28px, no chrome; fine                                                                                                                                                                                                                                                                                                                                    | TOKEN                                                                  |
| Sidebar header: search field, scope menu, new-thread button            | sidebar/SidebarThreadHeader.tsx:62-155                                                                                                      | Search field to a single row with no border, scope menu inside the field; new thread as the single accent icon. Already compact                                                                                                                                                                                                                                          | COMPONENT (small)                                                      |
| Sidebar footer icons (Settings, PRs, Issues, Usage)                    | sidebar/SidebarChrome.tsx                                                                                                                   | Settings only; the rest via palette                                                                                                                                                                                                                                                                                                                                      | COMPONENT                                                              |
| Section headers with counts (pinned, working shelf, snoozed, settled)  | Sidebar.tsx (`SidebarSectionHeader`)                                                                                                        | Counts shown on hover; headers in small caps-free sentence case, muted                                                                                                                                                                                                                                                                                                   | COMPONENT (1 component)                                                |
| Right panel tab strip: chips, "+", scroll chevrons                     | chat/RightPanelTabs.tsx:1273-1285, 1831-1848, 1912-1959                                                                                     | Text tabs with an underline-free selected state, "+" on hover                                                                                                                                                                                                                                                                                                            | COMPONENT                                                              |
| Tool-call stream                                                       | chat/WorkLog.tsx                                                                                                                            | `toolCallVisibility` = `zen` exists (settings.ts:380; MessagesTimeline.logic.ts:1730-1775) but it hides live work (only final answers plus pending approvals; folds off). Not the right default. Better default: `hideSuccessful`, and make work groups collapsed to one line "Worked for 12s, 4 steps" that expands                                                     | CONFIG for `hideSuccessful`; COMPONENT for the one-line fold if wanted |
| Environment pill in sidebar header                                     | sidebar/SidebarChrome.tsx:92                                                                                                                | Hide unless non-local                                                                                                                                                                                                                                                                                                                                                    | COMPONENT                                                              |

---

## 4. Per-surface summary (what zen looks like, how to get it)

Sidebar (data-slot=sidebar): ground tone one step darker than the canvas, no right border, no grain, no stage art. Rows: 32px, status dot at left, title, time at right on hover or when idle; selection fill only. Projects as quiet section labels (boring-sidebar folders give projects > threads). Tags: TOKEN (surface, border, grain, artwork), CONFIG (`boringSidebarEnabled`: true, `environmentIdentificationMode`: off, `sidebarRowLayout`), COMPONENT (status presentation, brand mark, footer icons).

Chat header (`header[data-chat-header]`): already borderless (`bg-background`, height 52px). Keep breadcrumb `Project / Thread title`; lighten separators and reduce weight. PR chip and Commit & push live in the Thread Details card, not here. COMPONENT (Badge variants), TOKEN (colors).

Message list: assistant un-bubbled (keep); user bubble tonal; work rows quiet; the sr-only assistant heading is literal "T3 Code" (TimelineAssistantRows.tsx:53). COMPONENT only for the brand string and the work-row icon source.

Composer: one rounded surface (rounded-2xl; raise to 20px), no hard outline at rest, glass context strip beneath, send as a flat circle that appears when there is text (the disabled state already uses `bg-foreground/12`). TOKEN + COMPONENT (small).

Right panel (Browser, Terminal, Files, Diff, Pull request): tab strip with text tabs; subheaders hairline-less; the panel on the same tone as the canvas. TOKEN + COMPONENT.

Settings: inset-grouped list, row labels 14px, descriptions 12px muted; section header `text-base font-semibold` (settings/settingsLayout.tsx:252) can drop to 15px 600. TOKEN via `[data-slot=settings-group|settings-row]`. Settings nav is hosted in the app sidebar (SettingsSidebarNav.tsx), so sidebar tokens apply there too. About 30 settings routes (routes/_chat.settings.*.tsx) inherit from shared primitives, so primitive edits cover them.

Command palette: already Spotlight-like (borderless input, `rounded-lg` items, footer hints; ui/command.tsx, dialog-styles.ts:10). Keep. Raise glass blur; quiet the highlight (`--contrast-command-highlight|selected`, index.css:1741-1750). TOKEN. Thread rows inside use the V1 status pill (see 2.4), so status unification matters here too.

Draft hero (chat/DraftHeroHeadline.tsx:51-68): `text-3xl tracking-tight font-normal` over a centered composer is already keynote-like. Keep.

---

## 5. Change list by delivery mechanism

### 5.1 TOKEN / theme-CSS only (no component edits)

- Radius scale: `--radius`, `--control-radius` (index.css:1220, 110).
- Neutral ramp, off-black dark, desaturated `--primary`, flattened `--info / --success / --warning` tokens (index.css:1218-1339).
- Border alpha: `--border`, `--sidebar-border`, `--input` toward transparent; hide `[data-surface-subheader]` borders.
- Glass: `--glass-blur`, `--glass-opacity`, `--glass-saturation`; dialog backdrop.
- Shadows: `--shadow-composer`, dialog/dropdown shadows inside `dialog-glass`, `dropdown-glass`.
- Grain off: `--surface-grain`.
- Context chip accents: all `--context-chip-*` variables.
- Settings group / row styling via `[data-slot]` selectors.
- Markdown headings, code, tables (index.css:2043-2075, 2327-2347, 2460-2500) via theme css.
- Typography: tracking rules and sizes for `text-2xs` / `text-3xs` in `@theme`.
- Keyframes: status pulse and shimmer timing.
- Hover and active fills for rows and tab chips via `--sidebar-row-*`, `--contrast-*`.

### 5.2 CONFIG (settings defaults in packages/contracts/src/settings.ts)

- `toolCallVisibility`: `hideSuccessful` (not `zen`; see 3).
- `boringSidebarEnabled`: true (line 567), `boringSidebarMultilineRows`, `sidebarRowLayout` (595).
- `environmentIdentificationMode`: off. `sidebarWorkingShelfEnabled` as desired.
- `threadDetailsItems` / `threadDetailsOrder`: fewest items.
- `chatWidth`: comfortable. `panelAnimationDurationMs`: tuned (about 280ms with a spring-like curve).
- `fontSizeInterface`: 14 or 15 if the type scale is re-based. `smoothing`: on.
- `diffColorScheme`: muted.

### 5.3 COMPONENT (ordered by leverage)

1. ui/button.tsx:8-70: variant maps (default, outline, ghost, ghost-muted, destructive; 21 variants/sizes). One file affects about 900 call sites.
2. ui/badge.tsx: variants (40 call sites).
3. Status presentation: Sidebar.logic.ts:878-883, 1272-1388; ThreadStatusIndicators.tsx:1040, 1143-1299, 1364-1370; sidebar/SidebarThreadRow.tsx:660-670, 936-1009, 964; sidebar/SidebarProjectFolderHeader.tsx:19-24. Unify to one status resolver.
4. Thread Details card: chat/ThreadDetailsCard.tsx, ThreadDetailsControl.tsx, threadDetailsPanelStyles.ts, GitActionsControl.tsx:1614-1820.
5. Composer footer density: ComposerControl.tsx:10-24, ComposerControlsBar.tsx, ComposerPrimaryActions.tsx:108-109, 518-540.
6. Right-panel tab chip: chat/RightPanelTabs.tsx:1273-1285, tone classes at 914, 980.
7. Sidebar chrome: sidebar/SidebarChrome.tsx (brand, back/forward, environment pill at 92, footer icons); SidebarThreadHeader.tsx.
8. Row / tool icon sources: TimelineToolActivityIcon.tsx (favicons, themed-logo), projectIconColors.ts.
9. Raw palette replacement: Sidebar.logic.ts, ChatMarkdown.tsx, pullRequestPresentation.tsx.
10. ui/input.tsx, switch.tsx, checkbox.tsx, kbd.tsx, menu.tsx:69, toast.tsx shadow/border classes.
11. Branding strings (see 6).

---

## 6. Branding hardcodes (white-label to "Dynamic")

- `APP_BASE_NAME = "T3 Code"` (branding.ts:22).
- `<title>T3 Code</title>` and the splash (index.html:693-699).
- `T3Wordmark` / `T3AppIcon` components; sidebar brand with the literal "Code" (sidebar/SidebarChrome.tsx:173-204); brand link `aria-label` "T3 Code home".
- Assistant heading sr-only "T3 Code" (chat/TimelineAssistantRows.tsx:53; `MessageAuthorHeading`, TimelineRowParts.tsx:10-12); guest attribution "Sent by T3 Code" (chat/TimelineUserMessageRow.tsx:1031-1038).
- Built-in theme names (themePalettes.ts:246 T3_CHAT, etc.).
  All COMPONENT/string edits; none affect structure.

---

## 7. Stable DOM structure the design must keep

Selectors below were verified in the code; tests, Electron shell behavior, and the theme/CSS sandbox rely on them.

Shell and sidebar

- `[data-slot=sidebar-wrapper]` > `[data-slot=sidebar]` with `data-app-sidebar`, `role=navigation`, `aria-label="Threads"` (AppSidebarLayout.tsx:476-517); `data-slot=sidebar-container | sidebar-inner | sidebar-rail | sidebar-gap`; `main[data-slot=sidebar-inset]`.
- `data-sidebar=header | content | group | footer | menu | menu-item | menu-button | trigger | rail`.
- Thread rows: `li[data-thread-item][data-sidebar-section]` > `div[role=button][data-sidebar-row][data-sidebar-parent]`; `data-testid` = `sidebar-row-card | sidebar-row-slim | sidebar-row-folder | sidebar-row-outline`.
- `data-testid`: `sidebar-project-folder`, `sidebar-pinned-header`, `sidebar-pinned-divider`, `sidebar-working-header | snoozed-header | settled-header`, `sidebar-*-shelf-toggle`, `sidebar-draft-indicator-*`, `sidebar-terminal-status-*`.
- Search: `#sidebar-thread-search-results` (`role=listbox`), input `role=combobox`.

Chat column and header

- `[data-chat-column]`, `header[data-chat-header]`, `[data-panel-layout-controls]`, `[data-workspace-titlebar-controls]`, `[data-thread-panel-toggle]`, `[data-thread-title-chevron]`, `[data-thread-details-card]`, `[data-thread-details-panel=inline|popover]`, `data-workspace-area`, `data-workspace-focus-key`.
- Header height token `--workspace-topbar-height` (52px) is shared with the right-panel tab bar; keep both in sync.

Timeline

- `[data-timeline-root]`, `[data-timeline-row-id]`, `[data-timeline-row-kind]` (work, work-live, work-toggle, thinking, turn-fold, attempt-fold, message, assistant-meta, proposed-plan, html-render, sent-message, viewed-images, mcp-app, working, worktree-setup, event), `[data-message-id]`, `[data-message-role]`, `[data-user-message-bubble]`, `[data-user-message-attribution]`, `[data-work-entry-id]`, `[data-v2-item-type]`, `[data-thread-find-text]`, `[data-assistant-citation-source]`.
- Row wrapper uses `.group/assistant` for hover reveal; `role="separator"` compaction row (MessagesTimeline.tsx:2124-2142).
- Markdown classes: `.chat-markdown`, `.chat-markdown-codeblock`, `.chat-markdown-codeblock-header`, `.chat-markdown-shiki`, `.user-message-markdown`, `.composer-tiptap`.

Composer

- `[data-chat-composer-overlay | stack | form | main-surface | surface | body | footer | actions | controls | resting-controls | primary-actions-compact | dictation-level]`, `[data-slot=composer-shell | composer-host | composer-context-strip]`, `[data-testid=composer-editor]`, `data-composer-shortcut`, `data-composer-control-label`, `data-resting-block`.

Right panel

- `[data-right-panel-tabbar]`, `[data-right-panel-tab-list]`, `[data-active-tab]`, `[data-selected-tab]`, `[data-right-panel-surface-content]`, `[data-surface-subheader]`, `[data-preview-panel-mode]`, `data-surface-launcher-keys`.

Settings and primitives

- `[data-slot=settings-group | settings-row]`, `data-settings-page-scroll`.
- `data-slot=button | badge | menu-popup | popover-popup | select-popup | dialog-popup | tooltip-trigger | scroll-area-viewport | command-item | command-footer`.

Theme / appearance

- `html[data-theme-id]`, `.dark` on html, `:root[data-chat-width]`.

Accessibility and Electron

- Status elements keep `role=status` / `role=img` with aria-labels (status redesign must not drop them).
- `.drag-region` and `[-webkit-app-region:no-drag]`; `data-drag-region-clipped-no-drag`. The frameless titlebar relies on these; do not wrap or reparent header controls.

---

## 8. Risks and open questions

- `boringSidebarEnabled` is a Labs / beta flag (default false, settings.ts:567); making it the default needs a decision and a QA pass. It provides the projects > threads structure the brief wants.
- `toolCallVisibility: "zen"` hides live work (MessagesTimeline.logic.ts:1730-1775). Not suitable as the default under "no functionality removed"; expose it as an option.
- Theme CSS cannot load fonts or images. Any custom face must be bundled. Recommendation: do not add a face; use SF.
- Specificity: themed token mapping at index.css:1435-1499 outranks `:root` edits; ship zen as a built-in theme.
- Two status systems (Sidebar.logic.ts V1 and SidebarThreadRow.tsx live). A partial fix would leave the command palette and sidebar disagreeing.
- Raw palette hues (147 hits / 11 files) bypass tokens; they will leak color into a monochrome zen theme until replaced.
- Context chips and project icons are an intentional "rainbow" in T3; flattening them removes quick visual scanning. Mitigation: keep shape (icon glyph) distinct per kind.
- I did not run the app or screenshot it (read-only static audit); visual claims about current appearance come from the class and token definitions, not from rendering.
