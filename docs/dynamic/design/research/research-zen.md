# Zen for Dynamic: research and UI rules

Date: 2026-12-11. Scope: how Japanese aesthetic principles, Dieter Rams, Apple's "inevitable" design and calm-technology research turn into concrete UI rules for Dynamic (the white-labeled T3 Code fork). Includes a study of calm Mac/iOS apps and a playbook for keeping a dense developer tool calm.

Conventions:

- **[S#]** marks a cited source (list at the end). Quotes are verbatim from the fetched page unless marked "(secondary)".
- **Rule** marks my recommendation. Rules are derived from the sources but the numbers are mine unless a source is cited next to them.
- Anything I could not verify is in section 12.

---

## 0. Bottom line

1. "Zen" is not a look you put on (ensō circles, brush type, paper grain). It is **restraint, interval and stillness**. Koren: wabi-sabi "almost never is used representationally or symbolically" [S5]. Literal Japanese motifs are the zen version of AI slop.
2. Kenya Hara's distinction fits Dynamic exactly: **emptiness is not simplicity**. An empty object is one "we can handle … in any way, in any position" [S4]. Dynamic's whole premise is a UI the user fills in with mods, so the base UI should be an **empty vessel**: quiet, neutral, waiting to be filled.
3. Apple's 2026 framing: "When we say simple, we don't mean minimal" and "every element earns its place" [S17]. Hiding everything behind one menu is not zen. It's just a different kind of clutter.
4. **Color**: warm low-chroma neutrals, **one accent, used in at most 3 places per screen**, one alert color used only for failure. Hierarchy comes from four label tones, not from more hues. Today's sidebar uses **7 hues** for status (verified in `Sidebar.logic.ts`). Cut that to 1 accent + 1 alert + grays.
5. **Status**: a small glyph shape plus a muted tone, never a pill. Absence is a status too: a completed thread you've already seen shows nothing.
6. **Space (ma)** does the separating: no borders where spacing or a tonal step can do it. Gaps follow a 4-pt scale, and the gap between groups is at least 2× the gap within a group.
7. **Stillness (seijaku)**: at rest nothing moves, apart from the "Working" glyph. No infinite pulses, shimmer or sheen. No motion on high-frequency interactions (Apple HIG [S11]). Springs settle in about 0.5 s with zero bounce (SwiftUI `.smooth` default [S19]).
8. **Novelty budget** (Dia [S30]): spend all of Dynamic's flourish on the **liquid-glass emerge**, once per item, under 0.6 s, and nowhere else. Apple's HIG allows Liquid Glass in the content layer only **transiently** [S9], so the item should arrive as glass and settle into an ordinary solid surface.
9. **Dense but calm** is doable. Linear's 2026 rules are "Don't compete for attention you haven't earned" and "Structure should be felt not seen" [S26]. Ström defines density as "value … divided by the time and space" the interface occupies [S25]. That means: summarize, then disclose; dim the chrome, not the content; align things instead of drawing boxes.
10. **Inevitable**: use the Mac's own grammar (SF Pro, the macOS type ramp, standard window controls, label tones), so the reaction is "of course it's like that" (Ive [S7]). Being timeless means avoiding fashion, not freezing the design: "It avoids being fashionable and therefore never appears antiquated" (Rams #7 [S6]).

---

## 1. Read this first: what zen is _not_

- **Japanese design isn't uniformly minimal.** Haimes (Ritsumeikan, 2026): "not all Japanese design can be simply characterized as minimalist. Numerous examples feature elaborate patterns and vivid colours, and some appear densely composed" [S2]. He also describes _iki_ (chic, colorful Edo style) as the counterpart of _shibusa_: "Japanese aesthetics are not reducible to a single formula of necessarily relying on minimalism or restraint" [S2]. So "zen" here is a deliberate choice of **shibusa + ma + seijaku**, not an ethnic style.
- **Emptiness ≠ simplicity.** Hara: "We should separate the concepts of emptiness and simplicity." A Henckels knife "is a result of simplicity", while the yanagi-ba "is the result of thinking of emptiness", and "This handle is empty. We can handle it in any way, in any position" [S4]. Simplicity removes. Emptiness **makes room for the user**. That is the right frame for a product whose UI the user rewrites.
- **Minimal ≠ simple.** Apple WWDC26 "Principles of great design": "If you bury all your functionality inside a single place, that might make your interface look more minimal, but it doesn't make it simple" [S17].
- **Not slick.** Koren contrasts wabi-sabi with "the pervasively slick, saccharine, corporate style of beauty", and values "the minor and the hidden, the tentative and the ephemeral" (Lion's Roar excerpt [S5]).
- **Timeless is earned, not declared.** Linear's founder: "No software design is truly timeless" and design debt should be paid "every 2-3 years" [S29]. Timeless means choosing forms that won't date (Rams #7), not avoiding change.

---

## 2. Principle → concrete UI rules

Definitions come from Garr Reynolds' seven-principles summary [S1] and Haimes [S2], plus the more specific sources noted.

### 2.1 Ma (間): the interval, in space _and_ time

**Meaning.** "Ma is not simply emptiness but the interval that gives form and meaning to what surrounds it". The Stanford Encyclopedia, quoted by Haimes, calls it "not so much an absence as a presence, the silence between sounds that makes rhythm possible" [S2]. Ström makes the same point about screens: "Some whitespace has meaning almost as salient as the darker pixels of graphic elements" [S25].

**Rules**

- **M1. Space is the primary separator.** Group with proximity first, a tonal step second, a hairline last. Within-group gap ≤ ½ of between-group gap (e.g. 8 inside a message block, 24–32 between turns).
- **M2. One spacing scale:** 4, 8, 12, 16, 24, 32, 48, 64. No values in between. Apple's accessibility guidance gives about 12 pt padding around bezelled elements and about 24 pt around unbezelled ones [S15]. Treat those as floors for touch-capable Macs (Apple added Mac touch-display guidance on 2026-10-28 [S16]).
- **M3. Ma in time.** Leave a beat between cause and effect. A newly added mod finishes its emerge before the pending bar updates, not at the same moment. Never animate two unrelated regions at once.
- **M4. Silence while typing.** While the composer has focus and the user is typing, nothing else on screen animates (streaming text in the transcript excepted).

**In Dynamic:** 24–32 between turns, 8–12 within a turn. Sidebar project groups separated by 16–20 with no rules between them. Thread rows separated only by row height.

### 2.2 Yohaku no bi (余白の美): the beauty of the unpainted margin

**Meaning.** "The beauty of the extra white, the space left empty". It is about balance: "Too much space can weaken spatial relationships, too little creates a dull staccato." Viewers "'fill in' empty spaces" [S3].

**Rules**

- **Y1. Every screen keeps one region empty on purpose.** In the chat view that region is the margins around the reading column, which no toolbar, chip or floating button may occupy.
- **Y2. Reading measure.** Cap the transcript column at about 70–75 characters of body text (about 680–720 px at 14 px). Center the column inside the pane, with leftover width going to the margins.
- **Y3. Empty states are real emptiness.** One sentence in tertiary text, with no illustration, mascot or "get started" card grid. For Dynamic's Views library: "No saved views yet. Keep changes from any chat to save one."
- **Y4. Don't fill space just because it exists.** Wide windows get wider margins, not more widgets. HIG says to use large displays to show more content "while maintaining a comfortable information density" [S16].

### 2.3 Kanso (簡素): simplicity by elimination

**Meaning.** "Kanso emphasizes simplicity and the removal of clutter" [S1]. Apple: "choosing what to build, is often a matter of deciding what not to include", "every element earns its place", and "you'll know you've arrived at simplicity when you have exactly enough!" [S17].

**Rules**

- **K1. One obvious way.** Dia: "there should be a single obvious way to accomplish any task", which means no duplicate UI [S30]. If Commit & push lives in the header, it doesn't also need a composer button and a sidebar button.
- **K2. Defaults over settings.** iA Writer: "Don't screw around picking out margins or font. We've picked it for you" and "iA Writer has fewer features, by design" [S37].
- **K3. Count the controls.** At rest the composer shows one text field, one line of quiet setting labels, two tertiary glyphs (attach, mic) and one send control. Anything else lives behind a click.
- **K4. No decoration.** No gradients, textures, illustrations or ornamental icons on content surfaces. Rams #10: "Less, but better" [S6].

### 2.4 Shibui / shibumi / shibusa (渋い): understated, deepens on inspection

**Meaning.** "Subdued elegance and quiet taste… resists ostentation". It is "a timeless aesthetic that never bends to the latest trends and fads" (Yanagi via Haimes), and "a refinement that appreciates quiet subtleties and deepens with time" [S2]. Haimes points to Muji products as contemporary shibusa [S2]. Richie: "the use of subdued colors, simple patterns" [S2].

**Rules**

- **S1. Low chroma everywhere except the accent.** Neutrals in OKLCH with chroma ≤ 0.006 and a warm hue (~70–80). Linear's 2026 refresh moved from "a cool, blue-ish hue" to "a warmer gray that still feels crisp, but less saturated", and warned "Go too warm, though, and the interface risks looking muddy" [S26].
- **S2. One accent hue, chroma ≤ 0.13.** T3's current `--primary` is `oklch(0.488 0.217 264)`, a very saturated blue (checked in `apps/web/src/index.css`). Shibui wants that halved. Candidate (my proposal): ink blue `oklch(0.50 0.12 255)` = `#2e64a6`, which passes 5.8:1 on canvas (computed, see §8.2).
- **S3. At most 3 accent placements per screen**: (1) the primary action, (2) "needs you" status, (3) selection/focus. Apple: "Refrain from adding color to the background of multiple controls" and "Avoid using the same color to mean different things" [S10].
- **S4. Detail rewards a closer look.** Secondary metadata (model, tokens, duration, timestamps) appears on hover or focus in tertiary text. The surface stays quiet and the depth is there when you look for it.
- **S5. Weights, not sizes.** Use Regular / Medium / Semibold only. Apple: "avoid Ultralight, Thin, and Light font weights" [S8].

### 2.5 Seijaku (静寂): stillness, energized calm

**Meaning.** "Tranquility or an energized calm"; "Its opposite is noise and disturbance" [S1].

**Rules**

- **Q1. At rest, zero motion.** The only allowed perpetual motion is the "Working" glyph, a slow rotation (≥ 1.2 s per turn) with no opacity pulse. Today's sidebar sets `pulse: true` for Working, and the emerge prototype has an infinite `pulse 1.6s` (both checked). Remove both.
- **Q2. No motion on frequent actions.** HIG: "In apps, generally avoid adding motion to UI interactions that occur frequently" and "Aim for brevity and precision in feedback animations" [S11]. Selecting a thread, switching a tab or opening a menu is instant or a ≤ 120 ms fade.
- **Q3. No shimmer, sheen, glow or skeleton shimmer.** Use static placeholders (tonal blocks) instead of animated skeletons.
- **Q4. Springs without bounce.** SwiftUI's `.smooth` is "a smooth spring animation with a predefined duration and no bounce", default duration 0.5 s; `.snappy` adds 0.15 bounce and `.bouncy` adds 0.3 [S19]. Default to bounce 0. Allow ≤ 0.15 only for direct manipulation (drag-and-drop settle).
- **Q5. Respect Reduce Motion.** HIG: "Tightening animation springs to reduce bounce effects" and "Replacing transitions in x-, y-, and z-axes with fades" [S15].
- **Q6. No success toasts.** Success is shown in place (the row updates). Toasts are for things that failed or need you. Dia ships "No update banners" [S30].

### 2.6 Fukinsei (不均整): asymmetry, irregular balance

**Meaning.** It "celebrates asymmetry, irregularity, and imperfection as sources of natural beauty", using asymmetrical balance "rather than defaulting to perfect symmetry" [S1].

**Rules**

- **F1. Left-aligned, not centered.** Page titles, empty states and settings sections are left-aligned on a strong leading edge. Centered hero text is template behavior.
- **F2. Unequal panes.** Sidebar : content : right panel at roughly 1 : 3 : 1.6 when all are open, never equal thirds.
- **F3. Asymmetric vertical rhythm.** More space above a heading than below it (e.g. 24 above, 8 below), so the heading belongs to what follows.
- **F4. Avoid uniform card grids.** The Views library is a list with optional small thumbnails, not a 3×N grid of equal cards.

### 2.7 Wabi-sabi (侘寂) and mono no aware: impermanence, the provisional, honest wear

**Meaning.** It "embraces incompleteness, impermanence, and rustic simplicity"; sabi refers to "weathering, solitude, and the patina of age" [S2]. Koren: "the tentative and the ephemeral" [S5].

**Rules** (avoid literal texture; express it through state and time)

- **W1. Provisional things look provisional.** An unsaved mod carries one small mark (a 5 px accent dot at its leading-top corner) until it is kept (★) or saved into a View. Once kept, the mark disappears and the item looks native. The pending state is "unfired clay".
- **W2. Patina by age, not decoration.** Threads untouched for more than 7 days drop to secondary label tone in the sidebar. Archived threads go to tertiary. Time shows as tone.
- **W3. Honest state.** Show what the agent actually did (files, commands, diffs) plainly. No fake progress or "thinking…" theatrics beyond an elapsed time. Rams #6: "It does not attempt to manipulate the consumer with promises that cannot be kept" [S6].
- **W4. Let things go.** Reeder removed unread counts and simply "records your position in the timeline" [S38]. Dynamic should not badge "Completed" forever (see §8.4).

### 2.8 Shizen (自然): naturalness without artifice

**Meaning.** "Creating without artifice or pretense", and natural-looking effects "still require deliberate design" [S1].

**Rules**

- **N1. Motion follows physics and gesture.** HIG: "Strive for realistic feedback motion that follows people's gestures and expectations" and "Let people cancel motion" [S11]. Use springs, not linear or ease-in.
- **N2. Things appear where they live.** A new mod emerges _in place_. It doesn't fly in from offscreen.
- **N3. Natural language in the UI.** "3 changes", not "3 Pending Modifications".

### 2.9 Yūgen (幽玄): suggestion over revelation

**Meaning.** "Suggestion rather than revelation… Imply more by showing less" [S1]. Haimes: "suggestion over direct expression" [S2].

**Rules**

- **G1. Summarize, then disclose.** Tool-call clusters collapse to one line ("Read 6 files · ran 3 commands · edited 2"). Expand on click. HIG: "Use progressive disclosure to make layouts cleaner and easier to interact with" [S12].
- **G2. Long diffs collapse by default** to a stats line (`+42 −7 · 3 files`) with the first hunk visible.
- **G3. Hover reveals, keyboard reveals, touch reveals.** Anything hidden behind hover must also appear on keyboard focus, in the context menu, and on tap (Mac touch displays [S16]).

### 2.10 Datsuzoku (脱俗): the one break from habit

**Meaning.** "Freedom from habit or formula", a deliberate break "that produces surprise" [S1].

**Rule**

- **D1. One surprise, budgeted.** Dia: "Every product has a novelty budget", spent where familiarity patterns are weakest [S30]. Dynamic's novelty is the live-UI mod and its emerge transition. Everything else is familiar Mac UI.

---

## 3. Dieter Rams' ten principles → one rule each

Source: Vitsœ [S6]. Rams' wording is quoted where short.

| #   | Rams                                                        | Rule for Dynamic                                                                                                     |
| --- | ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| 1   | Innovative, "never be an end in itself"                     | Innovation lives in the mod system, not in restyling standard controls.                                              |
| 2   | Useful                                                      | Every visible control maps to a frequent task. Rare tasks go to the command palette.                                 |
| 3   | Aesthetic, "only well-executed objects can be beautiful"    | Pixel-level alignment of icons, labels and baselines. Linear calls this what users "feel after a few minutes" [S27]. |
| 4   | Understandable, "At best, it is self-explanatory"           | Status reads without a legend: glyph + tone + label on hover.                                                        |
| 5   | Unobtrusive, "Products fulfilling a purpose are like tools" | Chrome recedes. The sidebar text is one tone dimmer than the transcript.                                             |
| 6   | Honest                                                      | No fake progress, no inflated "AI magic" language, no sparkle icons.                                                 |
| 7   | Long-lasting, "avoids being fashionable"                    | No 2020s fashion markers: glassmorphism on content, gradient glows, neon accents.                                    |
| 8   | Thorough, "Nothing must be arbitrary"                       | Every spacing value comes from the scale, every color from the token set. Lint for strays.                           |
| 9   | Environmentally friendly, minimizes "visual pollution"      | No perpetual animation. That also saves battery: GPU-heavy glass only transiently.                                   |
| 10  | As little design as possible, "Less, but better"            | Default to removing a border, a color or an icon before adding one.                                                  |

---

## 4. "Inevitable": Ive and Apple's platform grammar

- Ive (Icon magazine, 2003, via Wikiquote, secondary): a solution that seems inevitable makes you think "of course it's that way, why would it be any other way?" Also: "It looks so obvious, but that sense of inevitability in the solution is really hard to achieve." From the 2014 Sunday Times interview, via MacRumors: "it's very hard to design something that you almost do not see because it just seems so obvious, natural, and inevitable" [S7].
- WWDC26: "things that look the same should behave the same" [S17].

**Rules**

- **I1. Use the Mac's type ramp** (verified from Apple's HIG macOS built-in text styles [S8]): Large Title 26/32, Title 1 22/26, Title 2 17/22, Title 3 15/20, Headline 13/16 Bold, **Body 13/16**, Callout 12/15, Subheadline 11/14, Footnote 10/13, Caption 10/13. macOS default text size 13 pt, minimum 10 pt [S8].
- **I2. Use the system face.** The current stack already starts `-apple-system, BlinkMacSystemFont` (checked in `index.css`). Keep SF Pro. Apple: "Minimize the number of typefaces you use, even in a highly customized interface" [S8]. Mono is SF Mono, for code only.
- **I3. Apply SF tracking.** HIG macOS tracking: 11 pt +0.06, 12 pt 0, 13 pt −0.08, 15 pt −0.23, 17 pt −0.43, 22 pt −0.26, 26 pt +0.22 [S8]. Check whether Chromium/Electron applies this automatically for `-apple-system` (see §12).
- **I4. Use label tones for hierarchy.** HIG: "The primary, secondary, tertiary, and quaternary label colors adapt automatically" [S14].
- **I5. Respect platform placement.** HIG macOS: "Avoid placing controls or critical information at the bottom of a window" [S12] and "Avoid putting critical information or actions at the bottom of a sidebar" [S13]. Sidebar: "show no more than two levels of hierarchy" [S13]. Projects > threads is exactly two.
- **I6. Respect the system appearance.** HIG: "Avoid offering an app-specific appearance setting" [S14]. Keep light/dark following the OS, with themes as an extra on top.
- **I7. Respect the system accent where it applies.** HIG sidebars: when people change the accent color, "they expect all sidebar icons to appear in that color". Fixed colors are fine "if you use them sparingly", as with Mail's yellow VIP icon [S13].

### Liquid Glass (relevant to the signature transition)

Verified in HIG Materials [S9]:

- Liquid Glass "forms a distinct functional layer for controls and navigation elements… that floats above the content layer".
- "**Don't use Liquid Glass in the content layer.**" The one exception is a control with "a transient interactive element", which "takes on a Liquid Glass appearance to emphasize its interactivity when a person activates it."
- "**Use Liquid Glass effects sparingly.** … overusing this material in multiple custom controls can provide a subpar user experience by distracting from that content."
- Linear's iOS version rebuilt glass but deliberately skipped refraction, because "refraction can make dense professional interfaces harder to read" [S28].

**Rule L1.** Glass is for floating chrome (command palette, popovers, the pending bar if it floats) and for the moment an item emerges. It never stays on content surfaces (messages, code, tool rows, mod items at rest). No refraction on dense text.

---

## 5. Calm technology and Tufte: the attention model

- Weiser & Brown (Xerox PARC, 1995): "We use 'periphery' to name what we are attuned to without attending to explicitly." Moving between periphery and center is "fundamentally encalming", because (1) we "are able to attune to many more things than we could" and (2) "by recentering something formerly in the periphery we take control of it" [S20].
- Amber Case's principles include "Technology Should Require the Smallest Possible Amount of Attention", "Technology Should Inform and Create Calm", "Technology Should Make Use of the Periphery", "Technology can communicate, but doesn't need to speak" and "The Right Amount of Technology Is the Minimum Needed to Solve the Problem" [S21].
- Tufte (2014): "perimeter lines cause the eye to homogenize within the contained area"; "Strong frames produce melodramatic but content-diminishing visual effects"; the test is "Do the prominent visual effects convey relevant content?" [S22]. _Visual Explanations_ (1997) has a chapter titled "The Smallest Effective Difference" (p. 73) [S23]. The "1 + 1 = 3" effect (Albers/Tufte): "two elements in close proximity cause a visible interaction" [S24], so two adjacent rules create a third, unintended stripe.

**Rules**

- **C1. Two attention tiers.** _Center_: transcript, composer, the item being changed. _Periphery_: sidebar status, pending bar, right-panel tabs. Periphery uses glyphs and tone only, never motion (except Working) and never sound.
- **C2. Only "needs you" may move from periphery to center** (Pending Approval, Awaiting Input, Failed). Everything else waits to be looked at.
- **C3. Smallest effective difference.** Separate with the smallest step that still reads: one OKLCH lightness step (~0.015–0.02) between canvas, sidebar and tonal surfaces before using a line.
- **C4. No line next to a line.** Never stack a border against a divider or a pane edge (1 + 1 = 3).

---

## 6. Reference apps: what to take from each

| App                                                                         | What it does (sourced)                                                                                                                                                                                                                                                                                                                                                                                                                                               | Take this                                                                                                                                  |
| --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| **Things 3** (Cultured Code; two Apple Design Awards per App Store listing) | "dominated by white space", "bold fonts", color as "thoughtful splashes". A tapped to-do "pop[s] out into a card-like form" while the list fades back. Sidebar areas in bold, projects in a lighter weight, with a small progress indicator [S32]. Press: "a delightful interface that never gets in the way of your work"; "Each animation is purposeful" [S33].                                                                                                    | Weight hierarchy in the sidebar. Detail opens _in place_ while context recedes. Color as rare splashes.                                    |
| **Bear** (Bear 2, 2023)                                                     | Custom Bear Sans replaced Avenir, which "can be fatiguing to read at smaller body text sizes". Larger x-height, larger apertures, tighter spacing, true italics. The type should "sit silently, supporting your prose" [S34].                                                                                                                                                                                                                                        | Pick type for small-size legibility, not personality.                                                                                      |
| **iA Writer**                                                               | "iA Writer removes anything that gets in the way"; Focus Mode dims all but the current sentence or paragraph [S37]. Type size scales with window width; close-up text "helps you focus" [S35]. "Correct leading, word and letter spacing, active white space, and dosed use of color help readability" [S36].                                                                                                                                                        | Dim non-focal content instead of hiding it. Treat type as the interface.                                                                   |
| **Apple Journal**                                                           | Entries are cards "on top of a softly colored background"; settings limited to schedule, lock and suggestions [S43].                                                                                                                                                                                                                                                                                                                                                 | Very few settings. One soft background tone.                                                                                               |
| **Apple Notes / Freeform**                                                  | Not researched in depth this session. Use HIG patterns (sidebar ≤ 2 levels, label tones, glass only on chrome) as the stand-in.                                                                                                                                                                                                                                                                                                                                      | n/a                                                                                                                                        |
| **Craft** (Mac App of the Year 2021 [S47])                                  | Reviewers describe large quiet type, generous whitespace and one accent (secondary, unverified).                                                                                                                                                                                                                                                                                                                                                                     | Editorial calm in documents. Not a primary model for a chat tool.                                                                          |
| **Linear** (2024 redesign; 2026 "calmer interface")                         | 98 theme variables cut to 3 (base, accent, contrast), built in LCH for perceptual uniformity, aiming for "a more neutral and timeless appearance" [S27]. 2026: sidebar "a few notches dimmer"; fewer and smaller icons, with colored team-icon backgrounds removed; softer borders; "Don't compete for attention you haven't earned"; "Structure should be felt not seen"; keep "rich density of information without letting the interface feel overwhelming" [S26]. | The closest analog to Dynamic. Copy the three-variable theme model and the dimmed chrome.                                                  |
| **Raycast**                                                                 | Principles "fast, simple, and delightful". The action bar at the bottom holds actions, toasts and title in one place; Compact Mode blends "all other elements for a minimal appearance"; one icon grammar: "The icons follow the same rules for stroke width and corner radii" [S31].                                                                                                                                                                                | Keyboard-first. Show shortcuts beside actions so they are learned in passing. One icon grammar.                                            |
| **Arc → Dia**                                                               | Arc hid chrome in an auto-hiding sidebar (secondary [S46]). Dia went back to familiarity: switching must work "at 10am on a Tuesday morning"; "err on the side of minimalism in the core UI"; bookmark and site-settings icons appear on hover to "preserve a sense of calmness"; no update banners; "Every product has a novelty budget" [S30].                                                                                                                     | Novelty budget. Hover-reveal for secondary controls. Familiar beats clever.                                                                |
| **Mela** (Silvio Rizzi)                                                     | One "bright, yellow accent color" on action buttons; "clear, focused text"; a cooking mode that goes full screen [S39].                                                                                                                                                                                                                                                                                                                                              | One accent doubling as the control color. A focus mode for the task at hand.                                                               |
| **Reeder** (new, 2024)                                                      | No read/unread state; "records your position in the timeline"; "Iconography and accent colors are used infrequently but effectively"; "simple and well spaced out without coming off as sparse" [S38].                                                                                                                                                                                                                                                               | Drop anxiety-making counters. Spacious without being sparse.                                                                               |
| **Ivory** (Tapbots)                                                         | Polish and detail; custom whimsical icons with sounds and animation [S42].                                                                                                                                                                                                                                                                                                                                                                                           | Whimsy is fine if it's confined to a signature moment. Otherwise a counterexample for Dynamic.                                             |
| **Tot** (Iconfactory)                                                       | Seven documents shown as seven colored dots, with a palette MacStories calls "some of the finest selection of colors" [S41].                                                                                                                                                                                                                                                                                                                                         | When color carries meaning, use a small fixed set tuned for both appearances.                                                              |
| **Halide**                                                                  | "a single yellow highlight color… used to indicate active state"; "A camera is an extension of your body, and it works best when it creates muscle memory… without changing buttons around all the time"; "The complexity is there… it's just not going to overwhelm you"; other apps "looked like flight simulators" [S40].                                                                                                                                         | Accent = active state only. Stable control positions. Dynamic needs this because mods change the UI, so the core controls must never move. |
| **Teenage Engineering OP-1**                                                | Screen graphics tied to color-coded encoders (retailer listing, secondary); the OP-1 field had "all graphics, screen by screen" reworked [S44].                                                                                                                                                                                                                                                                                                                      | A tiny color vocabulary, each color tied to one meaning.                                                                                   |
| **Muji / Kenya Hara**                                                       | Emptiness as room for the user's use [S4].                                                                                                                                                                                                                                                                                                                                                                                                                           | The base UI is the empty vessel and mods fill it.                                                                                          |

---

## 7. Dense but calm: a playbook for an agent dev tool

Ström: "UI density is the value a user gets from the interface divided by the time and space the interface occupies"; visual density, information density, design density ("strictly necessary design decisions" ÷ total) and temporal density all count [S25]. Bloomberg's CTO: the answer to rising complexity "is to conceal it from the user" (2022, secondary, page 403 on fetch [S48]). Tufte, widely quoted from _Envisioning Information_: "Confusion and clutter are failures of design, not attributes of information" (secondary [S23]).

Techniques, in priority order:

1. **Tone, not boxes.** Four label tones carry hierarchy (primary content / secondary meta / tertiary hints / quaternary decoration only). This is how dense lists stay quiet.
2. **Dim the chrome, keep the content crisp.** The sidebar and right-panel tab labels sit one tone below transcript text, as in Linear 2026 [S26].
3. **Summarize, then disclose.** Tool calls, long diffs, long outputs, reasoning: collapse each to a single line that states the outcome.
4. **Fixed rhythm.** Uniform row heights (sidebar 28, tool rows 24), tabular numerals for times, counts and diff stats, shared leading edges. HIG: "Align elements to make them easier to scan, and use indentation to convey hierarchy" [S12].
5. **Monospace only where text is code** (code, paths, commands, diffs). Monospace everywhere reads as terminal cosplay and adds texture noise.
6. **One alert channel.** Red appears only for Failed and destructive confirmation, so a red mark always means something.
7. **Badges only when actionable.** Count only "needs you". No unread or completed counters (Reeder [S38]).
8. **Temporal density.** Keyboard-first, with shortcuts shown beside actions (Raycast [S31]). Ström's thresholds: under 100 ms "unnecessary animations can make an app feel slower"; 100 ms–1 s bridge with a cue; 1–10 s an indeterminate indicator; 10 s–1 min determinate progress; over 1 min "let the user leave and notify" [S25].
9. **Structure felt, not seen.** Alignment and spacing instead of separators [S26]. When a line is unavoidable, use one hairline at 6–8% ink.
10. **Stable geometry.** Halide's "without changing buttons around" [S40]. Mods may add and change things, but the core controls (send, model, sidebar toggle, panel tabs) keep fixed positions.
11. **Familiar first.** Dia's "Tuesday morning" test [S30]: a new user should recognize every surface as a normal Mac chat app.

---

## 8. Dynamic zen spec (proposed tokens and components)

### 8.1 Type

| Token     | Size/leading (px) | Weight                 | Use                                           |
| --------- | ----------------- | ---------------------- | --------------------------------------------- |
| `caption` | 11/14             | 400                    | timestamps, kbd hints, meta under view names  |
| `small`   | 12/15             | 400                    | tool-call rows, sidebar secondary, tab labels |
| `ui`      | 13/16             | 400 / 590 for emphasis | sidebar rows, menus, buttons, header title    |
| `read`    | 14/22             | 400                    | assistant/user prose in transcript            |
| `title3`  | 15/20             | 590                    | markdown h3, settings section heads           |
| `title2`  | 17/22             | 590                    | markdown h1/h2, dialog titles                 |
| `title1`  | 22/26             | 400–590                | page titles (Views, Settings)                 |
| `code`    | 12/18 mono        | 400                    | code blocks, diffs, commands                  |

Sizes 11–22 and 26 are Apple's macOS ramp [S8]. `read` at 14/22 is my recommendation for long reading, following iA's close-up-text argument [S35]. Max 4 sizes visible per pane. Sentence case everywhere. No all-caps letterspaced eyebrow labels.

### 8.2 Color (OKLCH; contrast computed with a script against WCAG relative luminance)

Light:

- canvas `oklch(0.985 0.003 80)` `#fbfaf8` · sidebar `oklch(0.968 0.004 80)` `#f6f4f1` · tonal (bubbles, code, composer) `oklch(0.955 0.004 80)` `#f1f0ed`
- label-1 `oklch(0.24 0.006 80)` `#211f1c` (15.8:1) · label-2 `0.45` `#575552` (7.1:1) · label-3 `0.52` `#6b6965` (5.3:1 canvas / 4.8:1 tonal) · label-4 `0.72` `#a6a4a1` (2.4:1: **decoration/disabled only**)
- accent (ink) `oklch(0.50 0.12 255)` `#2e64a6` (5.8:1) · alert `oklch(0.54 0.16 28)` `#b93f35` (5.3:1)

Dark:

- canvas `oklch(0.195 0.004 70)` `#161513`, not pure black (the current dark `--background` is `#000`, checked) · sidebar `0.175` `#12100f` · tonal `0.235` `#1f1e1c`
- label-1 `0.93` `#e9e7e5` (14.9:1) · label-2 `0.74` `#acaaa7` (7.9:1) · label-3 `0.64` `#8e8c89` (5.4:1 / 5.0:1 tonal) · label-4 `0.45` (2.5:1, decoration only)
- accent `oklch(0.72 0.11 255)` `#74a7e8` (7.4:1) · alert `oklch(0.70 0.14 28)` `#e8796c` (6.5:1)

Floor: HIG minimum contrast is 4.5:1 for text up to 17 pt, and "strive for a contrast ratio of 7:1, especially in small text" for custom colors [S14][S15]. **Calm must not mean low contrast.** Gray-on-gray that fails 4.5:1 is the most common way "zen" designs go wrong. Diff add/remove colors are data colors: low chroma (≤ 0.08), allowed only inside diff views. If the system accent is used (HIG [S13]), the ink blue above is only the fallback.

### 8.3 Space, shape, depth

- Spacing scale 4/8/12/16/24/32/48/64. Window padding 16. Transcript side margins ≥ 32. Turn gap 24–32.
- Radii: 6 controls · 10 bubbles, code, composer · 14 popovers and palette. Concentric: an inner radius is the outer radius minus the padding.
- Borders: none on in-flow content. One hairline allowed at pane seams and on unfilled inputs. Never a box inside a box.
- Shadows: floating layers only (menus, popovers, palette, the emerging item mid-flight). Nothing in-flow casts a shadow.

### 8.4 Status: glyph + tone, no pills

Today: 7 hues (amber Pending Approval, indigo Awaiting Input, sky Working + pulse, violet Plan Ready, emerald Completed, red Failed, guest color) in `Sidebar.logic.ts` `resolveThreadStatusPill`. Proposed (6–7 px glyphs at the row's trailing edge, label in a tooltip and in the thread header):

| Status             | Glyph                    | Tone    | Motion                                                 |
| ------------------ | ------------------------ | ------- | ------------------------------------------------------ |
| Working            | thin ring with a 90° arc | label-3 | slow rotation, ≥ 1.2 s/turn; the only perpetual motion |
| Pending Approval   | ● filled dot             | accent  | none                                                   |
| Awaiting Input     | ● filled dot             | accent  | none (same meaning, "needs you"; the label differs)    |
| Plan Ready         | ○ ring                   | accent  | none                                                   |
| Completed (unseen) | ✓ small check            | label-3 | none                                                   |
| Completed (seen)   | nothing                  | —       | absence is the status                                  |
| Failed             | ✕ or ▲ small             | alert   | none                                                   |
| Connecting/Offline | dotted ring              | label-4 | none                                                   |

The row title goes to weight 590 when the thread needs you. HIG backs shape: "you can use text labels or glyph shapes to identify objects or states" [S10].

### 8.5 Surfaces

- **Sidebar**: label-2 text (dimmed chrome), project names 590, threads 400. Hover reveals pin/archive. No section rules; groups separated by 16–20. No bottom-pinned critical actions [S13].
- **Chat header**: `project / thread`, with project in label-2, slash in label-4 and thread in label-1 at 590. PR chip = glyph + `#123` text, no fill. Commit & push is a text button that turns accent only when there are changes to commit (then it is the screen's primary action).
- **Messages**: user bubble on a tonal fill, radius 10, no border. Assistant prose has no container. Message actions (copy, retry, fork) appear on hover/focus in label-3.
- **Code blocks**: tonal fill, radius 10, no border, a low-chroma syntax theme (3–4 hues). The copy control shows on hover.
- **Tool/work-log rows**: `small` 12/15, label-3, one line, grouped and collapsed (G1). Icons 12 px monochrome.
- **Composer**: tonal fill, no border. Focus = one lightness step, no glow ring. The settings line `Opus · High · Plan · Ask` sits in label-2, each word opening a menu. Attach and mic are label-3 glyphs. Send is the only filled control, accent when there's text and label-4 when empty.
- **Right panel tabs**: text labels. Active = label-1 at 590, inactive = label-3. No pill background, no underline bar.
- **Command palette**: the one place glass and shadow live permanently, as a floating layer [S9].

### 8.6 Mod system surfaces

- **On-item ✕ / ★**: hidden at rest. Shown on hover/focus as two 16 px glyph buttons in label-2 on a small regular-glass chip (floating control, so glass is allowed [S9]). Long-press/tap reveals them on touch. At rest, an unsaved mod shows only the 5 px accent dot (W1).
- **Pending bar** "3 changes · Save as view · Discard": text only, `ui` size. "Save as view" is accent text (one of the 3 accent placements) and Discard is label-2. **Placement:** HIG says to avoid critical controls at a window's bottom on macOS [S12], so put it in the title-bar/toolbar area on the trailing side, in the periphery (C1). If design insists on bottom placement, attach it to the composer's top edge so it moves with the composer instead of floating. It appears with a 150 ms fade, with no slide and no badge bounce. The count updates without animation.
- **Views library**: Title 1 left-aligned with 48 above it. A list: name (`ui` 590), `6 changes · saved Dec 9` (`caption`, label-3), optional 64×40 thumbnail. The active view gets a check glyph. Row gap 12, no cards. Empty state is one sentence (Y3).

### 8.7 Motion spec

| Kind                       | Duration         | Curve                  |
| -------------------------- | ---------------- | ---------------------- |
| Hover / focus reveal       | 100–150 ms       | ease-out opacity only  |
| Selection, tab switch      | 0 ms (instant)   | —                      |
| Disclosure expand/collapse | 200–250 ms       | spring, bounce 0       |
| Popover / palette          | 150–200 ms       | opacity + 0.98→1 scale |
| Layout make-room           | 400–500 ms       | spring, bounce 0       |
| **Emerge** (signature)     | 450–550 ms total | spring, bounce 0       |

**Zen emerge spec.** The item appears at its final position as clear glass (backdrop blur 12–16 px, slight luminosity lift, no tint), scale 0.98→1, opacity 0→1, content blur 6→0. In the last ~40% the glass condenses into the item's ordinary solid surface. Neighbors make room on the same spring at the same time. Several items stagger 30–40 ms, capped at 6. It plays once per item, never on re-render, view switch or reload. Reduce Motion: a 150 ms cross-fade, no blur or scale [S15]. Afterwards only the unsaved dot remains.

**Gap to today's prototype** (`scratchpad/emerge.html`, checked): `emerge 1.25s cubic-bezier(.2,.9,.25,1.08)` after a 0.5 s delay (overshoot), a `sheen` sweep of 1.4 s, `pop .35s cubic-bezier(.3,1.6,.5,1)` (large overshoot), an infinite `pulse 1.6s`, and staggered fade-ups reaching about 2.5 s total. Under these rules: cut the total to ≤ 0.55 s, drop the delay, overshoot, sheen and pulse, and keep the glass-to-solid condensation as the single gesture.

---

## 9. Audit hooks (current code vs rules)

| Finding (verified in repo)                                                                                      | Rule         | Change                                                                  |
| --------------------------------------------------------------------------------------------------------------- | ------------ | ----------------------------------------------------------------------- |
| `Sidebar.logic.ts` status uses amber, indigo, sky, violet, emerald, red and guest colors; Working `pulse: true` | S3, Q1, §8.4 | Glyph system, 1 accent + 1 alert                                        |
| `index.css` dark `--background: #000`                                                                           | S1, §8.2     | Warm near-black `#161513`                                               |
| `index.css` `--primary: oklch(0.488 0.217 264)`                                                                 | S2           | Chroma ≤ 0.13 or system accent                                          |
| Font stack `-apple-system, BlinkMacSystemFont, "Inter Variable"…`                                               | I2           | Keep SF first; Inter only as a non-Mac fallback                         |
| `emerge.html` 1.25 s overshoot + sheen + infinite pulse                                                         | Q1, Q4, §8.7 | Zen emerge spec                                                         |
| Dense type tokens down to 7–8 px (`4xs`/`5xs` for provider icon overlays, per `index.css` comment)              | I1           | Nothing under 10 px for text (HIG minimum) [S8]; overlays need checking |

---

## 10. Anti-slop list (zen edition)

**Zen clichés, never:** ensō circles, brush or calligraphic fonts, kanji as decoration, washi/rice-paper grain, sand-ripple or stone imagery, bamboo, cherry blossom, a red hanko seal as logo or accent, koi, a "Zen mode" label, ink-wash gradients. Koren: wabi-sabi is almost never representational [S5].

**Generic AI-slop markers, never:** glow halos, purple-to-blue gradients, glassmorphism on content cards, sparkle ✨ icons for AI, pulsing dots, shimmer skeletons, all-caps tracked eyebrow labels, pill badges for every state, cards inside cards, a drop shadow on everything, three or more accent hues, centered hero copy, emoji in UI chrome, decorative blobs, "magic" copy.

**False calm, never:** gray-on-gray text under 4.5:1, burying features in a single "…" menu [S17], hover-only controls with no keyboard or touch path.

---

## 11. Screen review checklist (pass/fail)

1. Count accent placements. Pass if ≤ 3.
2. Count hues outside diff/code views. Pass if neutrals + 1 accent + (alert only when something failed).
3. Count borders on in-flow content. Pass if 0 (pane seams excepted).
4. Count moving things at rest. Pass if ≤ the number of Working glyphs.
5. Count type sizes per pane. Pass if ≤ 4.
6. Every text color ≥ 4.5:1 except decoration and disabled.
7. Every hover-revealed control is reachable by keyboard focus, context menu and tap.
8. One empty region on purpose (Y1).
9. Nothing critical at the window bottom except the composer itself.
10. Would a Mac user ask "why is this like this?" If yes, it isn't inevitable yet.

---

## 12. Not verified / open questions

- **Muji "kore de ii" ("this will do") vs "kore ga ii" ("this is what I want")** is widely attributed to Hara/Muji, but I could not load muji.com's Hara archive (timeout) and searches didn't surface the text. I used only Design Anthology's verified quotes [S4].
- **Tufte page numbers and wording.** "Smallest Effective Difference" as a chapter title at p. 73 is from a table of contents [S23]. The "clutter and confusion" line comes from SAGE and quotation sites, not the book. The _Envisioning Information_ PDF couldn't be rendered here.
- **Things 3 specifics** (exact colors, checkbox style) weren't in the sources I could fetch. I used only the MacStories observations [S32].
- **Apple Notes / Freeform** weren't studied in depth. **Craft**: only secondary characterizations.
- **Chromium/Electron and SF Pro:** whether `-apple-system` in Electron 44 applies SF's optical sizes and HIG tracking automatically is unknown. Settle it by rendering 11/13/22 px text in the app and comparing to the HIG tracking table (or measuring letter-spacing in DevTools).
- **System accent in Electron:** `systemPreferences.getAccentColor()` should give the macOS accent, but I haven't checked it in this repo.
- **Bloomberg** quote is from the search snippet only (the page returned 403).
- My numbers (14/22 reading size, ratio rules, 1.2 s Working rotation, 450–550 ms emerge) are design recommendations to test in the prototype, not sourced facts.

---

## Sources

- [S1] Garr Reynolds, "7 Japanese Aesthetic Principles to Change Your Thinking", Presentation Zen. https://presentationzen.com/blog/7-japanese-aesthetic-principles-to-change-your-thinking
- [S2] Paul Haimes, "Aesthetics in Japan", ch. 1 of _Exploring Japanese Design_ (Ritsumeikan, 2026). https://www.ritsumei.ac.jp/~haimes/japanesedesign/pdfs/ch1_compressed.pdf
- [S3] Rumi Tsuchihashi, "Yohaku no bi: The Beauty of Empty Space", Seattle Japanese Garden, 2016-03-15. https://www.seattlejapanesegarden.org/blog/2016/03/15/yohaku-no-bi-the-beauty-of-empty-space
- [S4] Kenya Hara (as told to Suzy Annetta), "In Praise of Emptiness", Design Anthology, 2019-12-25. https://design-anthology.com/story/kenya-hara-conversation
- [S5] Leonard Koren, _Wabi-Sabi for Artists, Designers, Poets & Philosophers_, excerpt at Lion's Roar. https://www.lionsroar.com/wabi-sabi-for-artists-designers-poets-philosophers/
- [S6] Vitsœ, "Good design" (Dieter Rams' ten principles). https://www.vitsoe.com/gb/about/good-design
- [S7] Jony Ive quotes: Wikiquote https://en.wikiquote.org/wiki/Jonathan_Ive ; MacRumors 2014 https://www.macrumors.com/2014/03/16/jony-ive-interview-design-steve-jobs-future-apple/ ; Inc. https://www.inc.com/abigail-tracy/jony-ive-on-design.html
- [S8] Apple HIG, Typography (macOS built-in text styles, tracking, minimum sizes). https://developer.apple.com/design/human-interface-guidelines/typography
- [S9] Apple HIG, Materials (Liquid Glass). https://developer.apple.com/design/human-interface-guidelines/materials
- [S10] Apple HIG, Color. https://developer.apple.com/design/human-interface-guidelines/color
- [S11] Apple HIG, Motion. https://developer.apple.com/design/human-interface-guidelines/motion
- [S12] Apple HIG, Layout. https://developer.apple.com/design/human-interface-guidelines/layout
- [S13] Apple HIG, Sidebars. https://developer.apple.com/design/human-interface-guidelines/sidebars
- [S14] Apple HIG, Dark Mode. https://developer.apple.com/design/human-interface-guidelines/dark-mode
- [S15] Apple HIG, Accessibility. https://developer.apple.com/design/human-interface-guidelines/accessibility
- [S16] Apple HIG, Designing for macOS (touch guidance added 2026-10-28). https://developer.apple.com/design/human-interface-guidelines/designing-for-macos
- [S17] Apple, WWDC26 session 250 "Principles of great design". https://developer.apple.com/videos/play/wwdc2026/250/
- [S18] Apple, WWDC17 session 802 "Essential Design Principles" (Mike Stern). https://developer.apple.com/videos/play/wwdc2017/802/
- [S19] SwiftUI `Animation.smooth/snappy/bouncy(duration:extraBounce:)`, `Spring.bounce`. https://developer.apple.com/documentation/swiftui/animation/smooth(duration:extrabounce:)
- [S20] Mark Weiser & John Seely Brown, "Designing Calm Technology", Xerox PARC, 1995-12-21. https://calmtech.com/papers/designing-calm-technology
- [S21] Amber Case, "Calm Technology" principles, O'Reilly Radar, 2016-03-21. https://www.oreilly.com/content/principles-calm-technology-we-are-not-bad-at-technology-technology-is-bad-at-us
- [S22] Edward Tufte, "On the Edge, At the Margin: Contours, Surrounds, Frames", 2014-09-13. https://www.edwardtufte.com/notebook/on-the-edge-at-the-margin-contours-surrounds-frames/
- [S23] Tufte, _Visual Explanations_ (1997), ch. "The Smallest Effective Difference"; _Envisioning Information_ (1990), via SAGE entry https://sk.sagepub.com/ency/edvol/embed/newmedia/chpt/tufte-edward (secondary)
- [S24] Jens Oliver Meiert, "1 + 1 = 3: Explaining Busyness and Background Noise on Websites". https://meiert.com/blog/1-1-3-explaining-busyness-and-background-noise-on-websites/
- [S25] Matthew Ström, "UI Density" (2024). https://mattstromawn.com/writing/ui-density
- [S26] Charlie Aufmann & Maxime Heckel, "A calmer interface for a product in motion", Linear, 2026-03-12. https://linear.app/now/behind-the-latest-design-refresh
- [S27] Karri Saarinen et al., "How we redesigned the Linear UI (part II)", 2024-03-28. https://linear.app/now/how-we-redesigned-the-linear-ui
- [S28] Robb Böhnke, "A Linear spin on Liquid Glass", 2025-10-21. https://linear.app/blog/linear-liquid-glass
- [S29] Karri Saarinen, "A design reset (part I)", Linear, 2024-03-27. https://linear.app/now/a-design-reset
- [S30] Charlie Deets, "The strategy behind Dia's design", The Browser Company, 2025-06-17. https://browsercompany.substack.com/p/the-strategy-behind-dias-design
- [S31] Thomas Paul Mann, "A fresh look and feel", Raycast, 2022-07-19. https://www.raycast.com/blog/a-fresh-look-and-feel
- [S32] Ryan Christoffel, "Things 3: Beauty and Delight in a Task Manager", MacStories, 2017. https://www.macstories.net/reviews/things-3-beauty-and-delight-in-a-task-manager/
- [S33] Cultured Code, Things product page (press quotes). https://culturedcode.com/things/
- [S34] Shiny Frog, "Meet Bear Sans, the new (type)face of Bear", 2023-08. https://blog.bear.app/2023/08/learn-about-our-new-custom-font-bear-sans/
- [S35] iA, "Bringing Responsiveness to Apps", 2012-11-05. https://ia.net/topics/bringing-responsiveness-the-app-world
- [S36] iA, "The Web Is All About Typography, Period", 2006-10-19. https://ia.net/topics/the-web-is-all-about-typography-period
- [S37] iA Writer product page. https://ia.net/writer
- [S38] Devon Dundee, "Reeder: A New Approach to Following Feeds", MacStories, 2024. https://www.macstories.net/reviews/reeder-a-new-approach-to-following-feeds/
- [S39] John Voorhees, "Mela: An Elegant and Innovative Recipe and Cooking App", MacStories, 2021. https://www.macstories.net/reviews/mela-an-elegant-and-innovative-recipe-and-cooking-app-for-iphone-ipad-and-mac/
- [S40] Apple Developer, "Behind the Design: Halide Mark II" (2022). https://developer.apple.com/news/?id=x6bv1a36
- [S41] MacStories, "Tot 2.0" review https://www.macstories.net/reviews/tot-2-0-a-thoughtful-extension-of-an-already-elegant-note-taking-app/ ; Macworld Tot Pocket review https://www.macworld.com/article/3531388/tot-pocket-review.html
- [S42] MacStories, "Ivory for Mastodon Review: Tapbots Reborn". https://www.macstories.net/reviews/ivory-for-mastodon-review-tapbots-reborn/
- [S43] MacStories, "Apple's Journal App: Journaling for All?". https://www.macstories.net/reviews/apples-journal-app-journaling-for-all/
- [S44] Teenage Engineering, OP-1 field page https://teenage.engineering/products/op-1 ; Guitar Center listing (encoder color coding, secondary) https://guitarcenter.com/Teenage-Engineering/OP-1-Portable-Synthesizer-1367851260405.gc
- [S45] Adam Wathan & Steve Schoger, "7 Practical Tips for Cheating at Design" ("Use fewer borders"; de-emphasize competitors). https://medium.com/refactoring-ui/7-practical-tips-for-cheating-at-design-40c736799886
- [S46] LogRocket, "UX analysis: Arc, Opera, Edge" (secondary). https://blog.logrocket.com/ux-design/ux-analysis-arc-opera-edge/
- [S47] BusinessWire, "Craft Docs Wins Mac App of the Year for Apple's 2021 App Store Awards". https://www.businesswire.com/news/home/20211202005370/en/
- [S48] Bloomberg, "How Bloomberg Terminal UX designers conceal complexity" (2022; snippet only). https://www.bloomberg.com/company/stories/how-bloomberg-terminal-ux-designers-conceal-complexity

Working files (mine): HIG JSON and extracts in `/private/tmp/claude-501/-Users-connor--t3-scratch-2026-12-09-i-run-t3-nighty-and-5a2c9a56/7b6bbdc7-2194-4138-a9ed-1a376b6d8c4a/scratchpad/zen/dl/`; contrast script `/private/tmp/claude-501/-Users-connor--t3-scratch-2026-12-09-i-run-t3-nighty-and-5a2c9a56/7b6bbdc7-2194-4138-a9ed-1a376b6d8c4a/scratchpad/zen/scripts-zen/contrast.py`.
