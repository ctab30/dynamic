/**
 * The `@dynamic/host` API mods import (docs/dynamic/ENGINE_SPEC.md §5.1), types only.
 * `DynamicHostApi` lists every runtime export; scripts/dynamic-host-manifest.ts prints its members
 * as module declarations into `HOST_TYPES` and their names into `HOST_MANIFEST`. The web
 * implementation in apps/web/src/dynamic/host is checked against it.
 */

// host-types:react-start
// Shared cannot depend on React or @effect/atom-react, so these stand in for their types here.
// scripts/dynamic-host-manifest.ts prints the real imports in their place in HOST_TYPES.
type ReactNode = unknown;
type ComponentType<P> = (props: P) => ReactNode;
// oxlint-disable no-unused-vars -- read through `typeof AtomReact.useAtomValue` below.
declare namespace AtomReact {
  const useAtomValue: (...args: ReadonlyArray<never>) => unknown;
  const useAtomSet: (...args: ReadonlyArray<never>) => unknown;
}
// oxlint-enable no-unused-vars
// host-types:react-end

/** Who is calling: the mod a component, effect or command belongs to. */
export interface ModContext {
  readonly id: string;
  readonly revision: number;
  /** Aborts when this revision unloads, on removal or update. */
  readonly signal: AbortSignal;
  /** Shown to the agent in `ui_mod_status`. */
  log(...args: ReadonlyArray<unknown>): void;
  reportError(error: unknown): void;
}

export interface ThreadRef {
  readonly environmentId: string;
  readonly threadId: string;
}

export interface ProjectRef {
  readonly environmentId: string;
  readonly projectId: string;
}

export type ThreadStatus =
  | "working"
  | "pending_approval"
  | "awaiting_input"
  | "plan_ready"
  | "completed"
  | "error"
  | "idle";

export interface ThreadSummary {
  readonly ref: ThreadRef;
  readonly title: string;
  readonly status: ThreadStatus;
  readonly projectRef: ProjectRef | null;
  readonly projectName: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly archived: boolean;
}

export interface ProjectSummary {
  readonly ref: ProjectRef;
  readonly name: string;
  readonly path: string | null;
}

export interface ThreadSummaryOptions {
  /** `visible` (default) leaves out threads the tag filter hides; `running` only working ones. */
  readonly scope?: "visible" | "all" | "running";
  readonly projectRef?: ProjectRef;
}

export interface HostActions {
  openThread(ref: ThreadRef): void;
  navigate(to: string): void;
  /** Opens one of this mod's panels. */
  openPanel(panelId: string): void;
  /** Opens one of this mod's pages. */
  openPage(pageId: string): void;
  openSettings(path?: string): void;
  /** Runs a mod palette command: this mod's own `id`, or `<modId>/<id>`. */
  runCommand(commandId: string): void;
  /** Queues a user message on the thread. Asks the user first unless they allowed it. */
  sendMessage(ref: ThreadRef, text: string): Promise<void>;
  /** Opens a new draft thread, with `message` in its composer. Asks the user first. */
  newThread(input: {
    readonly projectRef: ProjectRef;
    readonly message?: string;
  }): Promise<ThreadRef | null>;
  toast(input: {
    readonly title: string;
    readonly description?: string;
    readonly tone?: "info" | "success" | "warning" | "error";
  }): void;
  confirm(input: {
    readonly title: string;
    readonly description?: string;
    readonly confirmLabel?: string;
    readonly destructive?: boolean;
  }): Promise<boolean>;
  copy(text: string): Promise<void>;
}

export interface HostTheme {
  readonly appearance: "light" | "dark";
  readonly themeId: string | null;
  /** Role to CSS value, e.g. `accent` to `var(--accent)`. Use these instead of raw colors. */
  readonly tokens: Readonly<Record<string, string>>;
}

export interface HostMotion {
  /** The liquid-glass entrance, from the composer or `from`. */
  emerge(el: Element, options?: { readonly from?: Element | DOMRect }): Promise<void>;
  /** The reverse of emerge. Remove the element after it resolves. */
  melt(el: Element): Promise<void>;
  /** A highlight band across `target`, or the window. */
  wave(target?: Element | DOMRect): Promise<void>;
}

export type Json =
  | null
  | boolean
  | number
  | string
  | ReadonlyArray<Json>
  | { readonly [key: string]: Json };

export interface HostEvents {
  "thread.status": {
    readonly ref: ThreadRef;
    readonly status: ThreadStatus;
    readonly previous: ThreadStatus | null;
  };
  "turn.completed": { readonly ref: ThreadRef };
  "route.change": { readonly pathname: string };
}

export interface SlotContext {
  readonly threadRef?: ThreadRef;
  readonly isDraft?: boolean;
}

/** Props of a `slot` contribution. */
export interface SlotProps<S extends string = string> {
  readonly slot: S;
  readonly context: SlotContext;
}

/** Props of a `wrap` or `replace` override: the target's props plus the component it wraps. */
export type OverrideProps<P> = P & { readonly Original: ComponentType<P> };

/** A `props` override: returns the props the target renders with. Keep it pure and cheap. */
export type PropsMapper<P> = (props: P) => P;

/** An `effect` contribution: runs once per load, may return a disposer. */
export type Setup = (host: DynamicHostApi) => void | (() => void) | Promise<void | (() => void)>;

/** A `command` contribution: runs from the command palette. */
export type Command = (host: DynamicHostApi) => void | Promise<void>;

/** Everything `@dynamic/host` exports at runtime. Effects and commands receive it as `host`. */
export interface DynamicHostApi {
  readonly ENGINE_VERSION: "1.0.0";
  useMod(): ModContext;

  useProjects(): ReadonlyArray<ProjectSummary>;
  useThreadSummaries(options?: ThreadSummaryOptions): ReadonlyArray<ThreadSummary>;
  useThread(ref: ThreadRef | null): ThreadSummary | null;
  useCurrentThread(): ThreadSummary | null;
  useCurrentProject(): ProjectSummary | null;
  /** Text of the thread's latest assistant message, while and after it streams. */
  useLastAssistantText(ref: ThreadRef | null): string | null;
  useRoute(): { readonly pathname: string };
  readThreads(): ReadonlyArray<ThreadSummary>;
  subscribeThreads(listener: () => void): () => void;

  readonly actions: HostActions;

  useTheme(): HostTheme;
  useReducedMotion(): boolean;
  readonly motion: HostMotion;
  Emerge(props: { readonly children: ReactNode; readonly delayMs?: number }): ReactNode;

  /** Saved on the server, shared by every window, 64 KB per mod. */
  useModState<T extends Json>(
    key: string,
    initial: T,
  ): readonly [T, (next: T | ((previous: T) => T)) => void];
  /** Saved on this device only. */
  useDeviceState<T extends Json>(key: string, initial: T): readonly [T, (next: T) => void];

  /** Removed automatically when the mod unloads. */
  on<K extends keyof HostEvents>(event: K, listener: (payload: HostEvents[K]) => void): () => void;
  /** `addEventListener` that is removed automatically when the mod unloads. */
  listen(
    target: EventTarget,
    type: string,
    listener: EventListener,
    options?: AddEventListenerOptions,
  ): () => void;

  readonly useAtomValue: typeof AtomReact.useAtomValue;
  readonly useAtomSet: typeof AtomReact.useAtomSet;
}
