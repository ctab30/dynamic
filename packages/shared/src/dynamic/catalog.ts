import type { DynamicCapability, DynamicOverrideMode } from "@t3tools/contracts";

/**
 * What mods can attach to (docs/dynamic/ENGINE_SPEC.md §4.1, §6). The server compiler checks
 * manifests against it, `ui_guide` prints it, and apps/web/src/dynamic/catalog.test.ts fails when
 * a `<DynamicSlot name>` or `overridable(id)` listed here leaves the `file` named beside it.
 */

/** @public */
export const DYNAMIC_ENGINE_VERSION = "1.0.0";

export interface DynamicSlotDefinition {
  readonly id: string;
  /** Under apps/web/src. */
  readonly file: string;
  readonly context: ReadonlyArray<"threadRef" | "isDraft">;
  /** Renders only on a thread or draft chat route. */
  readonly chatOnly: boolean;
  readonly description: string;
}

/** @public */
export const DYNAMIC_SLOTS = [
  {
    id: "app.overlay",
    file: "routes/__root.tsx",
    context: [],
    chatOnly: false,
    description:
      "Fixed layer over the whole app, on every route. Transient only, never a lasting widget.",
  },
  {
    id: "sidebar.top",
    file: "components/Sidebar.tsx",
    context: [],
    chatOnly: false,
    description: "Top of the sidebar, below its header.",
  },
  {
    id: "sidebar.footer",
    file: "components/sidebar/SidebarChrome.tsx",
    context: [],
    chatOnly: false,
    description: "Bottom of the sidebar, after the footer pills.",
  },
  {
    id: "sidebar.nav",
    file: "components/sidebar/SidebarChrome.tsx",
    context: [],
    chatOnly: false,
    description: "Sidebar navigation items, after Usage. Render a nav item.",
  },
  {
    id: "chat.header.trailing",
    file: "components/chat/ChatHeader.tsx",
    context: ["threadRef"],
    chatOnly: true,
    description: "End of the chat header toolbar. Keep it icon-sized.",
  },
  {
    id: "chat.banner",
    file: "components/ChatView.tsx",
    context: ["threadRef"],
    chatOnly: true,
    description: "Banner lane above the messages.",
  },
  {
    id: "composer.above",
    file: "components/ChatView.tsx",
    context: ["threadRef", "isDraft"],
    chatOnly: true,
    description: "Layer directly above the composer. Hidden on the new-thread hero.",
  },
  {
    id: "thread.row.trailing",
    file: "components/sidebar/SidebarThreadRow.tsx",
    context: ["threadRef"],
    chatOnly: false,
    description: "End of every sidebar thread row. Renders once per row: keep it cheap.",
  },
] as const satisfies ReadonlyArray<DynamicSlotDefinition>;

export type DynamicSlotId = (typeof DYNAMIC_SLOTS)[number]["id"];

const ALL_OVERRIDE_MODES = ["before", "after", "props", "wrap", "replace"] as const;
const NO_REPLACE_MODES = ["before", "after", "props", "wrap"] as const;

export interface DynamicOverrideDefinition {
  readonly id: string;
  /** The component `overridable(id, …)` wraps. */
  readonly component: string;
  /** Under apps/web/src. */
  readonly file: string;
  readonly modes: ReadonlyArray<DynamicOverrideMode>;
  /** Renders many times per screen; overrides here must stay cheap. */
  readonly hotPath: boolean;
  readonly description: string;
}

/** @public */
export const DYNAMIC_OVERRIDES = [
  {
    id: "chat.header",
    component: "ChatHeader",
    file: "components/chat/ChatHeader.tsx",
    modes: ALL_OVERRIDE_MODES,
    hotPath: false,
    description: "The chat header bar with the thread title and toolbar.",
  },
  {
    id: "chat.composer",
    component: "ChatComposer",
    file: "components/chat/ChatComposer.tsx",
    modes: NO_REPLACE_MODES,
    hotPath: false,
    description: "The message composer. It cannot be replaced.",
  },
  {
    id: "chat.canvas",
    component: "ChatCanvas",
    file: "components/chat/ChatCanvas.tsx",
    modes: ALL_OVERRIDE_MODES,
    hotPath: false,
    description: "The chat area holding the timeline and composer.",
  },
  {
    id: "chat.timeline",
    component: "MessagesTimeline",
    file: "components/chat/MessagesTimeline.tsx",
    modes: NO_REPLACE_MODES,
    hotPath: false,
    description: "The message list.",
  },
  {
    id: "sidebar.root",
    component: "Sidebar",
    file: "components/Sidebar.tsx",
    modes: ALL_OVERRIDE_MODES,
    hotPath: false,
    description: "The whole sidebar.",
  },
  {
    id: "sidebar.header",
    component: "SidebarChromeHeader",
    file: "components/sidebar/SidebarChrome.tsx",
    modes: ALL_OVERRIDE_MODES,
    hotPath: false,
    description: "The sidebar header with the brand and controls.",
  },
  {
    id: "sidebar.brand",
    component: "SidebarBrandMark",
    file: "components/sidebar/SidebarChrome.tsx",
    modes: ALL_OVERRIDE_MODES,
    hotPath: false,
    description: "The brand mark in the sidebar header.",
  },
  {
    id: "sidebar.footer",
    component: "SidebarChromeFooter",
    file: "components/sidebar/SidebarChrome.tsx",
    modes: ALL_OVERRIDE_MODES,
    hotPath: false,
    description: "The sidebar footer pill stack.",
  },
  {
    id: "sidebar.threadRow",
    component: "SidebarThreadRow",
    file: "components/sidebar/SidebarThreadRow.tsx",
    modes: ALL_OVERRIDE_MODES,
    hotPath: true,
    description: "One sidebar thread row.",
  },
  {
    id: "home",
    component: "ChatIndexRouteView",
    file: "routes/_chat.index.tsx",
    modes: ALL_OVERRIDE_MODES,
    hotPath: false,
    description: "The home screen.",
  },
  {
    id: "home.noProjects",
    component: "NoProjectsHero",
    file: "components/NoProjectsHero.tsx",
    modes: ALL_OVERRIDE_MODES,
    hotPath: false,
    description: "The home screen before any project exists.",
  },
  {
    id: "workspace.pageHeader",
    component: "WorkspacePageHeader",
    file: "components/WorkspacePageHeader.tsx",
    modes: ALL_OVERRIDE_MODES,
    hotPath: false,
    description: "The header of workspace pages such as pull requests and issues.",
  },
  {
    id: "rightPanel.tabs",
    component: "RightPanelTabs",
    file: "components/RightPanelTabs.tsx",
    modes: NO_REPLACE_MODES,
    hotPath: false,
    description: "The right panel and its tabs.",
  },
] as const satisfies ReadonlyArray<DynamicOverrideDefinition>;

export type DynamicOverrideId = (typeof DYNAMIC_OVERRIDES)[number]["id"];

/**
 * Stable anchor selectors besides `THEME_CSS_HOOKS`; any other selector gets W_UNSTABLE_SELECTOR.
 * @public
 */
export const DYNAMIC_ANCHOR_HOOKS = [
  {
    selector: "[data-sidebar]",
    styles: 'sidebar parts, such as ="sidebar", ="trigger" or ="rail"',
  },
  { selector: "[data-chat-canvas]", styles: "chat area holding the timeline and composer" },
  { selector: "[data-chat-composer-stack]", styles: "composer and the layers above it" },
  { selector: "[data-workspace-area]", styles: 'workspace region, such as ="conversation"' },
  { selector: "[data-toolbar-control]", styles: "chat header toolbar button" },
] as const;

const slotsById: ReadonlyMap<string, DynamicSlotDefinition> = new Map(
  DYNAMIC_SLOTS.map((slot) => [slot.id, slot]),
);
const overridesById: ReadonlyMap<string, DynamicOverrideDefinition> = new Map(
  DYNAMIC_OVERRIDES.map((override) => [override.id, override]),
);

/** @public */
export function isDynamicSlotId(id: string): id is DynamicSlotId {
  return slotsById.has(id);
}

/** @public */
export function isDynamicOverrideId(id: string): id is DynamicOverrideId {
  return overridesById.has(id);
}

/** @public */
export function dynamicSlot(id: string): DynamicSlotDefinition | undefined {
  return slotsById.get(id);
}

/** @public */
export function dynamicOverride(id: string): DynamicOverrideDefinition | undefined {
  return overridesById.get(id);
}

/** @public */
export function dynamicOverrideAllowsMode(id: string, mode: DynamicOverrideMode): boolean {
  return overridesById.get(id)?.modes.includes(mode) ?? false;
}

// ── Module specifiers mods may import (§4.1 step 4) ──────────────────────────────

export type DynamicSpecifierKind = "react" | "host" | "ui" | "icons" | "atom" | "app" | "relative";

export interface DynamicSpecifierResolution {
  readonly kind: DynamicSpecifierKind;
  /** Capability importing it requires; `@dynamic/app/*` is full app access. */
  readonly capability: DynamicCapability | null;
  /** The part after the prefix: the `<name>` of `@dynamic/ui/<name>`, `<path>` of `@dynamic/app/<path>`. */
  readonly subpath: string | null;
}

const DYNAMIC_EXACT_SPECIFIERS = {
  react: "react",
  "react/jsx-runtime": "react",
  "react-dom": "react",
  "@dynamic/host": "host",
  "@dynamic/icons": "icons",
  "@effect/atom-react": "atom",
} as const satisfies Readonly<Record<string, DynamicSpecifierKind>>;

const DYNAMIC_UI_PREFIX = "@dynamic/ui/";
const DYNAMIC_APP_PREFIX = "@dynamic/app/";

/**
 * Every specifier the compiler accepts, for did-you-mean suggestions.
 * @public
 */
export const DYNAMIC_SPECIFIER_SUGGESTIONS: ReadonlyArray<string> = [
  ...Object.keys(DYNAMIC_EXACT_SPECIFIERS),
  `${DYNAMIC_UI_PREFIX}<name>`,
  `${DYNAMIC_APP_PREFIX}<path>`,
];

const SUBPATH = /^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_.-]+)*$/;

/** Null means the import is not allowed (E_IMPORT_UNKNOWN_MODULE). */
export function resolveDynamicSpecifier(specifier: string): DynamicSpecifierResolution | null {
  if (Object.hasOwn(DYNAMIC_EXACT_SPECIFIERS, specifier)) {
    const kind = DYNAMIC_EXACT_SPECIFIERS[specifier as keyof typeof DYNAMIC_EXACT_SPECIFIERS];
    return { kind, capability: null, subpath: null };
  }
  if (specifier.startsWith("./") || specifier.startsWith("../")) {
    return { kind: "relative", capability: null, subpath: specifier };
  }
  for (const [prefix, kind, capability] of [
    [DYNAMIC_UI_PREFIX, "ui", null],
    [DYNAMIC_APP_PREFIX, "app", "internal"],
  ] as const) {
    if (!specifier.startsWith(prefix)) continue;
    const subpath = specifier.slice(prefix.length);
    if (!SUBPATH.test(subpath) || subpath.split("/").some((part) => part.startsWith("."))) {
      return null;
    }
    return { kind, capability, subpath };
  }
  return null;
}

// ── Host API capabilities (§9.6) ─────────────────────────────────────────────────

/**
 * Named `@dynamic/host` exports that need a capability; the rest need none.
 * @public
 */
export const DYNAMIC_HOST_EXPORT_CAPABILITIES = {
  useProjects: "projects.read",
  useCurrentProject: "projects.read",
  useThreadSummaries: "threads.read",
  useThread: "threads.read",
  useCurrentThread: "threads.read",
  useLastAssistantText: "threads.read",
  readThreads: "threads.read",
  subscribeThreads: "threads.read",
  useModState: "storage",
} as const satisfies Readonly<Record<string, DynamicCapability>>;

/**
 * Members of the host `actions` object that need a capability.
 * @public
 */
export const DYNAMIC_HOST_ACTION_CAPABILITIES = {
  openThread: "navigate",
  navigate: "navigate",
  openPanel: "navigate",
  openPage: "navigate",
  openSettings: "navigate",
  sendMessage: "thread.send",
  newThread: "thread.create",
} as const satisfies Readonly<Record<string, DynamicCapability>>;

/**
 * Host events and the capability a listener needs.
 * @public
 */
export const DYNAMIC_HOST_EVENT_CAPABILITIES = {
  "thread.status": "threads.read",
  "turn.completed": "threads.read",
  "route.change": "navigate",
} as const satisfies Readonly<Record<string, DynamicCapability>>;
