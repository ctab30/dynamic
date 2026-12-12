import type { DynamicContribution, DynamicModState, DynamicModStatus } from "@t3tools/contracts";
import { THEME_CSS_HOOKS } from "../themeCss.ts";
import {
  DYNAMIC_ANCHOR_HOOKS,
  DYNAMIC_ENGINE_VERSION,
  DYNAMIC_OVERRIDES,
  DYNAMIC_SLOTS,
} from "./catalog.ts";
import { HOST_MANIFEST, HOST_TYPES } from "./hostManifest.generated.ts";

/**
 * What `ui_guide` returns (docs/dynamic/ENGINE_SPEC.md §7.2). The text is model-facing and stays
 * English. `overview` stays under 6 KB; the long material sits behind the other topics.
 */

/** @public */
export const DYNAMIC_GUIDE_TOPICS = [
  "overview",
  "api",
  "slots",
  "overrides",
  "anchors",
  "examples",
  "internals",
  "mods",
] as const;
export type DynamicGuideTopic = (typeof DYNAMIC_GUIDE_TOPICS)[number];

/** A live mod as the guide lists it. */
export interface DynamicGuideLiveMod {
  readonly id: string;
  readonly name: string;
  readonly revision: number;
  readonly state: DynamicModState;
  readonly status: DynamicModStatus;
}

/** A library mod as the `mods` topic lists it. */
export interface DynamicGuideLibraryMod {
  readonly id: string;
  readonly name: string;
  readonly headRevision: number;
  readonly status: DynamicModStatus;
  readonly disabled: boolean;
  readonly inViews: ReadonlyArray<string>;
}

export interface DynamicGuideInput {
  readonly topic?: DynamicGuideTopic | undefined;
  /** `internals`: a path or export name to search for. */
  readonly query?: string | undefined;
  readonly live?: ReadonlyArray<DynamicGuideLiveMod>;
  readonly library?: ReadonlyArray<DynamicGuideLibraryMod>;
}

/** The `ui_mod_apply` arguments of a worked example, exactly as an agent would send them. */
export interface DynamicGuideExample {
  readonly title: string;
  readonly shows: string;
  readonly apply: {
    readonly id: string;
    readonly name: string;
    readonly description: string;
    readonly contributes: ReadonlyArray<DynamicContribution>;
    readonly files: Readonly<Record<string, string>>;
  };
}

const lines = (...parts: ReadonlyArray<string | ReadonlyArray<string>>) => parts.flat().join("\n");

// ── Examples (apps/web/src/dynamic/examples.browser.test.tsx compiles and mounts each) ──

const RUNNING_CARD: DynamicGuideExample = {
  title: "Sidebar footer card",
  shows: "a slot, a host data hook, an action, @dynamic/ui and mod.css",
  apply: {
    id: "running-card",
    name: "Running threads",
    description: "Shows how many threads are running and opens the first one.",
    contributes: [{ kind: "slot", slot: "sidebar.footer", export: "RunningCard" }],
    files: {
      "mod.tsx": lines(
        'import { actions, useThreadSummaries } from "@dynamic/host";',
        'import { Pill } from "@dynamic/ui/glass";',
        "",
        "export function RunningCard() {",
        '  const running = useThreadSummaries({ scope: "running" });',
        "  const first = running[0];",
        "  return (",
        "    <button",
        '      type="button"',
        '      className="running-card"',
        "      disabled={first === undefined}",
        "      onClick={() => first && actions.openThread(first.ref)}",
        "    >",
        '      <span className="running-card-label">Running</span>',
        "      <Pill>{running.length}</Pill>",
        "    </button>",
        "  );",
        "}",
        "",
      ),
      "mod.css": lines(
        ".running-card {",
        "  display: flex;",
        "  width: 100%;",
        "  align-items: center;",
        "  justify-content: space-between;",
        "  gap: 8px;",
        "  padding: 6px 10px;",
        "  border: 1px solid var(--border);",
        "  border-radius: 12px;",
        "  background: var(--card);",
        "  color: var(--foreground);",
        "  font-size: 12px;",
        "}",
        ".running-card:disabled { opacity: 0.6; }",
        ".running-card-label { color: var(--muted-foreground); }",
        "",
      ),
    },
  },
};

const PULSE_PANEL: DynamicGuideExample = {
  title: "Right-panel dashboard",
  shows: "a panel, server-backed state, @dynamic/ui and an icon",
  apply: {
    id: "pulse",
    name: "Pulse",
    description: "A right-panel dashboard of running threads and threads waiting on the user.",
    contributes: [
      { kind: "panel", id: "pulse", title: "Pulse", icon: "Activity", export: "PulsePanel" },
    ],
    files: {
      "mod.tsx": lines(
        'import { actions, useModState, useThreadSummaries } from "@dynamic/host";',
        'import { Button } from "@dynamic/ui/button";',
        'import { Glass, Stat } from "@dynamic/ui/glass";',
        'import { Switch } from "@dynamic/ui/switch";',
        "",
        'const WAITING = new Set(["pending_approval", "awaiting_input", "plan_ready"]);',
        "",
        "export function PulsePanel() {",
        '  const threads = useThreadSummaries({ scope: "all" });',
        '  const [waitingOnly, setWaitingOnly] = useModState("waitingOnly", false);',
        '  const running = threads.filter((thread) => thread.status === "working");',
        "  const waiting = threads.filter((thread) => WAITING.has(thread.status));",
        "  const shown = waitingOnly ? waiting : [...waiting, ...running];",
        "  return (",
        '    <div className="pulse-panel">',
        '      <Glass className="pulse-stats">',
        '        <Stat label="Running" value={running.length} />',
        '        <Stat label="Waiting on you" value={waiting.length} />',
        "      </Glass>",
        '      <label className="pulse-filter">',
        "        <Switch checked={waitingOnly} onCheckedChange={(checked) => setWaitingOnly(checked)} />",
        "        Waiting only",
        "      </label>",
        "      {shown.length === 0 ? (",
        '        <p className="pulse-empty">Nothing needs you.</p>',
        "      ) : (",
        '        <ul className="pulse-list">',
        "          {shown.slice(0, 20).map((thread) => (",
        "            <li key={thread.ref.threadId}>",
        "              <Button",
        '                variant="ghost"',
        '                size="sm"',
        '                className="pulse-row"',
        "                onClick={() => actions.openThread(thread.ref)}",
        "              >",
        "                {thread.title}",
        "              </Button>",
        "            </li>",
        "          ))}",
        "        </ul>",
        "      )}",
        "    </div>",
        "  );",
        "}",
        "",
      ),
      "mod.css": lines(
        ".pulse-panel { display: flex; flex-direction: column; gap: 12px; padding: 12px; }",
        ".pulse-stats { display: flex; gap: 24px; padding: 12px 16px; }",
        ".pulse-filter { display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--muted-foreground); }",
        ".pulse-list { display: flex; flex-direction: column; gap: 2px; margin: 0; padding: 0; list-style: none; }",
        ".pulse-row { width: 100%; justify-content: flex-start; }",
        ".pulse-empty { margin: 0; font-size: 12px; color: var(--muted-foreground); }",
        "",
      ),
    },
  },
};

const TIDY_HEADER: DynamicGuideExample = {
  title: "CSS plus a props override",
  shows: "a props override that adds a class, styled from mod.css",
  apply: {
    id: "tidy-header",
    name: "Tidy page headers",
    description: "Gives workspace page headers a hairline border and a faint accent wash.",
    contributes: [
      { kind: "override", target: "workspace.pageHeader", mode: "props", export: "withTidyClass" },
    ],
    files: {
      "mod.tsx": lines(
        "export function withTidyClass<P extends { className?: string }>(props: P): P {",
        '  return { ...props, className: [props.className, "tidy-header"].filter(Boolean).join(" ") };',
        "}",
        "",
      ),
      "mod.css": lines(
        ".tidy-header {",
        "  border-bottom: 1px solid var(--border);",
        "  background: color-mix(in srgb, var(--background) 94%, var(--primary));",
        "}",
        "",
      ),
    },
  },
};

/** @public */
export const DYNAMIC_GUIDE_EXAMPLES: ReadonlyArray<DynamicGuideExample> = [
  RUNNING_CARD,
  PULSE_PANEL,
  TIDY_HEADER,
];

// ── Shared fragments ─────────────────────────────────────────────────────────────

const INTRO = lines(
  `Dynamic mods (engine ${DYNAMIC_ENGINE_VERSION}): TSX, CSS and behavior that load live into this app's own running interface with full access. Use them only when the user asks to change, add or remove something in this app. Never edit repo files to change this app's interface. Colors and fonts only: t3_theme_set.`,
);

const RULES = lines(
  "Rules",
  "- One mod per visible change. The same `id` updates it, so iterate on it instead of making new ones.",
  "- Call ui_inspect first. Lasting UI goes in a flow slot or a panel. app.overlay is transient only. No position:fixed in a flow slot. Topic `slots`.",
  "- Prefer a slot, then an override in `before`, `after` or `props`, then an anchor, then `wrap` or `replace` (those remount the target).",
  "- `mod.tsx` is the entry. Export named functions; each `contributes[].export` names one. Put styles in `mod.css`. At most 12 files and 256 KB.",
  "- Imports: `react`, `@dynamic/host`, `@dynamic/ui/<name>`, `@dynamic/icons` (lucide names), `@effect/atom-react`, and your own `./files`. Nothing else resolves. `@dynamic/app/<path>` reaches app internals that break when the app updates: last resort (topic internals).",
  "- Style with `@dynamic/ui` components and theme variables (`var(--background)`, `--foreground`, `--muted-foreground`, `--card`, `--border`, `--primary`, `--accent`), never fixed colors. Prefix every class with the mod id and define it in `mod.css`: Tailwind classes the app does not already use have no CSS.",
  "- Never loop an animation (no `infinite`). Use `Emerge` or `motion` from `@dynamic/host` for entrances.",
  "- Write interface text in the user's language.",
  "- A change appears as unsaved: the user keeps it with ★ or removes it with ✕. Do not save or switch views unless asked.",
);

const AFTER_APPLY = lines(
  "Reading the result",
  "- `ok: false`: nothing changed. `compile.diagnostics` have code frames and hints. Fix them and apply again with the same id.",
  "- `mount.status`: `mounted` is done; `partial` means a contribution is not on the user's screen (`next` says where it shows); `errors` lists runtime errors mapped to your file and line; `no_client` or `timeout`: check later with ui_mod_status.",
  "- Fix small mistakes with `edits: [{file, find, replace}]` (applied to the latest revision) instead of resending every file. `find` must match exactly once.",
  "- `unstyledClasses` have no CSS: define them in `mod.css`. `css.unmatchedSelectors` matched nothing on screen.",
  "- `mount.collisions` or `layoutWarnings`: the mod overlaps or is clipped. Fix with the same id. ui_inspect `layout` has the live rects.",
);

const CONTRIBUTIONS = lines(
  "Contributions (`contributes` entries) and what each export receives",
  '- `{kind:"slot", slot, export, order?}`: component, props `{slot, context: {threadRef?, isDraft?}}`.',
  '- `{kind:"override", target, mode, export, order?}`: `before`/`after` render a component with the target\'s props beside it; `props` is `(props) => props`; `wrap`/`replace` get the props plus `Original` (`replace` does not render it).',
  '- `{kind:"anchor", selector, placement: "prepend"|"append"|"before"|"after", export, limit?}`: component, no props, mounted at each match (limit 50).',
  '- `{kind:"panel", id, title, icon?, export, openOnAdd?}`: a right-panel tab; component, props `{panelId}`. `icon` is a lucide name.',
  '- `{kind:"page", id, title, icon?, nav?: "sidebar"|"none", export}`: a page at /m/<modId>/<id>; props `{pageId, path}`.',
  '- `{kind:"command", id, title, keywords?, export}`: a palette command, `(host) => void`.',
  '- `{kind:"effect", export}`: `setup(host)` runs on load and may return a disposer. Timers, `listen` and `on` are cleaned up for you.',
  '- `{kind:"settings", export}`: component shown on the mod\'s page in Settings, Mods; props `{modId}`.',
  "- CSS alone needs no contribution: `mod.css` loads with the mod.",
);

const slotLine = (slot: (typeof DYNAMIC_SLOTS)[number]) =>
  `- ${slot.id}${slot.context.length > 0 ? ` {${slot.context.join(", ")}}` : ""}${slot.chatOnly ? " (thread pages only)" : ""}: ${slot.description}`;

const overrideLine = (override: (typeof DYNAMIC_OVERRIDES)[number]) =>
  `- ${override.id} (${override.modes.length === 5 ? "all modes" : override.modes.join(", ")}${override.hotPath ? "; hot path" : ""}): ${override.description}`;

const SLOTS = lines("Slots", DYNAMIC_SLOTS.map(slotLine));
const OVERRIDES = lines("Override targets", DYNAMIC_OVERRIDES.map(overrideLine));
const SELECTORS = lines(
  "Stable selectors for anchors and CSS (other class names change between releases)",
  [...DYNAMIC_ANCHOR_HOOKS, ...THEME_CSS_HOOKS].map((hook) => `- ${hook.selector}: ${hook.styles}`),
);

const liveLine = (mod: DynamicGuideLiveMod) =>
  `- ${mod.id} "${mod.name}" r${mod.revision}, ${mod.state}${mod.status === "ok" ? "" : `, ${mod.status}`}`;

const TOPICS_LINE =
  "More: ui_guide with topic `api` (host types, @dynamic/ui exports), `examples` (3 working mods), `slots`, `overrides`, `anchors`, `mods` (library and error fixing), `internals` (with `query`).";

/** Keeps the overview under its 6 KB budget whatever the live set holds. */
const OVERVIEW_BUDGET_BYTES = 6 * 1024;

function overview(live: ReadonlyArray<DynamicGuideLiveMod>): string {
  const head = lines(
    INTRO,
    "",
    RULES,
    "",
    CONTRIBUTIONS,
    "",
    AFTER_APPLY,
    "",
    SLOTS,
    "",
    OVERRIDES,
  );
  const tail = TOPICS_LINE;
  const selectors = lines(
    "Stable selectors (topic `anchors` lists all of them)",
    DYNAMIC_ANCHOR_HOOKS.map((hook) => `- ${hook.selector}: ${hook.styles}`),
  );
  const bytes = (text: string) => new TextEncoder().encode(text).length;
  const fixed = lines(head, "", selectors, "", "Live mods", "", tail);
  const shown: Array<string> = [];
  let used = bytes(fixed);
  for (const mod of live) {
    const line = liveLine(mod);
    const more = `- and ${live.length - shown.length} more; ui_mod_status lists them`;
    if (used + bytes(line) + 1 + bytes(more) + 1 > OVERVIEW_BUDGET_BYTES) {
      shown.push(more);
      break;
    }
    shown.push(line);
    used += bytes(line) + 1;
  }
  return lines(
    head,
    "",
    selectors,
    "",
    "Live mods",
    shown.length > 0 ? shown : ["- none"],
    "",
    tail,
  );
}

// ── Topics ───────────────────────────────────────────────────────────────────────

const UI_MODULE_PREFIX = "@dynamic/ui/";
const APP_MODULE_PREFIX = "@dynamic/app/";

function api(): string {
  const ui = Object.entries(HOST_MANIFEST.modules)
    .filter(([specifier]) => specifier.startsWith(UI_MODULE_PREFIX))
    .map(([specifier, names]) => `- ${specifier}: ${names.join(", ")}`);
  const icons = HOST_MANIFEST.modules["@dynamic/icons"]?.length ?? 0;
  return lines(
    "@dynamic/host types. Effects and commands receive every export as `host`.",
    "Data hooks need `threads.read` or `projects.read`, navigation needs `navigate`, `useModState` needs `storage`; `sendMessage` and `newThread` ask the user first. These are granted by default except where noted.",
    "",
    HOST_TYPES.trim(),
    "",
    "@dynamic/ui: the app's own components. Use them before writing your own controls.",
    "- @dynamic/ui/glass (Glass, Pill, Stat) is the frosted surface for mod cards.",
    "- Button takes `variant` (default, outline, ghost, glass, destructive, link) and `size` (xs, sm, default, lg, icon, icon-sm).",
    ui,
    "",
    `@dynamic/icons: ${icons} lucide icons by PascalCase name, such as \`import { Activity, Bell } from "@dynamic/icons"\`. An unknown name fails the compile with suggestions.`,
    "react, react/jsx-runtime and react-dom are the app's own React. @effect/atom-react is the app's copy, bound to its atom registry.",
  );
}

function slots(): string {
  return lines(
    "Slots render your component at fixed places. Each contribution gets `{slot, context}`; `context.threadRef` is `{environmentId, threadId}` where listed. With no contribution a slot renders nothing.",
    "`order` (-1000 to 1000) sorts contributions in one slot. Slots marked thread pages only mount when a thread is open; ui_mod_apply then reports `partial` with `not-on-screen` on other routes.",
    "Placement: call ui_inspect and skip a slot whose `occupants` is already full or whose `available` is smaller than the thing you are adding.",
    "Flow slots (sidebar.top, sidebar.footer, sidebar.nav, chat.banner, composer.above, chat.header.trailing, thread.row.trailing) participate in the page. Do not use position:fixed inside them.",
    "app.overlay floats over everything. Use it for a popover that goes away. A to-do list, a counter, or anything the user keeps belongs in sidebar.footer or a panel.",
    'A panel (`kind: "panel"`) gets its own right-panel tab and cannot cover the composer. Prefer it when the content is taller than a sidebar card.',
    "",
    DYNAMIC_SLOTS.map(slotLine),
    "",
    'Example: `contributes: [{kind: "slot", slot: "chat.header.trailing", export: "Timer"}]` with `export function Timer({ context }) { const thread = useThread(context.threadRef ?? null); … }`.',
  );
}

function overrides(): string {
  return lines(
    "Overrides change a component everywhere it renders. Modes, from safest:",
    "- `before` / `after`: render your component beside the target with the target's props. The target never remounts.",
    "- `props`: `export function mapProps(props) { return { ...props, className: … }; }`. Pure and cheap: it runs on every render. If it throws, the original props are used.",
    '- `wrap`: `export function Framed({ Original, ...props }) { return <div className="x-frame"><Original {...props} /></div>; }`. Adding or removing a wrap remounts the target, so focus and scroll reset.',
    "- `replace`: same props, but you do not render `Original`. Last resort; the user loses the stock behavior.",
    "Wraps chain in mod order. A crashing `wrap` or `replace` falls back to the stock component.",
    "",
    DYNAMIC_OVERRIDES.map(overrideLine),
  );
}

function anchors(): string {
  return lines(
    "Anchors mount your component at every element a CSS selector matches, also on elements that appear later. Use them when no slot or override fits.",
    "`placement`: `prepend` or `append` inside the element, `before` or `after` beside it. `limit` caps the matches (default and maximum 50).",
    "A selector not listed below compiles with warning W_UNSTABLE_SELECTOR: it may break when the app updates. A selector that matches nothing reports `selector-no-match`.",
    "The same selectors are the safe hooks for `mod.css`.",
    "",
    SELECTORS,
  );
}

function examples(): string {
  return lines(
    "Three mods that compile and mount as written. Each block is the ui_mod_apply arguments.",
    DYNAMIC_GUIDE_EXAMPLES.map((example) =>
      lines(
        "",
        `## ${example.title}: ${example.shows}`,
        JSON.stringify(
          {
            id: example.apply.id,
            name: example.apply.name,
            description: example.apply.description,
            contributes: example.apply.contributes,
          },
          null,
          2,
        ),
        Object.entries(example.apply.files).map(([path, text]) =>
          lines(`--- files["${path}"]`, text.trimEnd()),
        ),
      ),
    ),
  );
}

const INTERNALS_LIMIT = 40;

function internals(query: string | undefined): string {
  const modules = Object.entries(HOST_MANIFEST.modules).filter(([specifier]) =>
    specifier.startsWith(APP_MODULE_PREFIX),
  );
  const intro =
    "`@dynamic/app/<path>` imports any module under apps/web/src components/, state/, hooks/, lib/ or rpc/ (path without extension). It is the app's own instance, so stores are real, but it needs the `internal` capability and breaks when the app updates. Prefer @dynamic/host.";
  const needle = query?.trim().toLowerCase() ?? "";
  if (needle === "") {
    const counts = new Map<string, number>();
    for (const [specifier] of modules) {
      const folder = specifier.slice(APP_MODULE_PREFIX.length).split("/")[0] ?? "";
      counts.set(folder, (counts.get(folder) ?? 0) + 1);
    }
    return lines(
      intro,
      "",
      `Modules: ${[...counts].map(([folder, count]) => `${folder}/ ${count}`).join(", ")}.`,
      "Pass `query` (a path fragment or export name) to list matching modules and their exports.",
    );
  }
  const matches = modules
    .map(([specifier, names]) => {
      const pathHit = specifier.toLowerCase().includes(needle);
      const named = names.filter((name) => name.toLowerCase().includes(needle));
      return pathHit || named.length > 0
        ? `- ${specifier}: ${(pathHit ? names : named).join(", ")}`
        : null;
    })
    .filter((line) => line !== null);
  return lines(
    intro,
    "",
    matches.length === 0
      ? [`Nothing matches "${query}".`]
      : [
          ...matches.slice(0, INTERNALS_LIMIT),
          ...(matches.length > INTERNALS_LIMIT
            ? [`- and ${matches.length - INTERNALS_LIMIT} more; narrow the query`]
            : []),
        ],
  );
}

function mods(
  live: ReadonlyArray<DynamicGuideLiveMod>,
  library: ReadonlyArray<DynamicGuideLibraryMod>,
): string {
  const liveIds = new Set(live.map((mod) => mod.id));
  return lines(
    "Live mods",
    live.length > 0 ? live.map(liveLine) : ["- none"],
    "",
    "Library (saved mods not live now)",
    library.filter((mod) => !liveIds.has(mod.id)).length > 0
      ? library
          .filter((mod) => !liveIds.has(mod.id))
          .map(
            (mod) =>
              `- ${mod.id} "${mod.name}" r${mod.headRevision}${mod.disabled ? ", disabled" : ""}${mod.status === "ok" ? "" : `, ${mod.status}`}${mod.inViews.length > 0 ? `, in views ${mod.inViews.join(", ")}` : ""}`,
          )
      : ["- none"],
    "",
    AFTER_APPLY,
    "",
    "Runtime errors",
    "- `phase`: load (a module threw while evaluating), link (an export in contributes is missing or not a function), setup (an effect threw), render, event, async, css.",
    "- `file`, `line` and `sourceLine` point into your source; `hint` decodes common React errors.",
    "- Invalid hook call: a hook ran outside a component body, or in an effect or command. Hooks only run in components.",
    "- Objects are not valid as a React child: render a string or element, not an object or a Date.",
    "- getSnapshot should be cached / Maximum update depth: a selector or state setter returns a new value on every render. Derive values in render; do not set state during render.",
    "- Rendered more hooks: a hook is behind a condition or early return.",
    "- Three errors from one revision within a minute quarantine the mod. A new revision clears it.",
  );
}

export function dynamicUiGuide(input: DynamicGuideInput = {}): string {
  const live = input.live ?? [];
  switch (input.topic ?? "overview") {
    case "overview":
      return overview(live);
    case "api":
      return api();
    case "slots":
      return slots();
    case "overrides":
      return overrides();
    case "anchors":
      return anchors();
    case "examples":
      return examples();
    case "internals":
      return internals(input.query);
    case "mods":
      return mods(live, input.library ?? []);
  }
}
