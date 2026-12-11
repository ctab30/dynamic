# Apple design language research: rules a "zen, Apple-inspired, timeless" Dynamic can use

Prepared 2026-12-11 for the Dynamic (T3 Code fork) redesign. Scope: Apple's current Mac design language
(macOS 26 Tahoe, then the macOS 27 "Golden Gate" refinements), turned into concrete rules for an Electron
(Chromium) Mac app.

## How to read this

Every claim is tagged with where it came from:

| Tag     | Meaning                                                                                                                                                                                                                  |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **[A]** | Apple primary source: HIG page, Apple developer doc, WWDC session transcript, or Apple's own production CSS                                                                                                              |
| **[M]** | Measured on this Mac: macOS 27.2.1 (build 26B131), AppKit/SwiftUI via Swift 6.2 scripts, and **Electron 44.10.1 / Chromium 152.0.7977.169** (the exact runtime T3 Code ships). Scripts are in `scratchpad/zen/scripts/`. |
| **[S]** | Secondary source: reputable press or design analysis.                                                                                                                                                                    |
| **[U]** | Uncertain: an approximation, inference, or recommendation of mine that Apple doesn't publish. Tune it by eye, and don't quote it as Apple's.                                                                             |

Machine state during measurement: Dark Mode on, accent Blue (`#007AFF`), Reduce Transparency, Increase
Contrast and Reduce Motion all off.

---

## 0. The ten things that matter most

1. **There are two layers, and glass goes only in the top one.** Content (messages, code, diffs, the
   Views grid) sits in the content layer with no glass. Navigation and controls (toolbar groups, the sidebar,
   the composer, the pending bar) float in one functional layer above it. Apple: "Don't use Liquid Glass in
   the content layer", "always avoid glass on glass", "use Liquid Glass effects sparingly." [A]
2. **macOS 27 pulled back from Tahoe's showier glass.** Sidebars are edge-to-edge again instead of
   floating and inset. Window corners are smaller and the same across apps (about 20pt). Window shadows are
   stronger, toolbars are uniform, sidebar icons have color again, and submenus have far fewer icons.
   Users get a glass opacity slider. [A]/[S] For a "timeless" look, design to Golden Gate, not to Tahoe.
3. **The type ramp is exact and small.** Body is 13/16, Headline is 13/16 Bold, Title 3 is 15/20, and
   Large Title is 26/32. In Electron, `system-ui` / `BlinkMacSystemFont` render SF Pro with Apple's
   per-size tracking already applied: the measured widths match CoreText to 0.01px. **Don't add
   `letter-spacing`.** [A]+[M]
4. **Hierarchy comes from label alpha, not from new colors.** Labels are 85 / 50 / 26 / 10 / 5 % black in
   light mode and 85 / 55 / 25 / 10 / 5 % white in dark. Separators are 10% black and 12% white. [M]
5. **Accent is used rarely.** Apple's rule is one prominent action per toolbar, placed trailing. Tint the
   background of the primary action, not its symbols. Use color only for status or primary actions. The
   accent should follow the user's system accent setting (`AccentColor` works in Electron 44). [A]+[M]
6. **Corners are concentric.** Inner radius = outer radius − padding, with a minimum. Capsules are for
   standout actions. Dense desktop controls stay rounded rectangles. CSS `corner-shape: squircle` works in
   Electron 44, so continuous corners are possible. [A]+[M]
7. **Measured metrics.** The unified toolbar is 52pt, the compact toolbar 40pt, a title bar alone 32pt.
   Sidebar rows are 24/32/40 (S/M/L) with 13pt indent per level. Selection is inset 10pt per side with
   about 8pt continuous corners. Sibling spacing is 8pt. [M]
8. **Motion means springs with no bounce by default.** Specify duration and bounce; bounce 0 is the
   default, about 0.15 is brisk, and above 0.4 is too much. Glass appears by ramping its lensing, not by
   fading. Don't animate frequent interactions. Exact CSS `linear()` curves derived from SwiftUI's own
   `Spring` are in section 9. [A]+[M]
9. **Accessibility settings switch the material off.** Reduce Transparency makes glass frosted or
   opaque. Increase Contrast makes it black or white with a border. Reduce Motion removes the elastic
   effects. All three are available to CSS in Electron 44, along with Electron `nativeTheme` hooks. [A]+[M]
10. **Apple's own definition of the anti-slop principle:** "Simplicity isn't minimalism", "every element
    earning its place", and "Don't mistake delight for decoration… isn't by adding confetti". These come
    from the HIG **Design principles** page Apple reintroduced at WWDC 2026. [A]

---

## 1. Philosophy: what "Apple, zen, timeless" means in Apple's own words

### 1.1 HIG design principles, reintroduced June 8, 2026 [A]

Purpose, Agency, Responsibility, Familiarity, Flexibility, Simplicity, Craft, Delight. The lines most
relevant to a calm, durable look:

- **Simplicity:** "Simplicity isn't minimalism. Aim for a focused, useful experience that keeps the important
  things close by and lets the others fall away." "A well-designed experience removes the unnecessary, with
  every element earning its place." The WWDC26 session adds: "If you bury all your functionality inside a
  single place, that might make your interface look more minimal, but it doesn't make it simple."
- **Hierarchy:** "Clarity is built with hierarchy, using order, spacing, and contrast… the most important item
  on the screen is always the most obvious one." (WWDC26 "Principles of great design")
- **Craft:** "Beautiful fonts… Thoughtful colors that adapt seamlessly across light and dark… Clear graphics
  and iconography. Responsive animations that feel fluid and provide immediate, natural feedback."
- **Delight:** "Don't mistake delight for decoration." "The way to make a design delightful isn't by adding
  confetti or tacking on extra flourishes… identify the emotion you want your audience to feel." For Dynamic
  the target emotion is _calm confidence_.
- **Familiarity:** "Things that look the same should behave the same", with consistent placement. On the
  Mac, close is always top-left.
- **Agency / forgiveness:** "Make it easy for them to undo any of their actions." This fits Dynamic's mods:
  ✕ remove, Discard, and Views are forgiveness mechanisms.

### 1.2 Liquid Glass intent [A]

- "Liquid Glass forms a distinct functional layer for controls and navigation elements… that floats above
  the content layer."
- "Liquid Glass seeks to bring attention to the underlying content." The chrome defers to the content.
- "Instead of relying on decoration, hierarchy should be expressed through layout and grouping." (WWDC25
  "Get to know the new design system"). Remove the extra backgrounds and borders from bars.
- "Lets the resting state stay visually quiet, while it comes to life on touch." Controls are quiet at
  rest and respond on interaction.

### 1.3 Mac specifics [A]

- "Leverage large displays to present more content in fewer nested levels and with less need for modality,
  while maintaining a comfortable information density." (Designing for macOS)
- "Make every toolbar item available as a command in the menu bar." (Toolbars, macOS)
- New in Oct 2026: Macs with touch displays exist. "Use larger tap targets and controls that expand on touch…
  while keeping control size and density the same." (Designing for macOS, change log Oct 28, 2026)

---

## 2. Where the platform is now: macOS 26 Tahoe, then macOS 27 Golden Gate

| Area                           | macOS 26 Tahoe                                                                              | macOS 27 Golden Gate                                                                                                                                                                           | Source                                                              |
| ------------------------------ | ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Sidebar                        | Floating, inset pane of glass with content flowing behind it                                | "Sidebars extend to the window's edges"; selected sidebar item uses **semibold** text; content still flows behind                                                                              | [A] WWDC26 "Modernize your AppKit app"                              |
| Sidebar icons                  | Monochrome                                                                                  | Accent-colored again                                                                                                                                                                           | [S] MacRumors, MacStories, 9to5Mac                                  |
| Scroll edge effect             | Soft by default                                                                             | Automatic style becomes **hard** where there is free-floating text such as the window title                                                                                                    | [A] WWDC26 289                                                      |
| Toolbar items over the sidebar | n/a                                                                                         | Bordered toolbar items over the sidebar adopt Liquid Glass                                                                                                                                     | [A] WWDC26 289                                                      |
| New glass behavior             | n/a                                                                                         | Opt-in "glass subtly bounces when clicked", for controls only. "A little goes a long way!"                                                                                                     | [A] WWDC26 289                                                      |
| Concentricity API              | SwiftUI `ConcentricRectangle`, UIKit `cornerConfiguration`                                  | AppKit `cornerConfiguration` with `.containerConcentric` and a **minimum** radius                                                                                                              | [A] WWDC26 289                                                      |
| Window corner radius           | About 26pt, varying by window type (larger with a toolbar)                                  | About **20pt**, the same across apps; it widens near the curved bottom corner of the newer MacBook Pro display                                                                                 | [S] Macworld (2026-11-25), 9to5Mac; private-API probe in §6.3 [U]   |
| Glass look                     | Very clear                                                                                  | Diffuses complex content more; darker edge plus brighter specular highlight; user **Liquid Glass slider** in System Settings › Appearance, from clear to tinted, with no "ultra-clear" setting | [S] MacRumors 2026-06-09                                            |
| Window shadows                 | Weak; the active window was hard to identify                                                | Stronger drop shadows; the active window stands out more                                                                                                                                       | [S] MacStories review                                               |
| Toolbars                       | Varied by app                                                                               | "Uniform toolbars", better legibility of control groups                                                                                                                                        | [S] 9to5Mac, MacRumors                                              |
| Menus                          | An icon on nearly every item (widely criticized)                                            | Far fewer icons in submenus                                                                                                                                                                    | [S] 9to5Mac; critique: tonsky.me "It's hard to justify Tahoe icons" |
| Controls                       | New heights; mini through medium are rounded rectangles; large and extra-large are capsules | Same                                                                                                                                                                                           | [A] WWDC25 310, 356                                                 |

**Takeaway for Dynamic:** target the Golden Gate posture. That means an edge-to-edge glass sidebar, a
quieter toolbar, smaller window corners, a stronger active-window distinction, and sparing icons. The
inset floating sidebar was Tahoe's most "showy" move, and Apple itself walked it back.

---

## 3. Typography

### 3.1 Font stack in Electron [M]

Measured in Electron 44.10.1 (Chromium 152) and headless Chrome 158 on macOS 27.2:

| `font-family` value                                                    | Resolves to                                                       | Notes                                                                                                                                                                                                                                                                                  |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `system-ui`                                                            | **SF Pro** (system font)                                          | Widths match AppKit `NSFont.systemFont` to ±0.01px at 10–28px, so tracking and optical size are applied automatically                                                                                                                                                                  |
| `BlinkMacSystemFont`                                                   | SF Pro                                                            | Identical to `system-ui`                                                                                                                                                                                                                                                               |
| `-apple-system`                                                        | **not recognized** in Chromium (falls through to the next family) | Safari/WebKit only. Keep it in the stack for Safari, but it does nothing in Electron                                                                                                                                                                                                   |
| `"SF Pro"`, `"SF Pro Text"`, `"SF Pro Display"`                        | not resolved (not installed as user fonts)                        | apple.com uses these only because it serves them as web fonts                                                                                                                                                                                                                          |
| `ui-monospace`, `"SF Mono"`, `SFMono-Regular`                          | **not resolved** in Chromium                                      | T3's current `--font-mono` therefore falls through to **Menlo**                                                                                                                                                                                                                        |
| `Menlo`, `monospace`                                                   | Menlo                                                             |                                                                                                                                                                                                                                                                                        |
| `ui-serif`, `ui-rounded`, `"New York"`                                 | not resolved                                                      |                                                                                                                                                                                                                                                                                        |
| `@font-face { src: url("file:///System/Library/Fonts/SFNSMono.ttf") }` | **SF Mono loads** (status `loaded`) when file access is allowed   | Works in principle. In Electron, serve it via a custom protocol from the main process. **Licensing is [U]**: the font is read from the user's own system, not redistributed, but check the SF font license before shipping. `NewYork.ttf` and `SFNSRounded.ttf` sit in the same folder |

T3's current stack (`apps/web/src/index.css:186`) is
`-apple-system, BlinkMacSystemFont, "Inter Variable", …`. It already resolves to SF Pro through
`BlinkMacSystemFont`. A cleaner stack:

```css
--font-ui: system-ui, -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif;
--font-mono: "SF Mono Local" /* optional @font-face, see above */, ui-monospace, Menlo, monospace;
```

### 3.2 macOS text styles [A], verified on macOS 27.2 [M]

HIG table, confirmed exactly by `NSFont.preferredFont(forTextStyle:)` and `NSLayoutManager.defaultLineHeight`:

| Style       | Size (pt) | Line height | Weight   | Emphasized weight | CSS             |
| ----------- | --------- | ----------- | -------- | ----------------- | --------------- |
| Large Title | 26        | 32          | Regular  | Bold              | `26px/32px 400` |
| Title 1     | 22        | 26          | Regular  | Bold              | `22px/26px 400` |
| Title 2     | 17        | 22          | Regular  | Bold              | `17px/22px 400` |
| Title 3     | 15        | 20          | Regular  | Semibold          | `15px/20px 400` |
| Headline    | 13        | 16          | **Bold** | Heavy             | `13px/16px 700` |
| Body        | 13        | 16          | Regular  | Semibold          | `13px/16px 400` |
| Callout     | 12        | 15          | Regular  | Semibold          | `12px/15px 400` |
| Subheadline | 11        | 14          | Regular  | Semibold          | `11px/14px 400` |
| Footnote    | 10        | 13          | Regular  | Semibold          | `10px/13px 400` |
| Caption 1   | 10        | 13          | Regular  | Medium            | `10px/13px 400` |
| Caption 2   | 10        | 13          | Medium   | Semibold          | `10px/13px 500` |

Note that macOS Headline is **Bold**, unlike iOS where it is Semibold. 1pt = 1 CSS px at @2x (the HIG
specifies 144ppi for @2x).

Other measured system sizes [M]: `systemFontSize` 13, `smallSystemFontSize` 11, `labelFontSize` 10. Menu,
menu bar, title bar and alert message fonts are 13. Tooltip and palette fonts are 11. Control font by size
is mini 9, small 11, regular/large/extra-large 13.

Minimums [A]: the macOS default size is 13pt and the **minimum is 10pt**. "Avoid light font weights… prefer
Regular, Medium, Semibold, or Bold… avoid Ultralight, Thin, and Light." Use as few typefaces as possible.

**Leading for long reading [A + U]:** the HIG says "for wide columns or long passages, loose leading" and
"if you need to display three or more lines… avoid tight leading." The 16px line height for Body is meant
for UI rows. **For assistant markdown prose, a looser 13px/20px (≈1.5) or 14px/21px reads better [U]**,
while sidebar rows, headers and metadata keep the tight ramp. Apple's web body token is 17px/1.47 (see 3.4).

### 3.3 Tracking [A]+[M]

The HIG macOS tracking table, in points. Apply it **only** when not using `system-ui` (for example, a
licensed web font in marketing material). In Electron with `system-ui` it is already applied [M].

| Size                 | 10    | 11    | 12  | 13    | 14    | 15    | 16    | 17    | 20    | 22    | 24    | 26    | 28    | 34    |
| -------------------- | ----- | ----- | --- | ----- | ----- | ----- | ----- | ----- | ----- | ----- | ----- | ----- | ----- | ----- |
| Tracking (1/1000 em) | +12   | +6    | 0   | −6    | −11   | −16   | −20   | −26   | −23   | −12   | +3    | +8    | +14   | +12   |
| Tracking (pt)        | +0.12 | +0.06 | 0   | −0.08 | −0.15 | −0.23 | −0.31 | −0.43 | −0.45 | −0.26 | +0.07 | +0.22 | +0.38 | +0.40 |

### 3.4 Apple's own web typography, for non-system-ui contexts [A: apple.com production CSS]

`.typography-headline{font-size:48px;line-height:1.0835;font-weight:600;letter-spacing:-.002em}`
`.typography-body-reduced{font-size:14px;line-height:1.4286;letter-spacing:-.016em}`
`.typography-caption{font-size:12px;line-height:1.3334;letter-spacing:-.01em}`.
Use these only as a sanity check. The in-app UI should follow the macOS ramp above.

### 3.5 Dynamic system font variants [A]

For text that should match AppKit controls, the variants are control content, label, menu, menu bar,
message, palette, title bar, tooltips, user font and user fixed-pitch font. In CSS, all of these map to
`system-ui` at the sizes listed above.

---

## 4. Color

### 4.1 Semantic label, fill, separator and background colors, measured in sRGB [M]

From `NSColor` resolved under `NSAppearance` aqua and darkAqua on macOS 27.2. Electron's
`systemPreferences.getColor()` returns the same values (dark mode check: label `#FFFFFFD8`, secondary
`#FFFFFF8C`, tertiary `#FFFFFF3F`, quaternary `#FFFFFF19`, separator `#FFFFFF1F`).

| Token                                            | Light                  | Dark                                 | Use (HIG)                                                 |
| ------------------------------------------------ | ---------------------- | ------------------------------------ | --------------------------------------------------------- |
| `labelColor`                                     | `rgba(0,0,0,.847)`     | `rgba(255,255,255,.847)`             | Primary text                                              |
| `secondaryLabelColor`                            | `rgba(0,0,0,.498)`     | `rgba(255,255,255,.549)`             | Subheads, extra info                                      |
| `tertiaryLabelColor`                             | `rgba(0,0,0,.259)`     | `rgba(255,255,255,.247)`             | Less important than secondary                             |
| `quaternaryLabelColor`                           | `rgba(0,0,0,.098)`     | `rgba(255,255,255,.098)`             | Watermark-level text                                      |
| `quinaryLabel`                                   | `rgba(0,0,0,.047)`     | `rgba(255,255,255,.047)`             | Lowest                                                    |
| `textColor` (document text)                      | `#000`                 | `#FFF`                               | Body text in documents and editors                        |
| `placeholderTextColor`                           | = secondary            | = secondary                          |                                                           |
| `disabledControlTextColor`                       | `rgba(0,0,0,.247)`     | `rgba(255,255,255,.247)`             |                                                           |
| `headerTextColor`                                | `rgba(0,0,0,.847)`     | `#FFF`                               | Table headers                                             |
| `separatorColor`                                 | `rgba(0,0,0,.10)`      | `rgba(255,255,255,.12)`              | Section dividers                                          |
| `gridColor`                                      | `#E6E6E6`              | `#1A1A1A`                            | Table gridlines                                           |
| `systemFill`                                     | `rgba(0,0,0,.098)`     | `rgba(255,255,255,.098)`             | Fills, strongest                                          |
| `secondarySystemFill`                            | `.078`                 | `.078`                               |                                                           |
| `tertiarySystemFill`                             | `.047`                 | `.047`                               |                                                           |
| `quaternarySystemFill`                           | `.027`                 | `.027`                               |                                                           |
| `quinarySystemFill`                              | `.008`                 | `.008`                               |                                                           |
| `windowBackgroundColor`                          | `#FFFFFF`              | `#1E1E1E`                            | Window background (light is now pure white on macOS 27.2) |
| `underPageBackgroundColor`                       | `#F6F6F6`              | `#282828`                            | Behind document content                                   |
| `controlBackgroundColor` / `textBackgroundColor` | `#FFFFFF`              | `#1E1E1E`                            | Large controls, text areas                                |
| `alternatingContentBackgroundColors`             | `#FFFFFF` / `#F4F5F5`  | `#1E1E1E` / `rgba(255,255,255,.047)` | Striped rows                                              |
| `controlColor`                                   | `#FFFFFF`              | `rgba(255,255,255,.247)`             | Control surface                                           |
| `selectedContentBackgroundColor`                 | `#0064E1`              | `#0059D1`                            | Selection in the key window (accent-derived)              |
| `unemphasizedSelectedContentBackgroundColor`     | `#DCDCDC`              | `#464646`                            | Selection in a non-key window or unfocused view           |
| `selectedTextBackgroundColor`                    | `#B3D7FF`              | `#3F638B`                            | Text selection                                            |
| `keyboardFocusIndicatorColor`                    | `rgba(0,103,244,.498)` | `rgba(26,169,255,.498)`              | Focus ring                                                |
| `linkColor`                                      | `#0068DA`              | `#419CFF`                            |                                                           |
| `controlAccentColor` (Blue)                      | `#007AFF`              | `#007AFF`                            | Follows the user's System Settings accent                 |
| `findHighlightColor`                             | `#FFFF00`              | `#FFFF00`                            |                                                           |

Rules [A]:

- "Avoid redefining the semantic meanings": don't use the separator color for text, and don't use
  secondary label as a background.
- "Avoid hard-coding system color values… may fluctuate from release to release." In Electron, read
  them live with `systemPreferences.getColor(...)` and listen for appearance changes, or treat the table
  above as fallback tokens.
- Custom colors need light, dark and an increased-contrast variant of each.

**Vibrancy note [M]+[U]:** under the vibrant appearances, secondary label resolves to an _opaque_ gray
(`#808080` light, `#7C7C7C` dark) that the system composites with a plus-darker or plus-lighter blend over
the material. Chromium supports `mix-blend-mode: plus-lighter` but not `plus-darker`. Practical approach:
use the alpha label colors above on materials. They are what AppKit uses for non-vibrant text, and they
stay legible.

### 4.2 System colors, macOS 26+ values [A] (HIG table, matches measured [M])

| Name   | Light       | Dark        | IC light   | IC dark     |
| ------ | ----------- | ----------- | ---------- | ----------- |
| Red    | 255,56,60   | 255,66,69   | 233,21,45  | 255,97,101  |
| Orange | 255,141,40  | 255,146,48  | 197,83,0   | 255,160,86  |
| Yellow | 255,204,0   | 255,214,0   | 161,106,0  | 254,223,67  |
| Green  | 52,199,89   | 48,209,88   | 0,137,50   | 74,217,104  |
| Mint   | 0,200,179   | 0,218,195   | 0,133,117  | 84,223,203  |
| Teal   | 0,195,208   | 0,210,224   | 0,129,152  | 59,221,236  |
| Cyan   | 0,192,232   | 60,211,254  | 0,126,174  | 109,217,255 |
| Blue   | 0,136,255   | 0,145,255   | 30,110,244 | 92,184,255  |
| Indigo | 97,85,245   | 109,124,255 | 86,74,222  | 167,170,255 |
| Purple | 203,48,224  | 219,52,242  | 176,47,194 | 234,141,255 |
| Pink   | 255,45,85   | 255,55,95   | 231,18,77  | 255,138,196 |
| Brown  | 172,127,94  | 183,138,102 | 149,109,81 | 219,166,121 |
| Gray   | 142,142,147 | 152,152,157 | —          | —           |

(IC = Increased Contrast. The Gray row is measured [M]. Note that `systemBlue` (0,136,255) differs from
the default `controlAccentColor` (0,122,255) [M].)

WWDC25: system colors were "adjusted in subtle but meaningful ways across Light, Dark and Increased
Contrast… improving hue differentiation." [A]

### 4.3 Accent usage rules [A]

- **Sparingly.** "Reserve it for status indicators or primary actions. To emphasize primary actions, color
  the background, not the symbols or text. Refrain from adding color to the background of multiple
  controls." "When every element is tinted, nothing stands out." "If you want to imbue color into your app,
  do it in the content layer instead."
- **One primary action** per toolbar, using the `.prominent` style on the trailing side. Done appears as
  a "prominent text button on macOS."
- **Toolbars:** "Reduce the use of toolbar backgrounds and tinted controls." "Prefer the default
  monochromatic appearance."
- **Destructive actions:** red at _secondary_ prominence, so it doesn't overpower the default button
  (AppKit `tintProminence = .secondary`). Prominence levels are none, secondary and primary. [A WWDC25 310]
- **User accent:** if the user picks a non-multicolor accent, "the system applies their color throughout
  your app, replacing yours." Dynamic should follow the system accent:
  - CSS: the `AccentColor` system keyword is supported in Electron 44 [M]. `AccentColorText` wasn't tested [U].
  - Electron: `systemPreferences.getAccentColor()` returned `007AFFFF` [M], plus its change event.
- **Sidebar icon tint** [A, WWDC20 10104 + Sidebars HIG]: defaults to the accent color. Options are
  monochrome, _preferred color_ (follows the accent if the user customizes it) and _fixed color_ (always
  the same, for example Mail's yellow VIP star). Use fixed colors only where the color carries meaning.
- **Graphite accent turns on "desktop tinting"**, where window backgrounds pick up the wallpaper color. Add a
  little transparency to neutral component backgrounds so they harmonize, but never to colored states. [A
  Dark Mode]

### 4.4 Status colors for thread states [U, my mapping to Apple system colors]

Apple: "Convey information with more than color alone." Pair every color with a symbol or shape.

| State            | Color                                               | Symbol idea                      |
| ---------------- | --------------------------------------------------- | -------------------------------- |
| Working          | accent (or secondary label with an animated symbol) | spinner or `circle.dotted` pulse |
| Pending Approval | Orange                                              | `exclamationmark.circle`         |
| Awaiting Input   | Yellow (dark text in light mode)                    | `ellipsis.bubble`                |
| Plan Ready       | Indigo                                              | `list.bullet.clipboard`          |
| Completed        | Green                                               | `checkmark.circle`               |
| Failed           | Red                                                 | `xmark.octagon`                  |

Keep these as **small dots or glyphs** next to text. Don't use colored row backgrounds.

---

## 5. Materials, vibrancy and Liquid Glass

### 5.1 Apple's rules [A]

- **Two material families:** Liquid Glass for the functional layer, and standard materials (blur,
  vibrancy, blending) "for visual differentiation within the content layer."
- **No glass in the content layer.** The exception is transient interactive elements (slider or toggle
  knobs) that "take on a Liquid Glass appearance… when a person activates it."
- **Never stack glass on glass.** "Use fills, transparency, and vibrancy for the top elements to make them
  feel like a thin overlay that is part of the material."
- **Group nearby glass** in one container: "glass can't directly sample other glass." Grouping shares the
  sampling region, which keeps the look consistent and helps performance (AppKit `NSGlassEffectContainerView`).
  In CSS, give grouped controls **one** shared `backdrop-filter` surface rather than one per button.
- **Regular vs Clear variants. Never mix them.** Regular "blurs and adjusts the luminosity of background
  content", adapts, and works anywhere. Clear is "permanently more transparent", only over media, needs bold
  and bright content on top, plus a **35% dark dimming layer** when the content behind is bright. Dynamic
  has almost no media backgrounds, so **use Regular only**.
- **Size changes behavior.** "Small elements like navbars and tabbars… flip from light to dark based on the
  background. Bigger elements, like menus or sidebars… don't flip." Larger glass "appear[s] more opaque."
- **Non-interactive items don't go on glass.** "Non-interactive items like custom titles and status
  indicators should avoid the glass material… it almost looks like a button." (AppKit `isBordered = false`)
- **Remove custom bar backgrounds.** "Reduce your use of custom backgrounds in controls and navigation
  elements." No decorative fills or borders behind toolbar buttons.
- **macOS blending modes:** _behind-window_ (shows the desktop or other windows) and _within-window_
  (shows the app's own content). Inactive windows "don't use Materials", so they look subdued and farther
  away.

### 5.2 How Liquid Glass is built (characteristics to imitate) [A: WWDC25 219 "Meet Liquid Glass"]

1. **Lensing.** It "bends, shapes, and concentrates light" instead of scattering it like frosted blur. It
   defines its edge by refracting what's behind it.
2. **Highlights layer.** Virtual light sources produce specular highlights that follow the shape's
   geometry. On interaction, light travels around the silhouette.
3. **Adaptive shadow.** Shadow opacity rises over text and falls over plain light backgrounds.
4. **Interior illumination on interaction.** "The material illuminates from within… Starting right under
   your fingertips, the glow spreads throughout the element and onto any Liquid Glass elements nearby."
   With a trackpad the effect is _more subdued_ than with touch (Motion HIG).
5. **Adaptive tint and dynamic range.** "The amount of tint and the dynamic range shift to always ensure
   buttons remain legible."
6. **Thickness scales with size.** Bigger glass gets "deeper, richer shadows… more pronounced lensing and
   refraction… softer scattering of light."
7. **Color tinting.** "Selecting a color generates a range of tones that are mapped to content brightness
   underneath," like stained glass. It is _not_ a flat opaque fill: "a button that is using a solid fill…
   breaks the visual character of Liquid Glass."
8. **Ambient light spill.** On sidebars, "light from colorful content nearby can subtly spill onto its
   surface… and bleeds into the shadow."
9. **Focus.** When a window loses focus, glass "shifts its appearance and visually recedes."
10. **macOS 27 refinements [S]:** more diffusion of complex content, a darkened edge, brighter specular
    highlights, and a user-controlled clear-to-tinted slider.

### 5.3 Concrete CSS: what Apple itself ships on the web [A: apple.com CSS, fetched 2026-12-11]

```css
/* apple.com global nav, scrolled state */
backdrop-filter: saturate(180%) blur(20px);
background: rgba(250, 250, 252, 0.8); /* dark: rgba(22, 22, 23, .8) */
/* apple.com menu "curtain" behind flyouts */
background: rgba(232, 232, 237, 0.4);
backdrop-filter: blur(20px);
transition: opacity 0.32s cubic-bezier(0.4, 0, 0.6, 1) 80ms;
```

This is the most authoritative "Apple material in CSS" data point available: Apple's own frosted bar.
It is a _standard material_, not Liquid Glass.

### 5.4 Suggested Dynamic material tokens [U: approximations, tune by eye in both appearances]

Built from 5.3 plus the characteristics in 5.2. Start here, then tune against native Finder and Notes
windows side by side.

```css
:root {
  /* Sidebar: large glass. More opaque, doesn't flip, edge-to-edge (Golden Gate) */
  --mat-sidebar-bg: rgba(246, 246, 248, 0.72);
  --mat-sidebar-filter: blur(30px) saturate(180%);
  /* Toolbar and control groups: small glass. Lighter, with specular rim */
  --mat-glass-bg: rgba(255, 255, 255, 0.52);
  --mat-glass-filter: blur(14px) saturate(180%);
  --mat-glass-rim:
    inset 0 0.5px 0 rgba(255, 255, 255, 0.75), /* top specular */
    inset 0 0 0 0.5px rgba(255, 255, 255, 0.35), /* rim light */
    0 0 0 0.5px rgba(0, 0, 0, 0.1); /* Golden Gate "darkened edge" */
  --mat-glass-shadow: 0 1px 2px rgba(0, 0, 0, 0.06), 0 6px 20px rgba(0, 0, 0, 0.1);
  /* Popover, menu, command palette: thick glass (bigger means thicker) */
  --mat-thick-bg: rgba(250, 250, 252, 0.86);
  --mat-thick-filter: blur(40px) saturate(180%);
  --mat-thick-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.12), 0 12px 40px rgba(0, 0, 0, 0.18);
}
@media (prefers-color-scheme: dark) {
  :root {
    --mat-sidebar-bg: rgba(30, 30, 32, 0.66);
    --mat-glass-bg: rgba(44, 44, 46, 0.5);
    --mat-glass-rim:
      inset 0 0.5px 0 rgba(255, 255, 255, 0.22), inset 0 0 0 0.5px rgba(255, 255, 255, 0.1),
      0 0 0 0.5px rgba(0, 0, 0, 0.45);
    --mat-glass-shadow: 0 1px 2px rgba(0, 0, 0, 0.3), 0 8px 24px rgba(0, 0, 0, 0.35);
    --mat-thick-bg: rgba(36, 36, 38, 0.86);
  }
}
/* Accessibility. Apple: Reduce Transparency makes glass "frostier"; Increase Contrast makes it "predominantly black or white… with a contrasting border" */
@media (prefers-reduced-transparency: reduce) {
  :root {
    --mat-sidebar-bg: #f6f6f6;
    --mat-glass-bg: #ffffff;
    --mat-thick-bg: #ffffff;
    --mat-sidebar-filter: none;
    --mat-glass-filter: none;
    --mat-thick-filter: none;
  }
}
@media (prefers-contrast: more) {
  :root {
    --mat-glass-rim: 0 0 0 1px rgba(0, 0, 0, 0.6);
  }
}
```

### 5.5 Three ways to get real glass in Electron

| Option                                                                                                                                                                                                                                      | Fidelity                                    | Cost and risk                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. CSS `backdrop-filter`** (tokens above)                                                                                                                                                                                                 | Frosted, no true lensing                    | Cheap and portable. Recommended default [U]                                                                                                                                                                                                                                                                                                                                                           |
| **B. SVG displacement refraction** in `backdrop-filter: url(#filter)` (kube.io technique: Snell's law with n=1.5, a convex-squircle bezel profile `y = ⁴√(1−(1−x)⁴)`, a displacement map encoded in R/G, and a specular rim blended on top) | Real lensing edges                          | **Chromium only**, which Electron satisfies (`backdrop-filter: url()` is supported in Electron 44 [M]). The map must be rebuilt on every resize, so use it **only for fixed-size small elements**, such as the pending-bar capsule or the ✕/★ chips [S kube.io]                                                                                                                                       |
| **C. Native `NSGlassEffectView`** behind the web view                                                                                                                                                                                       | True system glass with system a11y behavior | `NSGlassEffectView` is **public AppKit API since macOS 26** [A WWDC25 310]. The `electron-liquid-glass` npm package wraps it, but its "variants", "scrim" and "subdued" options use _private_ API. It requires `transparent: true` and **no** `vibrancy` [S README]. One glass view per window region, positioned natively, which is hard to align with DOM layout. Feasible for the sidebar only [U] |

Native vibrancy for the sidebar is a fourth path. Electron 44 `BrowserWindow` `vibrancy: 'sidebar' |
'under-window' | …` with `visualEffectState: 'followWindow'` [A typings]. Note that AppKit now treats the
legacy sidebar visual-effect material as "no longer necessary" under glass [A WWDC25 310]. How
`NSVisualEffectView.Material.sidebar` renders on macOS 27 was **not measured [U]**.

### 5.6 Scroll edge effects, not dividers [A]

- "Scroll edge effects… replacing hard dividers with subtle blur." They "are not decorative. They don't block
  or darken like overlays." Use them only where floating UI overlaps scrolling content. One per view. In
  split panes, keep heights consistent so they align.
- **Soft:** content "dissolves" (fades and blurs) toward the bar. **Hard:** "a more opaque backing", used
  "mostly on macOS… for interactive text, controls without backgrounds, or pinned table headers." On
  macOS 27, automatic resolves to hard where there's free-floating text such as the window title.
- Over dark scrolled content, the effect switches to "a subtle dimming."
- CSS recipe [U]: a pseudo-element under the header with
  `backdrop-filter: blur(12px); mask-image: linear-gradient(to bottom, #000 40%, transparent)`, with its
  height equal to the header height plus about 16px (soft). For hard, use the same element without the mask
  and with `--mat-sidebar-bg` at about 0.9 alpha. Remove `border-bottom` separators under the chat header.

---

## 6. Shape: corner radii and concentricity

### 6.1 Rules [A]

- **Three shape types** (WWDC25 356):
  - _Fixed_: constant radius.
  - _Capsule_: radius = height / 2.
  - _Concentric_: "calculate their radius by subtracting padding from the parent's."
- **Formula:** `r_child = max(r_parent − inset, r_min)`. Use "a concentric shape with a fallback radius",
  where the fallback applies when the component stands alone (AppKit `.containerConcentric` plus a
  minimum value [WWDC26 289]).
- "Keep an eye out for corners that feel too pinched or flared." Nested containers, such as artwork in a
  card, must be concentric.
- **Desktop density:** "Capsules… in dense desktop environments, they're best used for standout actions.
  On macOS, Mini, Small, and Medium controls will continue using rounded rectangles… Large controls will now
  use capsule shapes." The extra-large size is for "the actions that people launch your app to get done."
- Toolbar items, text fields, headers and footers have corner radii "concentric with bar corners." Custom
  components must be concentric too.
- Near window corners, "use a concentric shape that aligns with the window edge."

### 6.2 A concentric radius ladder for Dynamic [U, derived from the rules plus measurements]

| Element                                                              | Radius                                           | How it's derived                                                 |
| -------------------------------------------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------- |
| Window                                                               | system (about 20pt on macOS 27)                  | Drawn by macOS. Web content must not draw its own window corners |
| Sidebar or inspector panel when inset (Tahoe style, not recommended) | 20 − 8 = 12                                      | concentric                                                       |
| Composer container (inset 12 from window edges)                      | 20 − 12 = **8**, or a **capsule** if single-line | concentric with window bottom corners                            |
| Buttons inside the composer (inset 6)                                | 8 − 6 → minimum **6**                            | fallback minimum                                                 |
| Sidebar row selection                                                | **8** continuous [M ≈]                           | measured                                                         |
| Text fields (regular)                                                | about **5–6** [M, low confidence]                | offscreen render of `NSTextField`                                |
| Popover, menu, palette                                               | 12–14 [U]                                        | thicker glass                                                    |
| Pending bar, toast, mod chips                                        | **capsule**                                      | standout, floating                                               |
| Code blocks and diffs (content layer)                                | 8                                                | matches row selection                                            |

### 6.3 Measurements and caveats [M]/[U]

- Sidebar selection (AppKit source list, medium, macOS 27.2): the highlight spans the full 32pt row height,
  is **inset 10pt** from both sides, and its corner curve settles within about 7.5–8pt, which suggests an
  **~8pt continuous corner**. When emphasized (sidebar focused), the fill is `controlAccentColor #007AFF`.
- Window radius: Macworld reports 10pt before Tahoe, **26pt in Tahoe, 20pt in Golden Gate** [S]. A private
  `_cornerRadius` probe on macOS 27.2 returned **16** for offscreen windows regardless of toolbar style.
  That is private API and possibly not what the window server draws [U]. Treat 16–20 as the range.
- **Continuous corners in CSS:** `corner-shape: squircle` and `superellipse(k)` are supported in Electron 44
  [M]. Caveat [U]: at the same `border-radius`, a squircle has a much tighter apex than a circular arc.
  Matching the 45° apex of a circular radius _r_ needs about **1.5–1.8 × r**. Tune visually against native
  controls. Provide a `border-radius` fallback.

---

## 7. Layout, spacing and structural metrics

### 7.1 Window chrome, measured on macOS 27.2 with `fullSizeContentView` and icon-only toolbar [M]

| Configuration                  | Title bar plus toolbar height | Close button (14×14) leading x | Vertical position |
| ------------------------------ | ----------------------------- | ------------------------------ | ----------------- |
| Title bar only                 | **32pt**                      | 9                              | centered          |
| Unified toolbar (standard)     | **52pt**                      | 19                             | centered          |
| Unified compact                | **40pt**                      | 12                             | centered          |
| Expanded (title above toolbar) | 68pt                          | 9                              | in title row      |

T3 currently uses `titleBarStyle: "hiddenInset"` with `trafficLightPosition.x = 16`. For a native-feeling
unified header, use a **52pt** top bar with traffic lights at about x = 19, centered vertically, or a
**40pt** compact bar at x ≈ 12. Toolbar titles go leading, after the sidebar toggle, and should be
"under 15 characters" and never the app name [A].

### 7.2 Spacing [M]+[A]

- AppKit system spacing [M]: **8pt** between sibling controls horizontally and vertically, **6pt**
  from a label to its field.
- HIG accessibility [A]: "about 12 points of padding around elements that include a bezel… about 24 points
  of padding around the element's visible edges" for elements without a bezel.
- Hit targets on macOS [A]: **default 28×28pt, minimum 20×20pt.** For touch Macs, enlarge on touch but
  keep the visual density [A].
- Suggested scale [U]: 2 / 4 / 6 / **8** / 12 / 16 / 20 / 24 / 32, with 8 as the default gap, 12 to 16 as
  group padding, and 20 to 24 as section and window margins.
- HIG layout rules [A]: "Align elements to make them easier to scan, and use indentation to convey
  hierarchy"; "Group related items… negative space, container shapes, or separator lines"; "Use progressive
  disclosure"; "Differentiate controls from content… Instead of applying a solid or semi-opaque background
  color beneath controls, use a scroll edge effect."
- **macOS bottom edge [A]:** "Avoid placing controls or critical information at the bottom of a window… People
  often move windows so that the bottom edge is below the bottom of the screen." The same applies to the
  bottom of the sidebar. (A bottom composer has a Messages precedent, but don't put anything _else_
  critical down there: no status-only footer and no settings button that only lives there.)

### 7.3 Control heights by control size, measured with `fittingSize` on macOS 27.2 [M]

| Size             | Push button | Pop-up | Segmented | Search field | Checkbox | Font |
| ---------------- | ----------- | ------ | --------- | ------------ | -------- | ---- |
| mini             | 16          | 16     | 16        | 16           | 12       | 9    |
| small            | 20          | 20     | 20        | 22           | 14       | 11   |
| regular (medium) | **24**      | 24     | 24        | 25           | 16       | 13   |
| large            | 28          | 28     | 28        | 28           | 18       | 13   |
| extraLarge       | **36**      | 36     | 36        | 36           | 18       | 13   |

Text field (regular) is 24. Tahoe made mini through medium "slightly taller… more breathing room" [A].
Shapes: mini through medium are rounded rectangles; large and extra-large are capsules [A].

### 7.4 Sidebar [A]+[M]

- Row heights [M]: **small 24 / medium 32 (default) / large 40**, from the user's "Sidebar icon size"
  setting [A]. Indent is **13pt per level** [M].
- Selection [M]: a rounded rectangle inset 10pt per side, full row height, about 8pt continuous radius.
  Accent fill and white text when the sidebar has focus; neutral gray (`#DCDCDC` light, `#464646` dark)
  when it doesn't. **Semibold label for the selected item on macOS 27** [A].
- Guidance [A]: at most **two levels** of hierarchy. Use succinct group labels. Use disclosure controls
  for big lists. Let people hide the sidebar (View menu plus a button), but don't hide it by default.
  Auto-collapse when the window narrows. Nothing critical at the bottom. Use familiar symbols.
- On macOS 27 it is **edge-to-edge glass**, with content still flowing behind it (horizontal scrollers,
  swipe actions). Use a background extension effect (mirror plus blur of the adjacent content) for hero
  art [A].

### 7.5 Toolbar [A]

- At most three groups: leading (navigation, sidebar toggle, title, document menu), center, and trailing
  (inspector toggles, search, More menu, the **one** prominent action).
- "Prefer system-provided symbols **without borders**… the section provides a visible container."
- Group symbol buttons on one shared glass piece. Keep text buttons in their own containers. "Don't group
  symbols with text." Separate adjacent text buttons with fixed space.
- No overflow-by-default layouts. Every toolbar item must also exist as a menu command.
- Inspectors use "edge-to-edge glass that sits alongside the content"; sidebars float or extend over it
  [A WWDC25 310]. Dynamic's right panel (Browser, Terminal, Files, Diff, PR) is an _inspector_.

---

## 8. Iconography: matching SF Symbols

- **Weight matching [A]:** each of the 9 SF Symbols weights "corresponds to a weight of the San Francisco
  system font… precise weight matching between symbols and adjacent text." Scales (small, medium,
  large) are "relative to the cap height." Rule for a web icon set [U]: pick a stroke width so the
  rendered stroke ≈ the stem width of adjacent text. Regular text gets regular-weight icons, and headline
  or selected text gets semibold-weight icons. Size icons from the text's cap height rather than a fixed
  16px box.
- **Variants [A]:** outline in toolbars and lists; fill for selection and accent-colored states;
  enclosures (circle or square) only when they improve legibility at small sizes. Not in toolbars.
- **Rendering modes [A]:** monochrome, hierarchical (one color at layered opacities, "to convey depth"),
  palette, and multicolor. Hierarchical is the most "zen" way to get depth without new colors.
- **Menus [A + S]:** "When actions are closely related… Use the symbol once to introduce the group, and let
  text do the rest." "When there's no clear shorthand, a text label is always the better choice." Tahoe's
  icon on every menu item drew heavy criticism (tonsky.me; Gruber; Rogue Amoeba removed them), and macOS 27
  cut submenu icons back [S].
- **Standard glyphs [A] (HIG Icons):**
  - copy `document.on.document`
  - delete `trash`
  - undo `arrow.uturn.backward`
  - compose `square.and.pencil`
  - duplicate `plus.square.on.square`
  - rename `pencil`
  - attach `paperclip`
  - add `plus`
  - more `ellipsis`
  - search `magnifyingglass`
  - filter `line.3.horizontal.decrease`
  - share/export `square.and.arrow.up`
  - done `checkmark`
  - cancel/close `xmark`
  - select `checkmark.circle`

  Dynamic's ✕ remove maps to `xmark`, ★ keep maps to `star` / `star.fill`, and Views maps to something
  like `square.stack` [U].

- **SF Symbols in an Electron app [U]:** check the license terms before embedding exported SVGs. Symbols
  that depict Apple products can't be customized [A].

---

## 9. Motion

### 9.1 Principles [A: Motion HIG + WWDC]

- "Add motion purposefully… Don't add motion for the sake of adding motion."
- "**Generally avoid adding motion to UI interactions that occur frequently**." Typing, selecting a thread,
  and hover should be instant or near-instant.
- "Aim for brevity and precision in feedback animations." "Let people cancel motion… don't make people wait
  for an animation to complete." "Make motion optional." Never make it the only signal.
- Liquid Glass motion:
  - Objects "**materialize in and out by gradually modulating the light bending and lensing**," not by
    fading.
  - Controls _morph_ between states on "a singular floating plane."
  - Menus "pop open" from the button that summoned them. Sheets and action sheets spring _from their
    source_.
  - On the Mac (trackpad) the effect is "more subdued" than on touch.
- The macOS 27 glass click bounce is opt-in, for controls only, and "a little goes a long way" [A].

### 9.2 Springs: exact parameters [A + M]

- Apple's model uses two parameters: **perceptual duration** and **bounce** (−1…1). "When you're not
  sure, use a spring with bounce 0." About 0.15 "doesn't feel very bouncy yet, but… more brisk." About 0.3
  is "noticeable bounciness." "Be cautious about using values higher than around 0.4." [A WWDC23 10158]
- Conversion, verified against SwiftUI `Spring` on macOS 27.2 [M]:
  `mass = 1`, `stiffness = (2π / duration)²`, `damping = 4π(1 − bounce) / duration`, damping ratio
  `= 1 − bounce`. (The formula printed on Apple's session page, `damping = 1 − 4π × bounce ÷ duration`,
  is a typo. The SwiftUI values confirm the version above: d = 0.5, b = 0 gives damping 25.13 = 4π/0.5.)
- SwiftUI presets as they actually resolve [M]:

| Preset                 | Response | Damping fraction | Bounce      |
| ---------------------- | -------- | ---------------- | ----------- |
| `.smooth`              | 0.5      | 1.0              | 0           |
| `.snappy`              | 0.5      | 0.85             | 0.15        |
| `.bouncy`              | 0.5      | 0.7              | 0.3         |
| `.spring()`            | 0.5      | 1.0              | 0 (default) |
| `.interactiveSpring()` | 0.15     | 0.85             | blend 0.25  |

- AppKit implicit animation default is **0.25s** (`NSAnimationContext` and `CATransaction`) [M].
- Apple's web easings [A apple.com CSS]: `cubic-bezier(.4,0,.6,1)` at 240–320ms for opacity and color,
  and `cubic-bezier(.25,.1,.3,1)` at 300ms for transforms.

### 9.3 Ready-to-use CSS spring curves [M: sampled from SwiftUI's `Spring.value(target:time:)` over its settling duration]

Use the full settling duration as the CSS duration. Perceptually the motion is "done" at about 55–60% of it.

```css
/* smooth, 0.35s perceptual, bounce 0: default UI spring (panels, popovers) */
--spring-smooth-fast: 600ms
  linear(
    0,
    0.03,
    0.102,
    0.194,
    0.293,
    0.39,
    0.48,
    0.562,
    0.634,
    0.697,
    0.75,
    0.795,
    0.833,
    0.864,
    0.89,
    0.911,
    0.929,
    0.943,
    0.954,
    0.963,
    0.971,
    0.977,
    0.981,
    0.985,
    0.988,
    0.991,
    0.993,
    0.994,
    0.995,
    0.996,
    0.997,
    0.998,
    0.998,
    0.999,
    0.999,
    0.999,
    0.999,
    0.999,
    1,
    1,
    1
  );
/* snappy, 0.3s, bounce 0.15: buttons, chips, the pending bar */
--spring-snappy: 553ms
  linear(
    0,
    0.036,
    0.121,
    0.23,
    0.348,
    0.463,
    0.568,
    0.661,
    0.74,
    0.806,
    0.858,
    0.9,
    0.932,
    0.956,
    0.974,
    0.986,
    0.995,
    1,
    1.004,
    1.005,
    1.006,
    1.006,
    1.006,
    1.005,
    1.005,
    1.004,
    1.003,
    1.002,
    1.002,
    1.001,
    1.001,
    1.001,
    1.001,
    1,
    1,
    1,
    1,
    1,
    1,
    1,
    1
  );
/* smooth, 0.5s, bounce 0: SwiftUI default; larger surfaces such as the sidebar toggle */
--spring-smooth: 800ms
  linear(
    0,
    0.027,
    0.091,
    0.175,
    0.266,
    0.358,
    0.445,
    0.525,
    0.597,
    0.66,
    0.715,
    0.763,
    0.803,
    0.837,
    0.866,
    0.89,
    0.91,
    0.926,
    0.94,
    0.951,
    0.96,
    0.968,
    0.974,
    0.979,
    0.983,
    0.986,
    0.989,
    0.991,
    0.993,
    0.994,
    0.995,
    0.996,
    0.997,
    0.998,
    0.998,
    0.999,
    0.999,
    0.999,
    0.999,
    0.999,
    1
  );
/* emerge, 0.6s, bounce 0.12: candidate for the signature "liquid glass emerge" */
--spring-emerge: 1002ms
  linear(
    0,
    0.029,
    0.101,
    0.196,
    0.299,
    0.403,
    0.501,
    0.59,
    0.669,
    0.736,
    0.794,
    0.841,
    0.879,
    0.91,
    0.935,
    0.954,
    0.968,
    0.979,
    0.987,
    0.993,
    0.997,
    0.999,
    1.001,
    1.002,
    1.003,
    1.003,
    1.003,
    1.003,
    1.002,
    1.002,
    1.002,
    1.002,
    1.001,
    1.001,
    1.001,
    1.001,
    1.001,
    1,
    1,
    1,
    1
  );
```

The `linear()` easing is supported in Electron 44 [M]. So are View Transitions, `@starting-style` and
`interpolate-size` [M], which together are enough for enter and exit transitions without a JS animation
library.

### 9.4 "Liquid glass emerge": an Apple-consistent recipe [U, my synthesis]

The closest Apple-sanctioned analog is glass _materializing_ by ramping lensing and blur, not opacity.

1. The container starts at `scale(.96)` with `backdrop-filter: blur(0) saturate(100%)` and its rim and
   specular shadow at 0. Animate to `scale(1)`, `blur(14px) saturate(180%)` and full rim with
   `--spring-emerge`.
2. The inner content fades in 60–80ms later with `--spring-smooth-fast`, so content arrives after the
   material.
3. Optionally, one brief rim highlight sweep: the "light travels around the material" moment. Do it once,
   never in a loop.
4. Use it **only** for newly added mod items and Views-applied surfaces, never for routine UI. Apple:
   avoid motion on frequent interactions.
5. **Reduce Motion:** replace it with a 150–200ms opacity crossfade. No scale, and no blur animation
   (Apple: "avoiding animating into and out of blurs", "replacing transitions… with fades").

### 9.5 Reduce Motion behaviors [A]

"Tightening animation springs to reduce bounce effects; tracking animations directly with people's
gestures; avoiding animating depth changes in z-axis layers; replacing transitions in x-, y-, and z-axes
with fades; avoiding animating into and out of blurs." For Liquid Glass, Reduce Motion "decreases the
intensity of some effects and disables any elastic properties."

---

## 10. Dark and light parity [A]

- "These colors aren't necessarily inversions… dimmer background colors and brighter foreground colors."
  The measured tables in §4.1 show this. Dark secondary label is 55% while light is 50%; the dark separator
  is 12% while light is 10%.
- Contrast: at least **4.5:1** for text up to 17pt, **3:1** at 18pt+ or bold (WCAG AA, as used by Accessibility
  Inspector). "For custom foreground and background colors, strive for a contrast ratio of **7:1**,
  especially in small text."
- "Test… in Dark Mode with Increase Contrast and Reduce Transparency turned on (both separately and
  together)."
- "Soften the color of white backgrounds" in images shown in Dark Mode. Relevant to the Browser panel and
  screenshots in chat.
- **"Avoid offering an app-specific appearance setting."** Follow the system. This conflicts with T3's own
  theme switching. A product decision is needed: keep a "Match System" default and hide or demote
  overrides [U].
- iOS has base and elevated backgrounds. On macOS, elevation comes from material thickness and shadow
  instead.

---

## 11. Accessibility hooks available in Electron 44 [M + A]

| macOS setting                  | CSS (Electron 44, verified to parse)                          | Electron main process                                           | What Apple's glass does                            |
| ------------------------------ | ------------------------------------------------------------- | --------------------------------------------------------------- | -------------------------------------------------- |
| Reduce Transparency            | `@media (prefers-reduced-transparency: reduce)` (Chrome 118+) | `nativeTheme.prefersReducedTransparency`                        | "Frostier, obscures more of the content behind it" |
| Increase Contrast              | `@media (prefers-contrast: more)`                             | `nativeTheme.shouldUseHighContrastColors`                       | "Predominantly black or white… contrasting border" |
| Reduce Motion                  | `@media (prefers-reduced-motion: reduce)`                     | `systemPreferences.getAnimationSettings().prefersReducedMotion` | "Disables any elastic properties"                  |
| Differentiate Without Color    | (none)                                                        | `nativeTheme.shouldDifferentiateWithoutColor` (macOS)           | (n/a)                                              |
| Accent color                   | `AccentColor` (verified); `AccentColorText` untested          | `systemPreferences.getAccentColor()`                            | Tints selection and prominent actions              |
| Liquid Glass slider (macOS 27) | **not exposed** to the web [U]                                | not exposed [U]                                                 | Clear to tinted                                    |

Increased-contrast system color _values_ couldn't be measured by resolving `NSAppearance`
`accessibilityHighContrast*` names offscreen: they returned the normal values [M]. Use the HIG IC table
in §4.2.

**Window activity [A]:** inactive windows "don't use Materials… appear subdued and seem visually farther
away," and glass "visually recedes" when a window loses focus. Implement it with the `BrowserWindow`
`focus`/`blur` events setting a `data-window-active` attribute that:

- swaps materials to opaque `underPage` and `windowBackground` colors;
- switches selection from accent to the unemphasized gray;
- lowers icon saturation.

---

## 12. Apple's own "don't" list, as an anti-slop checklist [A unless marked]

- ❌ Glass in the content layer (message list, code, diff, Views grid cards).
- ❌ Glass on glass, such as a glass chip inside a glass composer. Use fills and vibrancy on the inner element.
- ❌ Tinting many controls. Allow one prominent action per surface, and color its background, not its glyph.
- ❌ Custom backgrounds and borders on toolbar buttons. ❌ Outlined-circle symbol buttons in bars.
- ❌ Grouping a text button with a symbol button. ❌ Overflow by default.
- ❌ Glass behind non-interactive titles and status text (it "looks like a button").
- ❌ Clear glass without media behind it. ❌ Mixing the Regular and Clear variants.
- ❌ Scroll edge effects used as decoration, or stacked soft and hard.
- ❌ Hard dividers where a scroll edge effect or spacing would do.
- ❌ Light, Thin and Ultralight weights. Text below 10pt. More than one typeface family plus mono.
- ❌ Color as the only status signal.
- ❌ Motion on frequent interactions. Animations people must wait for. Animating into and out of blur
  under Reduce Motion.
- ❌ "Delight" as confetti or flourish.
- ❌ An icon on every menu item [S: the Tahoe backlash; reversed in macOS 27].
- ❌ Critical controls or info at the bottom of the window or sidebar.
- ❌ Custom window frames or traffic lights: "Avoid creating custom window UI… Doing so without perfectly
  matching… can make your app feel broken."
- ❌ Titling the window with the app name.

---

## 13. Mapping to Dynamic surfaces [U: recommendations grounded in the rules above]

| Surface                                                                 | Layer                      | Treatment                                                                                                                                                                                                                                                                                                                                                                  |
| ----------------------------------------------------------------------- | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sidebar (projects › threads)                                            | Functional, large glass    | Edge-to-edge (Golden Gate). `--mat-sidebar-*`. Rows at 32 (or 28 if density demands). 13pt indent. Selection: 8pt continuous radius, inset 10. Semibold selected label. Status shown as a symbol plus a small color dot. Section headers in Subheadline 11 semibold, secondary label                                                                                       |
| Chat header (project / thread, PR chip, Commit & push)                  | Functional, toolbar        | 52pt unified bar with a hard scroll edge effect (it has free-floating title text). Title in Headline 13 bold, or body semibold with the project in secondary label. Symbol buttons grouped on one glass piece. **Commit & push is the single prominent (tinted) action, on the trailing edge.** The PR chip is plain text plus a symbol, not glass if it isn't interactive |
| Message list (user bubbles, assistant markdown, code, tool rows, diffs) | **Content: no glass**      | `textBackground` / `windowBackground`. Prose at 13/20 [U]. User bubbles use `quaternarySystemFill`, not accent-colored iMessage-blue (keep accent rare). Tool or work-log rows in Callout 12 secondary label. Code blocks with 8pt radius and `tertiarySystemFill`                                                                                                         |
| Composer (model, effort, mode, permission, attach, mic, send)           | Functional, floating glass | One glass container (concentric with the window corners, or a capsule if single-line). Inner controls are borderless symbols or rounded rectangles with **no nested glass**. Send is the one tinted control                                                                                                                                                                |
| Right panel tabs                                                        | Inspector                  | Edge-to-edge alongside content, standard material. Tabs as a segmented control (rounded rectangle, medium)                                                                                                                                                                                                                                                                 |
| Pending bar ("3 changes · Save as view · Discard")                      | Functional, small glass    | Capsule, floating, top or middle, not at the very bottom [A bottom-edge rule]. "Save as view" prominent, "Discard" plain. Count in tabular-nums secondary label                                                                                                                                                                                                            |
| On-item ✕ / ★                                                           | Functional, transient      | Appear on hover or focus only. Small (20–24pt targets, minimum 20). Borderless symbols on a shared small glass chip. Never glass on glass: if the host item is itself glass, use fills                                                                                                                                                                                     |
| Views library page                                                      | Content                    | Standard backgrounds and grid. Cards use fills and separators, not glass                                                                                                                                                                                                                                                                                                   |
| Settings                                                                | Content                    | Grouped form rows, 8pt spacing, system controls sizing (24pt)                                                                                                                                                                                                                                                                                                              |
| Command palette, menus, popovers                                        | Functional, thick glass    | `--mat-thick-*`. Opens from its source with `--spring-smooth-fast`. Icons only where they help scanning                                                                                                                                                                                                                                                                    |

---

## 14. Open questions and things I could not verify

1. **The exact macOS 27 window corner radius.** 20pt comes from press [S]; the private probe said 16 [U].
   The real answer needs a pixel measurement of an on-screen window, which needs Screen Recording
   permission.
2. **Native `vibrancy: 'sidebar'` appearance on macOS 27.** It may now render as legacy material rather
   than glass. Needs a visual test in Electron.
3. **Increased-contrast semantic label values** (not resolvable offscreen). Use the HIG IC system-color
   table, and test live with the setting on.
4. **The SF Mono, New York and SF Symbols licenses** for an Electron app loading them from the system or
   embedding them. Legal check.
5. **The Liquid Glass slider state** isn't readable from Electron. Whether Dynamic should offer its own
   transparency control conflicts with HIG's "avoid app-specific appearance settings." This is a product
   decision.
6. **Push-button and glass bezel corner radii.** Offscreen rendering didn't capture CoreUI bezels, so they
   are not reported.
7. **Exact Liquid Glass parameters** (blur radius, refraction index, tint curves) are not published by
   Apple. Every CSS value in §5.4 is an approximation to tune by eye.

---

## Sources

**Apple: Human Interface Guidelines** (fetched as DocC JSON on 2026-12-11)

- Materials: https://developer.apple.com/design/human-interface-guidelines/materials (updated Sep 9, 2025)
- Color: https://developer.apple.com/design/human-interface-guidelines/color
- Typography: https://developer.apple.com/design/human-interface-guidelines/typography (macOS text styles and tracking tables; updated Dec 16, 2025)
- Layout: https://developer.apple.com/design/human-interface-guidelines/layout (updated Sep 9, 2026)
- Sidebars: https://developer.apple.com/design/human-interface-guidelines/sidebars (updated Jun 8, 2026)
- Toolbars: https://developer.apple.com/design/human-interface-guidelines/toolbars (updated Dec 16, 2025)
- Motion: https://developer.apple.com/design/human-interface-guidelines/motion
- Accessibility: https://developer.apple.com/design/human-interface-guidelines/accessibility
- Dark Mode: https://developer.apple.com/design/human-interface-guidelines/dark-mode
- SF Symbols: https://developer.apple.com/design/human-interface-guidelines/sf-symbols
- Icons (standard glyphs): https://developer.apple.com/design/human-interface-guidelines/icons
- Windows: https://developer.apple.com/design/human-interface-guidelines/windows
- Scroll views (scroll edge effects): https://developer.apple.com/design/human-interface-guidelines/scroll-views (updated Jun 8, 2026)
- Buttons: https://developer.apple.com/design/human-interface-guidelines/buttons
- Design principles (reintroduced Jun 8, 2026): https://developer.apple.com/design/human-interface-guidelines/design-principles
- Designing for macOS (touch guidance, Oct 28, 2026): https://developer.apple.com/design/human-interface-guidelines/designing-for-macos

**Apple: developer documentation and sessions**

- Adopting Liquid Glass: https://developer.apple.com/documentation/technologyoverviews/adopting-liquid-glass
- WWDC25 219 "Meet Liquid Glass": https://developer.apple.com/videos/play/wwdc2025/219/
- WWDC25 356 "Get to know the new design system": https://developer.apple.com/videos/play/wwdc2025/356/
- WWDC25 310 "Build an AppKit app with the new design": https://developer.apple.com/videos/play/wwdc2025/310/
- WWDC26 289 "Modernize your AppKit app" (macOS 27 UI changes): https://developer.apple.com/videos/play/wwdc2026/289/
- WWDC26 250 "Principles of great design": https://developer.apple.com/videos/play/wwdc2026/250/
- WWDC23 10158 "Animate with springs": https://developer.apple.com/videos/play/wwdc2023/10158/
- WWDC20 10104 "Adopt the new look of macOS" (sidebar tint configurations): https://developer.apple.com/videos/play/wwdc2020/10104/

**Apple: production web CSS** (material and easing values)

- https://www.apple.com/api-www/global-elements/global-header/v1/assets/globalheader.css
- https://www.apple.com/ac/localnav/9/styles/ac-localnav.built.css
- https://www.apple.com/v/homepage/a/styles/main.built.css

**Secondary**

- MacRumors, "macOS Golden Gate Liquid Glass" (2026-06-09): https://www.macrumors.com/2026/06/09/macos-golden-gate-liquid-glass/
- 9to5Mac, "macOS 27 Golden Gate includes these changes that Tahoe critics will appreciate" (2026-06-09): https://9to5mac.com/2026/06/09/macos-27-golden-gate-includes-these-changes-that-tahoe-critics-will-appreciate/
- MacStories, "macOS 27: The MacStories Review" (p. 3): https://www.macstories.net/stories/macos-27-the-macstories-review/3/
- Macworld, "macOS Tahoe's enormous window corner radii make so much sense now" (2026-11-25): https://www.macworld.com/article/3296283/macos-tahoes-enormous-window-corner-radii-make-so-much-sense-now.html
- kube.io, "Liquid Glass in the browser: refraction with CSS and SVG": https://kube.io/blog/liquid-glass-css-svg/
- electron-liquid-glass README (v1.0.1): https://app.unpkg.com/electron-liquid-glass@1.0.1/files/README.md
- Chrome for Developers, "CSS prefers-reduced-transparency" (Chrome 118): https://developer.chrome.com/blog/css-prefers-reduced-transparency
- NN/g, "Liquid Glass Is Cracked, and Usability Suffers in iOS 26": https://www.nngroup.com/articles/liquid-glass/
- Nikita Prokopov, "It's hard to justify Tahoe icons": https://tonsky.me/blog/tahoe-icons/

**Measurements** (reproducible scripts in `/private/tmp/claude-501/-Users-connor--t3-scratch-2026-12-09-i-run-t3-nighty-and-5a2c9a56/7b6bbdc7-2194-4138-a9ed-1a376b6d8c4a/scratchpad/zen/scripts/`)

- `colors.swift`: semantic and system NSColor values per appearance
- `fonts.swift`: text styles, control fonts, widths
- `measure.html`, `mono.html`, `mono2.html`, `support.html`, plus `eprobe/main.js`: font resolution and CSS feature support inside Electron 44.10.1 / Chromium 152
- `metrics.swift`, `toolbarh.swift`: toolbar heights, control heights, sidebar row heights
- `selection.swift`: sidebar selection geometry
- `spacing.swift`: AppKit system spacing
- `springs.swift`: SwiftUI spring presets and CSS `linear()` curves
