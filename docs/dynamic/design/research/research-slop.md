# AI slop: a catalog of visual anti-patterns, and a checklist for scoring mockups

Prepared for **Dynamic** (white-labeled T3 Code, Mac app). Owner's direction: _"zen, Apple-inspired, timeless. No AI slop."_
Date: 2026-12-11. Sources are at the end; claims I could not verify are marked as such.

---

## 0. The short version

- **Slop is design that nobody chose.** In Kosta Canatselis's phrase, "Slop is design with no author." Anthropic calls the cause **distributional convergence**: unguided models return the median of their training data, and that median is "Inter fonts, purple gradients on white backgrounds, and minimal animations."
- **Slop is fluent, not ugly.** It passes review because each piece is "technically correct". Averaged across a market, it "resembles everything and argues for nothing" (Tanya Donska, Built In).
- **There are now two waves.**
  - **Wave 1 (2023–25 defaults):** Tailwind indigo, Inter, shadcn as shipped, glow-on-dark, glassmorphism, bento and feature-card grids, stat banners, emoji, sparkles.
  - **Wave 2 (2025–26, "anti-slop" slop):** the result of telling models to "be distinctive."
    - Cream paper with a high-contrast serif and a terracotta accent.
    - Near-black with one acid-green or vermilion accent.
    - Broadsheet hairlines, tracked ALL-CAPS eyebrows, `01 / 02 / 03` markers, mono micro-labels.
    - Fonts: Instrument Serif, Fraunces, Space Grotesk, Geist.

  Anthropic's own frontend-design skill (v1.1.1) now lists these exact clusters as the commonest tells of a generated page.

- **All three rejected directions match a documented slop family.**

  | Rejected direction                     | Slop family it matches                                                                         |
  | -------------------------------------- | ---------------------------------------------------------------------------------------------- |
  | Luminous dark with amber and teal glow | Wave 1 "dark mode with glowing accents"                                                        |
  | Editorial serif paper                  | Wave 2 cluster 1 (cream + serif) and cluster 3 (broadsheet)                                    |
  | Kinetic volt-lime and ultraviolet      | Wave 2 cluster 2 (near-black + acid accent), plus "neon accents on dark" and "VibeCode purple" |

  **Lesson:** you can't escape slop by picking a bolder look off the menu. What gets past it is **restraint, specificity to the product, and craft in the unglamorous states.**

- **Apple-inspired has its own slop trap: glass and spectacle.** NN/g's critique of Liquid Glass says "the interface is shouting 'look at me' when it should quietly step aside." Apple's own guidance says to use Liquid Glass "sparingly." Its re-introduced design principles (June 2026) say "Simplicity isn't minimalism" and "Don't mistake delight for decoration."

---

## 1. Evidence base

| Source                                                                                                              | What it shows                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Adrian Krebs**, "Show HN submissions tripled and now mostly share the same vibe-coded look," 2026-04-20           | The only quantitative study found. A headless browser read computed styles; each pattern was a deterministic DOM/CSS check, with an estimated 5–10% false positives. Per-pattern rates, from GIGAZINE's summary of 500 sites: gradients 28%, unmodified shadcn 23.5%, centered hero 23.5%, perma-dark with ALL-CAPS labels 20.3%, three or six identical icon cards 20.1%, glass panels 17.1%, trendy fonts (Space Grotesk, Instrument Serif, Geist, Syne, Fraunces) 15.8%, colored top or left card stripe 13%, stat banner 12.2%, purple CTA 10.7%, ALL-CAPS labels 10.5%, numbered 1-2-3 steps 9.4%, pill badge above H1 4.7%, colored shadows 4.3%, emoji in nav 3.8%. _Caveat:_ Krebs's own page reports different tiers and counts (~1,400–1,590 sites) than GIGAZINE (500). The direction is solid; treat exact figures as approximate. |
| **Anthropic**, "Improving frontend design through Skills," 2025-11-12, and the local `frontend-design` skill v1.1.1 | Coins "distributional convergence." The current skill lists five clusters that generated design falls into. (1) Cream `#F4F1EA` with a serif display and terracotta `#D97757`. (2) Near-black with one acid-green or vermilion accent. (3) Broadsheet hairlines with zero radius. (4) The SaaS card kit. (5) "Template chrome": tracked ALL-CAPS eyebrows, `A · B · C` meta strings, `WORD — fragment` labels, `#0B0B0B` near-black, mono data labels, and `→` appended to links. It also flags accenting one word in a headline, and fade-and-slide-up on every section.                                                                                                                                                                                                                                                                      |
| **Impeccable** (pbakaus; 46-rule slop catalog)                                                                      | The most granular catalog. Notable rules: side-tab accent border ("the most recognizable generated-UI tell"), hairline border plus wide shadow, italic serif display headline, hero eyebrow or pill chip, repeated section kickers, `01/02/03` markers, cream or beige palette as a reflexive "tasteful" choice, radius of 24px or more on cards, icon tile above heading, bounce easing, and em-dash overuse.                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **pixelslop** (26 visual checks, severity bands)                                                                    | Includes mono "for tech vibes," decorative sparklines, the hero-metric layout, every button styled as primary, uniform image hover-zoom, and a body paragraph that repeats its heading. Bands: 0–1 clean, 2–3 mild, 4–6 sloppy, 7+ terminal.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| **Jeff Humble**, Fountain Institute, "7 Tells that a UI is AI-Generated"                                            | Neon palettes with five or more accents and no focus, "dark mode glow-up," emoji everywhere, purple gradients, cards in cards, multicolored side tabs, and status dots on everything (a text label "would communicate more").                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Kosta Canatselis**, "Spot the Slop," 2026-07-23                                                                   | Defines slop as "design with no author." Adds the non-visual tells: missing empty, loading and error states ("the model optimizes for a demo"); motion that is either absent or identical everywhere; and everything visible at once, with no progressive disclosure.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **Tanya Donska**, Built In, 2026-11-25                                                                              | AI design "looks good enough." Gradient blobs "say the same thing about every product, so they say nothing about any one." Generic empty states, polite but useless errors.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **NN/g, Kate Kaplan**, "The Proliferation and Problem of the ✨ Sparkles ✨ Icon," 2024-09-20                       | In testing, "no one attributed the concept of 'artificial intelligence' to the icon." Its glitter implies magic, which can "skip too lightly over the risks of AI." The AI marker should be dropped once AI is expected.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **NN/g, Raluca Budiu**, "Liquid Glass Is Cracked, and Usability Suffers in iOS 26," 2025-10-10                      | "Text on top of text creates an illegible mess." "Motion for motion's sake is not usability." "Apple is prioritizing spectacle over usability." This matters directly for Dynamic's "liquid glass emerge."                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **Apple HIG**, Design principles (re-introduced 2026-06-08), and the Liquid Glass docs                              | Principles: Purpose, Agency, Responsibility, Familiarity, Flexibility, Simplicity, Craft, Delight. Key lines: "every element earning its place"; "Stay out of the way"; "Simplicity isn't minimalism"; "Don't mistake delight for decoration." Liquid Glass forms a "functional layer for controls and navigation" that floats above content, and should be used "sparingly."                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Emil Kowalski**, "Great Animations" and "Agents with taste" (aiforui.dev, updated 2026-12-11)                     | Actions repeated hundreds of times a day (his example is Raycast) should not animate at all. Keep UI animations under 300ms. Don't animate from `scale(0)`; start at about 0.95. Use ease-out to enter. Exits can be about 20% faster than entrances.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **Brian Lovin**, via Jim Nielsen's notes, 2023-11-01                                                                | "There is an obsession [right now] with 'bento grids' where every box has a micro interaction." "Every landing page is over-invested in 'What's the micro-interaction, scroll-animation we can add here?'"                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **Taste Skill** (Leonxlnx), per secondary write-ups                                                                 | Bans the beige-and-brass "premium" palette as a default, em dashes, section-number eyebrows in heroes, fake div-built UI chrome, floating blobs, and unreasoned glassmorphism. _Not verified against the repo itself._                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **Tailwind indigo origin**                                                                                          | Commonly traced to Adam Wathan's widely reported August 2025 joke-apology for making Tailwind UI buttons `indigo-500`. _The causal link is plausible but unmeasured; present it as folklore, not fact._                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

---

## 2. The catalog

Each entry gives the pattern, why it reads as slop, and the tasteful alternative in Dynamic's zen, Apple-native register.

### A. Color and surface

| #   | Pattern                                                                                                                                    | Why it reads as slop                                                                                                                                                                            | Zen alternative                                                                                                                                                                                                                                     |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1  | **Purple, indigo or violet as brand color, CTA or gradient** (blue→purple heroes, `indigo-500` buttons)                                    | The single most cited AI fingerprint. It is Tailwind's default, absorbed into training data. Purple CTAs appear on 10.7% of Show HN sites and gradients on 28%. It signals "no one chose this." | Neutral grays carry the UI. One accent used only for "your action or attention." Consider adopting the user's own macOS accent color (Electron exposes the system accent on macOS; verify the API), which is the most Apple-native accent there is. |
| A2  | **Decorative gradients** on backgrounds, buttons, borders, scrims, text                                                                    | A gradient that encodes nothing is atmosphere standing in for hierarchy ("gradient fog").                                                                                                       | Flat, quiet surfaces. Gradients only where they do a job: a scroll-edge fade mask, or a real material sheen supplied by the system.                                                                                                                 |
| A3  | **Glow**: colored, zero-offset or wide-blur shadows on buttons, cards, focus rings, text                                                   | "Dark mode with glowing accents" is the default "cool" generated look, borrowed from gaming, crypto and AI sites. It is also the first rejected direction.                                      | Elevation comes from a neutral, physically plausible shadow, or none. Focus is a crisp system focus ring, not a halo.                                                                                                                               |
| A4  | **Glassmorphism everywhere**: frosted panels, glass cards, blur behind content                                                             | 17% of Show HN sites. Blur with no layering purpose. Text over blurred content fails legibility (NN/g).                                                                                         | Translucency only on chrome that floats above scrolling content (title bar, sidebar vibrancy, popovers), as Apple scopes it. Content surfaces stay opaque. Honor Reduce Transparency.                                                               |
| A5  | **Too many accent hues**: a rainbow of statuses, tabs, tags                                                                                | No color budget, so every hue competes and none means anything (Humble's "multicolored side tabs" and "neon palette").                                                                          | A budget of **one accent plus one alert red**. Everything else is gray-scale weight and position.                                                                                                                                                   |
| A6  | **Status dots on everything**                                                                                                              | Dots are matched to "status" whatever the fit. A text label communicates more.                                                                                                                  | A plain text status, set in secondary gray. Color only for states that need the user (approval, input, failure).                                                                                                                                    |
| A7  | **Neon or electric accents on near-black** (lime, cyan, magenta, ultraviolet)                                                              | Wave 2 cluster 2, and the "cyberpunk by default" cyan-on-dark tell. This was the third rejected direction.                                                                                      | Dark mode is a dimmed sibling of light mode, with the same hierarchy and the same restrained accent, desaturated slightly for dark.                                                                                                                 |
| A8  | **Reflexive "tasteful" surfaces**: cream or beige paper, terracotta or clay accent, beige-and-brass "premium," tinted near-black `#0B0B0B` | Wave 2 cluster 1, and "the default 'tasteful' surface, reached for by reflex" (Impeccable). This was the second rejected direction.                                                             | macOS system neutrals: window background, control background, separator, label and secondary-label grays. They are timeless because they belong to the platform, not a trend.                                                                       |
| A9  | **Low-contrast "elegant" gray text**, especially medium gray on dark, or gray on tinted surfaces                                           | "Barely passing body-text contrast in dark themes" is a Krebs tell. It reads as styled for a screenshot, not for reading.                                                                       | Body text at 4.5:1 or better. Secondary text gets its hierarchy from size and weight first, gray second.                                                                                                                                            |

### B. Typography

| #   | Pattern                                                                                                                 | Why it reads as slop                                                                                                                           | Zen alternative                                                                                                                                                                                                                                                                       |
| --- | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1  | **Inter, Geist or Roboto as an un-chosen default**, or Inter imitating San Francisco                                    | The most-used font in the training data, so it shows no typographic decision was made.                                                         | **For a Mac app, the system font (SF Pro via `-apple-system`) is the timeless, chosen answer**; Apple's own apps use it. T3 already resolves to `-apple-system` first (`apps/web/src/index.css:186`). Keep it, and let SF's optical sizes work. Don't swap it for a fashionable face. |
| B2  | **Trend display faces**: Instrument Serif, Fraunces, Playfair, Syne, Space Grotesk, Clash Display                       | 15.8% of Show HN sites. These are what anti-slop prompts reach for, which makes them Wave 2 slop.                                              | No display face inside the app. If the marketing site ever needs one, pick it for a reason tied to the product and use it in one place.                                                                                                                                               |
| B3  | **The italic-serif accent word** ("Build _beautifully_"), or one word in a color or gradient                            | Named outright by Anthropic's skill and by Krebs ("serif italic for one accent word in an otherwise-Inter hero"). It is a costume of elegance. | Emphasis comes from wording and position, not a typographic trick.                                                                                                                                                                                                                    |
| B4  | **Gradient text** on headings or metrics                                                                                | Decorative, not meaningful. Present in every catalog.                                                                                          | Solid label color.                                                                                                                                                                                                                                                                    |
| B5  | **Oversized bold display headings** inside a product UI                                                                 | Landing-page grammar leaking into a tool. It leaves no room above the fold.                                                                    | App type lives in a tight band: on a ~13px base, a title is about 15–17px semibold, and large titles appear only in empty states and onboarding. Hierarchy comes from weight, not size jumps.                                                                                         |
| B6  | **Uppercase micro-labels with wide tracking everywhere** (eyebrows, kickers, section labels)                            | 10.5% to 20% of Show HN sites. Wave 2 "template chrome." Impeccable calls them "AI editorial scaffolding."                                     | Sentence-case or title-case group headers in secondary gray, at normal tracking, as macOS sidebars do. At most one uppercase label in the whole app, if any.                                                                                                                          |
| B7  | **Monospace as decoration** (timestamps, badges, labels, counters in mono)                                              | "Monospace tech theater": it signals technical without intent. Wave 2 cluster 5.                                                               | Mono only for code, paths, hashes, diffs and terminal output. Numbers that must align use `tabular-nums` in the UI font.                                                                                                                                                              |
| B8  | **A flat or noisy type scale** (many near-identical sizes, or many weights)                                             | No hierarchy, or a hierarchy nobody designed.                                                                                                  | About four sizes and two weights (regular and semibold) for the whole app.                                                                                                                                                                                                            |
| B9  | **Template string chrome**: `A · B · C · D` meta chains, `WORD — fragment` labels, `→` appended to every link or button | Wave 2 cluster 5. These are habits, not information.                                                                                           | Meta lines carry one or two facts. Arrows appear only on controls that navigate.                                                                                                                                                                                                      |
| B10 | **Numbered markers `01 / 02 / 03`** on things that aren't a sequence                                                    | "Use numbers only when the content is truly sequential" (Impeccable; Anthropic skill).                                                         | Number only real sequences, such as plan steps.                                                                                                                                                                                                                                       |

### C. Layout and structure

| #   | Pattern                                                                                                                     | Why it reads as slop                                                                                                                                           | Zen alternative                                                                                                                                        |
| --- | --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| C1  | **Cards in cards**                                                                                                          | The rule "content needs a container" applied recursively, with no sense of visual weight (Humble).                                                             | One level of container at most. Group with spacing and alignment. A tool call inside a message is a row, not a card.                                   |
| C2  | **Card-wrapping everything** ("cardocalypse")                                                                               | Boxes stand in for layout decisions.                                                                                                                           | Lists, rows and whitespace, the way Mail, Notes and Xcode structure dense content.                                                                     |
| C3  | **Identical card grids**: three or six equal tiles, each with icon tile, heading and sentence                               | 20% of Show HN sites. The Tailwind-tutorial feature section.                                                                                                   | A list with real previews, or a single focused view. Vary emphasis by importance.                                                                      |
| C4  | **Bento grids**                                                                                                             | "Every box has a micro interaction" (Lovin). Pages forced into dashboard tiles whatever the content needs. Collapses badly on mobile and breaks reading order. | Structure follows the content's real shape. For a Views library, that is a list or a gallery of actual screenshots of each view, not tiles with icons. |
| C5  | **Stat tiles and hero metrics with fake or vanity numbers** ("98% faster · 12k devs · 4.9★"; "37 mods · 3.2k tokens saved") | The "hero metric layout" is in every catalog. Round, invented numbers are "decoration cosplaying as information."                                              | Show a number only if the user asked for it or will act on it, and make it real (from T3 data). Otherwise none.                                        |
| C6  | **Badges and pills on everything** ("New," "Beta," "Live," "Pro," "AI," counts)                                             | Pills stop meaning anything once everything has one. "Live" badges on things that aren't live.                                                                 | Plain text. A pill only for a state that changes what the user can do, and never more than one per row.                                                |
| C7  | **Repeated icon + label + count rows**                                                                                      | Every row screams equally. Counts nobody acts on are visual noise.                                                                                             | Icons only where they aid scanning, and one icon family. A count appears only when non-zero and actionable (unread, needs approval).                   |
| C8  | **Everything centered**                                                                                                     | 23.5% of Show HN sites. It reads as default and destroys scan lines.                                                                                           | Left-aligned content on a clear grid. Center only one-line empty states.                                                                               |
| C9  | **One radius everywhere**, cards at 24px+ radius, and nested radii that aren't concentric                                   | "Everything becomes the same soft blob." Mismatched inner and outer radii look templated.                                                                      | A radius scale tied to element size, made concentric: inner radius equals outer radius minus padding, the principle Apple's HIG names for harmony.     |
| C10 | **Hairline border plus wide soft shadow on the same element**, or a **side-stripe accent border** on a rounded card         | Two of the most recognizable generated-UI signatures (Impeccable, Krebs at 13%).                                                                               | Pick one edge treatment: a separator, or a soft elevation. No colored stripe.                                                                          |
| C11 | **Everything visible at once** (every control on every item, always)                                                        | No progressive disclosure. Overwhelming, and built for the demo screenshot.                                                                                    | Controls appear on hover, focus or selection (for example the ✕ remove / ★ keep controls).                                                             |
| C12 | **Every button primary**                                                                                                    | No priority.                                                                                                                                                   | One filled primary per region. The rest are plain or bordered.                                                                                         |

### D. Decoration

| #   | Pattern                                                                                                                            | Why it reads as slop                                                                                                         | Zen alternative                                                                                                        |
| --- | ---------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| D1  | **Emoji as icons or decoration** in nav, headings, buttons, empty states                                                           | 3.8% of sites put them in nav; Fountain names "emojis everywhere." It is a shortcut to hierarchy that nobody chose.          | SF Symbols–consistent line icons, or no icon.                                                                          |
| D2  | **Sparkles ✦ ✨ or a magic wand meaning "AI"**                                                                                     | Users don't read it as AI (NN/g). It implies magic and hides risk. In an app that is entirely AI, the marker is meaningless. | No AI marker. Name the action plainly: "Change this view," "Ask agent."                                                |
| D3  | **Background ornaments**: grid or dot patterns, grain or noise, orbs, blobs, aurora, mesh gradients, beams, particles              | "Gradient fog," the blueprint grid, the green-grid AI hero. Each one "says the same thing about every product."              | The background is the window background. Atmosphere comes from proportion, spacing and type.                           |
| D4  | **Gradient, animated or "shine" borders**, conic spinners, rainbow outlines                                                        | "Animated rainbow borders" are on the ban list. They mark a surface as AI without saying anything.                           | Static separators at system opacity.                                                                                   |
| D5  | **Icon tile above a heading** (tinted rounded square holding an icon)                                                              | "The universal AI feature-card template" (Impeccable).                                                                       | An inline icon beside text, or none.                                                                                   |
| D6  | **Fake chrome and floating mockups** (div-drawn traffic lights on code blocks, tilted browser screenshots, hand-drawn SVG mascots) | Fake chrome is banned in Taste v2. The "floating browser hero" explains the product poorly.                                  | The real native title bar only. Code blocks get a language label and a copy button, nothing pretending to be a window. |
| D7  | **Mixed icon sets or stroke weights**                                                                                              | It signals assembled, not designed.                                                                                          | One family, one stroke weight, matched to SF Symbols' weight at the text size.                                         |

### E. Copy

| #   | Pattern                                                                                                                | Why it reads as slop                                       | Zen alternative                                                                                                                             |
| --- | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| E1  | **Cute marketing labels in product chrome** ("✨ AI Magic," "Supercharge," "Let's build something amazing")            | Selling instead of naming. Labels should say what happens. | Verb plus object: "Save as view," "Discard changes," "Keep."                                                                                |
| E2  | **Buzzwords and aphoristic cadence** (empower, unlock, seamless, effortless; "Not X. Y."), and em dashes in UI strings | Instant AI tells (Impeccable, Taste, HN).                  | Plain, specific, short. Commas and periods.                                                                                                 |
| E3  | **Greeting-and-chips empty state** ("Good evening, Connor ✨ What shall we build?" plus four generic suggestion cards) | The AI-app cliché. It replaced real empty-state design.    | An empty state that offers the next real action from the user's context, such as recent projects or an open PR, or simply a ready composer. |
| E4  | **Placeholder and fake content in mockups** (Jane Doe, Acme, lorem, round numbers)                                     | Shows the design was never tested against reality.         | Real T3 data: real repo names, long real thread titles, real diffs.                                                                         |
| E5  | **Vague errors and blame copy** ("Something went wrong")                                                               | Built for the demo, which always has data.                 | Name what failed, why, and the fix.                                                                                                         |

### F. Motion

| #   | Pattern                                                                                    | Why it reads as slop                                                                                        | Zen alternative                                                                                                                                                                    |
| --- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | **Ambient, looping motion**: pulse, ping, shimmer, breathing glow, gradient drift          | "Endlessly looping animations" are banned (Laith). NN/g: "Motion for motion's sake is not usability."       | Stillness is the default. A genuinely running agent may show one restrained activity indicator, which stops the moment the agent stops.                                            |
| F2  | **Bounce, elastic, overshoot easing**, or scaling in from 0                                | "Dated; real objects decelerate." Things "come from nowhere."                                               | Ease-out to enter, start at about 0.95 scale or a small offset, exits about 20% faster.                                                                                            |
| F3  | **Fade-up or stagger on everything**, or animating routine renders                         | Anthropic's skill: fade-and-slide-up on each section "read[s] as AI-generated."                             | Motion only answers a user action or marks a real change. Routine renders (messages streaming, rows loading) appear without choreography.                                          |
| F4  | **Animating high-frequency actions** (command palette, thread switching, tab switching)    | Kowalski: animating something used hundreds of times a day makes it "feel slow, delayed, and disconnected." | Instant.                                                                                                                                                                           |
| F5  | **Slow durations** (more than 300ms for UI) and **one signature effect reused everywhere** | Spectacle, not feedback.                                                                                    | 100–250ms for UI. The single signature moment ("liquid glass emerge") is reserved only for items an agent adds, is interruptible, and degrades to a crossfade under Reduce Motion. |
| F6  | **Hover zoom, tilt or glow on cards and images**                                           | "Uniform image hover-zoom" and image hover transforms are generated-UI signatures.                          | A hover state is a subtle background change, nothing more.                                                                                                                         |

### G. Designed for a screenshot, not for use

| #   | Pattern                                                                                                          | Why it reads as slop                                                        | Zen alternative                                                                                               |
| --- | ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| G1  | **Only the happy path is designed**                                                                              | "The model optimizes for a demo" (Canatselis).                              | Design the empty, loading, error, long-text, 40-thread and narrow-window states before calling anything done. |
| G2  | **Landing-page grammar inside the app** (hero, centered headline, feature grid, dashboard with a donut chart)    | Interchangeable "standard dashboard" (Donska).                              | The app's job (threads, diffs, approvals) shapes the layout.                                                  |
| G3  | **Decorative data**: sparklines, rings and charts that encode nothing                                            | "Sophistication theater."                                                   | Data appears only when it answers a question the user has.                                                    |
| G4  | **No accessibility floor** (no visible focus, tiny targets, no reduced-motion or reduced-transparency fallbacks) | Craft that only exists at one zoom level, in one theme, for one screenshot. | The system focus ring, targets of 24px or more, and both Reduce Motion and Reduce Transparency respected.     |

---

## 3. Where Dynamic is specifically at risk

**Verified in code.** T3's sidebar status pills already use six default Tailwind hues: amber (Pending Approval), **indigo** (Awaiting Input), sky (Working), red (Failed), **violet** (Plan Ready) and emerald (Completed). Working and Connecting also `pulse` (`apps/web/src/components/Sidebar.logic.ts:1271–1385`). As shipped, that fails A1, A5, A6 and F1. Zen version:

- Status as secondary-gray text.
- The single accent only on "needs you" states (Approval, Input, Plan Ready).
- Red only for Failed.
- Completed shown by unread weight, not by color.
- Working gets one quiet, static or very slow indicator.

**The `liquid glass emerge` signature.** This is the highest-risk element, because it sits exactly where NN/g says Apple went wrong. Use it for a moment, not as a material:

- Agent-added items only.
- At most about 400ms, interruptible.
- Settles into an opaque native surface; no lingering refraction.
- Never puts text over blurred text.
- Crossfade under Reduce Motion; opaque under Reduce Transparency.

**The ✕ remove / ★ keep controls.**

- Show them only on hover, focus or selection, never at rest on every item (C11).
- Use monochrome glyphs.
- ★ must not drift into ✦ sparkle territory (D2).

**The pending bar ("3 changes · Save as view · Discard").**

- Risk: it becomes a floating glass pill with a gradient border and a pulsing dot.
- Zen version: a plain, native-feeling bar with one primary ("Save as view") and one plain ("Discard"). No glow, no count badge, no animation beyond appearing.

**The Views library.**

- Risk: a bento grid of icon tiles with fake stats ("12 mods · used 34×").
- Zen version: a list or gallery showing an actual thumbnail of each view, its name, and its date.

**The composer.**

- Risk: the "AI input" glowing gradient ring, a sparkle send button, "Ask anything ✨" placeholder text, and NEW/PRO/FAST pills in the model picker.
- Zen version: a plain field with a quiet border, a system focus ring, and a model picker in plain text.

**The message list.**

- Risk: tool-call rows as cards in cards, code blocks with fake traffic lights, and gradient-orb assistant avatars.
- Zen version: rows, a language label, and no avatar.

---

## 4. The slop checklist (pass/fail)

**How to score.** Mark each item **PASS** or **FAIL** against the mockup, in both light and dark mode. Items marked **[HARD]** are an automatic reject on their own. Otherwise, count the FAILs:

| FAILs | Verdict       |
| ----- | ------------- |
| 0     | Ship-quality  |
| 1–2   | Revise        |
| 3–5   | Slop-adjacent |
| 6+    | Slop          |

These bands are stricter than pixelslop's (0–1, 2–3, 4–6, 7+) on purpose.

### Color and surface

1. **[HARD]** No purple, indigo or violet (about 240–290° hue) used as accent, CTA, status or brand color, and no blue→purple gradient anywhere.
2. **[HARD]** No decorative gradient on any background, button, border or text. Functional fades, such as scroll-edge masks, are allowed.
3. **[HARD]** No colored glow: no colored or zero-offset wide-blur shadow, text glow, or haloed focus ring.
4. Translucency or blur appears only on chrome floating above scrolling content (title bar, sidebar, popovers). Content surfaces are opaque, and no text sits over blurred text.
5. At most one accent hue plus one alert red is visible on any screen. Everything else is neutral.
6. Status is a text label. Color is reserved for states that need the user, and no colored dot appears where text alone would do.
7. No neon or electric accent (lime, cyan, magenta, ultraviolet) on a dark surface.
8. Neutrals are platform-derived. No cream or beige "paper," terracotta or clay accent, beige-and-brass palette, or tinted near-black `#0B0B0B`–`#111` used as a look.
9. Dark mode is a sibling of light mode with the same hierarchy. It doesn't need glows or light effects to look finished.
10. All body text is at least 4.5:1. No medium-gray-on-dark body copy, and no gray text on colored surfaces.

### Typography

11. The UI font is the system font (SF Pro) or a face chosen with a written, product-specific reason. Not Inter, Geist or Roboto by default.
12. **[HARD]** No trend display faces (Instrument Serif, Fraunces, Playfair, Syne, Space Grotesk, Clash Display) anywhere in the app.
13. **[HARD]** No single accented word in a heading (italic serif, color, weight or gradient), and no gradient text anywhere.
14. No in-app heading exceeds about 1.5–2× body size, except in a one-time empty or onboarding state.
15. No tracked ALL-CAPS eyebrows or kicker labels above headings. Group headers are sentence or title case at normal tracking.
16. Monospace appears only on code, paths, hashes, diffs and terminal output, never on labels, badges, timestamps or counters.
17. The screen uses no more than about four type sizes and two weights.
18. No template string habits: no `A · B · C · D` meta chains of more than two items, no `WORD — fragment` labels, no `→` on non-navigating controls, and no `01/02/03` markers on non-sequences.

### Layout and structure

19. **[HARD]** No container with a border or shadow sits inside another container with a border or shadow.
20. Grouping is done with spacing and alignment. Messages, tool calls and list items are rows, not individual cards.
21. **[HARD]** No grid of equal tiles each holding icon, heading and sentence, and no bento layout.
22. **[HARD]** No stat tiles or big-number metrics unless the number is real, user-relevant, and something the user acts on.
23. No more than one pill or badge per row. No "New," "Beta," "Live," "Pro" or "AI" pills on stable features.
24. List rows don't all carry icon, label and count. Counts appear only when non-zero and actionable.
25. Content is left-aligned on a clear grid. Centering is limited to one-line empty states.
26. Corner radii follow a size-based scale and nest concentrically (inner radius = outer − padding). No card radius of 20px or more.
27. No element combines a hairline border with a wide soft shadow, and nothing has a colored stripe on one side.
28. Secondary per-item controls (for example ✕ remove / ★ keep) appear on hover, focus or selection, not at rest on every item.
29. Each region has exactly one filled primary button.

### Decoration

30. **[HARD]** No emoji anywhere in chrome: nav, headings, buttons, labels, placeholders, empty states.
31. **[HARD]** No sparkle, magic-wand or star-burst glyph standing for AI, and no "AI" label in an app where everything is AI.
32. **[HARD]** No background ornament: grid, dots, grain or noise, orbs, blobs, aurora, mesh, beams, particles.
33. No gradient, animated, shimmering or rainbow borders, and no conic "loading" outlines.
34. No icon tiles (tinted rounded squares holding an icon) above headings or in list rows.
35. No fake window chrome (traffic lights on code blocks), no floating or tilted mockups, and no hand-drawn mascot SVGs.
36. All icons come from one family at one stroke weight, matched to SF Symbols at the adjacent text size.

### Copy

37. Every label names an action or object (verb + object). No selling words: magic, supercharge, unlock, seamless, effortless, next-gen.
38. No em dashes, aphoristic "Not X. Y." lines, or exclamation marks in UI strings.
39. Empty states offer the next real action from the user's context. No greeting-plus-generic-suggestion-chips pattern.
40. The mockup uses real content: real repo and thread names, a long title that truncates, real diffs. No Jane Doe, Acme, lorem or round fake numbers.
41. Error states name what failed and the fix. No "Something went wrong."

### Motion

42. **[HARD]** Nothing pulses, pings, shimmers, breathes or loops at rest. At most one restrained activity indicator, shown only while an agent is actually running.
43. No bounce, elastic or overshoot easing, and nothing scales in from 0.
44. Routine renders (messages, rows, panels) and high-frequency actions (command palette, thread or tab switching) are not animated.
45. UI transitions last 250ms or less. The signature "liquid glass emerge" is used only for agent-added items, lasts about 400ms or less, is interruptible, and falls back to a crossfade under Reduce Motion.
46. No hover zoom, tilt or glow on cards, images or rows. Hover is a subtle background change.

### Designed for use, not for a screenshot

47. The review set includes empty, loading, error, long-text, many-threads (40+) and narrow-window states, in both light and dark mode.
48. No landing-page grammar inside the app: no hero, no centered big headline, no feature grid, no decorative dashboard or donut chart.
49. No decorative data (sparklines, rings or charts that encode nothing the user needs).
50. Accessibility floor: a visible system focus ring, hit targets of 24px or more, and both Reduce Motion and Reduce Transparency respected.

---

## 5. What passing looks like (the positive spec, in one breath)

Native macOS structure and system neutrals. SF Pro in four sizes and two weights. One accent, ideally the user's own system accent, spent only on "this needs you" and the primary action. Rows, not cards. Separators, not boxes. Controls that appear when needed and get out of the way. Plain verb-plus-object labels. Stillness by default, with motion only as an answer to an action, plus one signature moment that belongs to the product's actual feature (an agent adding something), executed in under half a second and then gone. Every state designed, real data in every mockup. In Apple's words: _"every element earning its place,"_ and _"Don't mistake delight for decoration."_

---

## Sources

- Adrian Krebs, _Show HN submissions tripled and now mostly share the same vibe-coded look_ (2026-04-20): https://www.adriankrebs.ch/blog/design-slop/
- GIGAZINE summary of Krebs (2026-04-23): https://www.gigazine.net/gsc_news/en/20260423-design-slop
- Anthropic, _Improving frontend design through Skills_ (2025-11-12): https://claude.com/blog/improving-frontend-design-through-skills
- Anthropic cookbook, _Prompting for frontend aesthetics_: https://platform.claude.com/cookbook/coding-prompting-for-frontend-aesthetics
- Anthropic `frontend-design` skill v1.1.1 (local copy): /Users/connor/.claude/plugins/marketplaces/claude-plugins-official/plugins/frontend-design/skills/frontend-design/SKILL.md
- Impeccable slop catalog (pbakaus): https://924b8765.impeccable-2rv.pages.dev/slop and https://cdn.jsdelivr.net/npm/impeccable@2.3.2/README.md
- pixelslop pattern catalog: https://cdn.jsdelivr.net/npm/pixelslop@0.3.8/dist/skill/resources/ai-slop-patterns.md
- wystack agent-kit anti-patterns: https://cdn.jsdelivr.net/npm/@wystack/agent-kit@0.12.0/wystack-agent-kit/references/anti-patterns.md
- Laith0003 ux-skill, _Anti AI slop ban list_: https://github.com/Laith0003/ux-skill/wiki/Anti-AI-slop-ban-list
- Jeff Humble, _7 Tells that a UI is AI-Generated_ (Fountain Institute): https://pages.thefountaininstitute.com/posts/7-tells-that-a-ui-is-ai-generated
- Kosta Canatselis, _Spot the Slop_ (2026-07-23): https://world.hey.com/kostac/spot-the-slop-a-ui-designer-s-guide-to-fixing-ai-defaults-4c448c9c
- 925Studios, _AI Slop Fonts and Gradients_: https://www.925studios.co/blog/ai-slop-design-tells
- Tanya Donska, _The Problem With AI Design Is That It Looks Good Enough_ (Built In, 2026-11-25): https://builtin.com/articles/ai-design-slop-era
- Noqta, _Escaping AI Slop_ (2026-06-04): https://noqta.tn/en/blog/ai-design-slop-overused-ui-patterns-fix-2026
- AI Smells, design smells: https://aismells.pages.dev/design-smells.html
- Kate Kaplan, NN/g, _The ✨ Sparkles ✨ Icon_ (2024-09-20): https://www.nngroup.com/articles/ai-sparkles-icon-problem/
- Raluca Budiu, NN/g, _Liquid Glass Is Cracked_ (2025-10-10): https://www.nngroup.com/articles/liquid-glass/
- Apple HIG, _Design principles_ (re-introduced 2026-06-08): https://developer.apple.com/design/human-interface-guidelines/design-principles
- Apple, Liquid Glass overview: https://developer.apple.com/documentation/technologyoverviews/liquid-glass
- Emil Kowalski, _Great Animations_: https://www.hackdesign.org/lessons/great-animations/ ; _Agents with taste_: https://aiforui.dev/agents-with-taste
- Brian Lovin quoted in Jim Nielsen's notes (2023-11-01): https://notes.jim-nielsen.com/n/2023-11-01-2005/
- Taste Skill (Leonxlnx): https://github.com/leonxlnx/taste-skill (ban list from secondary write-ups, not verified against the repo)
- HN thread on spotting vibe-coded sites: https://news.ycombinator.com/item?id=49290499
- Tailwind indigo origin (secondary): https://dev.to/alanwest/why-every-ai-built-website-looks-the-same-blame-tailwinds-indigo-500-3h2p
- Grid-glow hero commentary: https://www.framer.com/community/posts/AatqTvRiuEmeERyAVHa8sr/ and https://www.setproduct.com/blog/complete-guide-to-blueprint-grid-design
- AI chat UI convergence: https://builtin.com/artificial-intelligence/ai-minimalist-design
