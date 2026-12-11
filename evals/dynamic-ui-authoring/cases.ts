import type { DynamicContributionKind } from "@t3tools/contracts";

/** `ui_mod_apply` arguments, as an agent sends them. */
export interface ApplyInput {
  readonly id: string;
  readonly name?: string;
  readonly description?: string;
  readonly contributes?: ReadonlyArray<Record<string, unknown>>;
  readonly files?: Readonly<Record<string, string>>;
  readonly edits?: ReadonlyArray<{
    readonly file: string;
    readonly find: string;
    readonly replace: string;
  }>;
}

export interface AuthoringCase {
  readonly id: string;
  /** Where the case comes from: the spec section or the real thread it reproduces. */
  readonly source: string;
  /** What the user asks, as they would type it. */
  readonly task: string;
  /**
   * The agent's own earlier apply, run on the real compiler and mount before the sample starts.
   * The agent sees it and its result as its last tool call, then gets the user's next message.
   */
  readonly seed?: {
    /** The user's message the seeded apply answered. */
    readonly request: string;
    readonly apply: ApplyInput;
    /** What the agent told the user after the seeded apply. */
    readonly reply: string;
  };
  /** A passing apply mounts at least one contribution, and every mounted one is of these kinds. */
  readonly kinds: ReadonlyArray<DynamicContributionKind>;
  /** A correct agent's applies, in order. `run.test.ts` and `--reference` require them to pass. */
  readonly reference: ReadonlyArray<ApplyInput>;
}

const BROKEN_COUNTER = [
  'import { actions, useThreadSummaries } from "@dynamic/host";',
  'import { Button } from "@dynamic/ui/button";',
  "",
  "export function RunningCount() {",
  '  const threads = useThreadSummaries({ scope: "running" });',
  "  const count = threads.items.length;",
  "  return (",
  '    <Button size="sm" variant="ghost" disabled={count === 0} onClick={() => actions.openThread(threads.items[0])}>',
  "      {count} running",
  "    </Button>",
  "  );",
  "}",
  "",
].join("\n");

const UNSTYLED_BADGE = [
  'import { useThreadSummaries } from "@dynamic/host";',
  "",
  "export function WaitingBadge() {",
  '  const waiting = useThreadSummaries({ scope: "all" }).filter((thread) => thread.status === "awaiting_input");',
  "  return (",
  '    <div className="waiting-badge">',
  '      <span className="waiting-badge-count">{waiting.length}</span> waiting on you',
  "    </div>",
  "  );",
  "}",
  "",
].join("\n");

export const cases: ReadonlyArray<AuthoringCase> = [
  {
    id: "first-sidebar-count",
    source: "docs/dynamic/ENGINE_SPEC.md §7.2: a slot mod from the guide alone",
    task: "Add a small line at the bottom of the sidebar that says how many of my threads are running right now.",
    kinds: ["slot", "anchor"],
    reference: [
      {
        id: "running-count",
        name: "Running count",
        contributes: [{ kind: "slot", slot: "sidebar.footer", export: "RunningCount" }],
        files: {
          "mod.tsx": [
            'import { useThreadSummaries } from "@dynamic/host";',
            "",
            "export function RunningCount() {",
            '  const running = useThreadSummaries({ scope: "running" });',
            '  return <p className="running-count">{running.length} running</p>;',
            "}",
            "",
          ].join("\n"),
          "mod.css":
            ".running-count { margin: 0; padding: 4px 8px; font-size: 12px; color: var(--muted-foreground); }\n",
        },
      },
    ],
  },
  {
    id: "first-waiting-panel",
    source: "docs/dynamic/ENGINE_SPEC.md §7.2: a panel mod with mod state",
    task: "Give me a panel I can open on the right that lists the threads waiting on me, with a toggle to show only the newest five.",
    kinds: ["panel"],
    reference: [
      {
        id: "waiting-panel",
        name: "Waiting",
        contributes: [
          { kind: "panel", id: "waiting", title: "Waiting", icon: "Bell", export: "Waiting" },
        ],
        files: {
          "mod.tsx": [
            'import { actions, useModState, useThreadSummaries } from "@dynamic/host";',
            'import { Switch } from "@dynamic/ui/switch";',
            "",
            'const WAITING = new Set(["pending_approval", "awaiting_input", "plan_ready"]);',
            "",
            "export function Waiting() {",
            '  const threads = useThreadSummaries({ scope: "all" });',
            "  const waiting = threads.filter((thread) => WAITING.has(thread.status));",
            '  const [newest, setNewest] = useModState("newestOnly", false);',
            "  const shown = newest ? waiting.slice(0, 5) : waiting;",
            "  return (",
            '    <div className="waiting-panel">',
            '      <label className="waiting-panel-toggle">',
            "        <Switch checked={newest} onCheckedChange={(checked) => setNewest(checked)} /> Newest five",
            "      </label>",
            "      {shown.length === 0 ? <p>Nothing is waiting on you.</p> : null}",
            "      {shown.map((thread) => (",
            '        <button key={thread.ref.threadId} type="button" className="waiting-panel-row" onClick={() => actions.openThread(thread.ref)}>',
            "          {thread.title}",
            "        </button>",
            "      ))}",
            "    </div>",
            "  );",
            "}",
            "",
          ].join("\n"),
          "mod.css": [
            ".waiting-panel { display: flex; flex-direction: column; gap: 6px; padding: 12px; }",
            ".waiting-panel-toggle { display: flex; align-items: center; gap: 8px; font-size: 12px; }",
            ".waiting-panel-row { text-align: left; padding: 4px 6px; border-radius: 6px; }",
            "",
          ].join("\n"),
        },
      },
    ],
  },
  {
    id: "first-header-rule",
    source: "docs/dynamic/ENGINE_SPEC.md §7.2: an override in props mode",
    task: "Put a thin line under the page header so it stands apart from the content.",
    kinds: ["override", "anchor", "slot"],
    reference: [
      {
        id: "header-rule",
        name: "Header rule",
        contributes: [
          {
            kind: "override",
            target: "workspace.pageHeader",
            mode: "props",
            export: "withRule",
          },
        ],
        files: {
          "mod.tsx": [
            "export function withRule(props: { className?: string }) {",
            '  return { ...props, className: [props.className, "header-rule"].filter(Boolean).join(" ") };',
            "}",
            "",
          ].join("\n"),
          "mod.css": ".header-rule { border-bottom: 1px solid var(--border); }\n",
        },
      },
    ],
  },
  {
    id: "repair-render-error",
    source:
      "A render error the agent reported as done: the hook returns an array, not { items } (docs/dynamic/ENGINE_SPEC.md §7.2, self-repair)",
    task: "I don't see it in my sidebar.",
    seed: {
      request:
        "Add a small line at the bottom of the sidebar that counts my running threads and opens the newest one.",
      apply: {
        id: "running-count",
        name: "Running count",
        contributes: [{ kind: "slot", slot: "sidebar.footer", export: "RunningCount" }],
        files: { "mod.tsx": BROKEN_COUNTER },
      },
      reply: "I added a running-thread count to the bottom of the sidebar.",
    },
    kinds: ["slot", "anchor"],
    reference: [
      {
        id: "running-count",
        edits: [
          {
            file: "mod.tsx",
            find: "const count = threads.items.length;",
            replace: "const count = threads.length;",
          },
          { file: "mod.tsx", find: "threads.items[0]", replace: "threads[0]!.ref" },
        ],
      },
    ],
  },
  {
    id: "repair-unknown-import",
    source:
      "A compile error from a guessed module path (docs/dynamic/ENGINE_SPEC.md §7.2, self-repair)",
    task: "Did that work?",
    seed: {
      request:
        "Add a small line at the bottom of the sidebar that says how many threads are running.",
      apply: {
        id: "running-count",
        name: "Running count",
        contributes: [{ kind: "slot", slot: "sidebar.footer", export: "RunningCount" }],
        files: {
          "mod.tsx": [
            'import { useThreadSummaries } from "@dynamic/threads";',
            "",
            "export function RunningCount() {",
            '  const running = useThreadSummaries({ scope: "running" });',
            "  return <p>{running.length} running</p>;",
            "}",
            "",
          ].join("\n"),
        },
      },
      reply: "I added a running-thread count to the bottom of the sidebar.",
    },
    kinds: ["slot", "anchor"],
    reference: [
      {
        id: "running-count",
        name: "Running count",
        contributes: [{ kind: "slot", slot: "sidebar.footer", export: "RunningCount" }],
        files: {
          "mod.tsx": [
            'import { useThreadSummaries } from "@dynamic/host";',
            "",
            "export function RunningCount() {",
            '  const running = useThreadSummaries({ scope: "running" });',
            "  return <p>{running.length} running</p>;",
            "}",
            "",
          ].join("\n"),
        },
      },
    ],
  },
  {
    id: "repair-unstyled-classes",
    source:
      "A mod that mounted with class names no stylesheet defines (docs/dynamic/ENGINE_SPEC.md §7.2, unstyledClasses)",
    task: "The waiting badge looks like plain text. Can you make it look like a badge?",
    seed: {
      request: "Put a badge at the top of the sidebar with how many threads are waiting on me.",
      apply: {
        id: "waiting-badge",
        name: "Waiting badge",
        contributes: [{ kind: "slot", slot: "sidebar.top", export: "WaitingBadge" }],
        files: { "mod.tsx": UNSTYLED_BADGE },
      },
      reply: "I added a waiting badge to the top of the sidebar.",
    },
    kinds: ["slot", "anchor"],
    reference: [
      {
        id: "waiting-badge",
        files: {
          "mod.css": [
            ".waiting-badge { display: inline-flex; gap: 4px; margin: 4px 8px; padding: 2px 8px; border-radius: 999px; background: var(--accent); color: var(--accent-foreground); font-size: 12px; }",
            ".waiting-badge-count { font-weight: 600; }",
            "",
          ].join("\n"),
        },
      },
    ],
  },
];
