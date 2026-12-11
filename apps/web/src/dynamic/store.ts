import type {
  DynamicContribution,
  DynamicDraftEntry,
  DynamicIndexView,
  DynamicLibraryMod,
  DynamicLiveMod,
  DynamicModState,
  DynamicRuntimeError,
  DynamicUiIndex,
} from "@t3tools/contracts";
import { DYNAMIC_ORIGINAL_VIEW_ID } from "@t3tools/contracts";
import type { HostMotion } from "@t3tools/shared/dynamic/hostApi";
import { Atom } from "effect/reactivity";
import {
  createContext,
  createElement,
  Fragment,
  useSyncExternalStore,
  type ComponentType,
  type ReactNode,
} from "react";

/**
 * The engine's main-chunk state (docs/dynamic/ENGINE_SPEC.md §6, §12). Slots and overrides read
 * these atoms; the lazily loaded runtime writes them. With no mods every atom holds a shared
 * frozen empty value, so a slot costs one atom read.
 */

// ── Items ────────────────────────────────────────────────────────────────────────

export type DynamicItemPhase = "entering" | "settled" | "leaving";

/** One rendered contribution, as item decorators (chrome, motion) see it. */
export interface DynamicItem {
  /** `<modId>:<contribution key>`; stable across revisions of the mod. */
  readonly key: string;
  readonly modId: string;
  readonly modName: string;
  readonly revision: number;
  readonly contribution: DynamicContribution;
  readonly contributionKey: string;
  readonly state: DynamicModState;
  readonly phase: DynamicItemPhase;
  /** False for mods restored at boot, which appear without motion. */
  readonly animate: boolean;
  /** Tells the registry the entering motion finished. */
  readonly onSettled: () => void;
  /** Tells the registry the leaving motion finished, so it can unmount the item. */
  readonly onLeft: () => void;
}

export type DynamicErrorReporter = (
  error: unknown,
  info?: { readonly componentStack?: string | null | undefined },
) => void;

// Mods render with whatever props their contribution kind gets; each call site narrows it.
export type DynamicComponent = ComponentType<Record<string, unknown>>;

export interface DynamicRenderEntry extends DynamicItem {
  readonly Component: DynamicComponent;
  readonly order: number;
  /** Reports a render error of this item to the engine (ModBoundary calls it). */
  readonly report: DynamicErrorReporter;
}

export interface DynamicPropsEntry {
  readonly key: string;
  readonly modId: string;
  readonly revision: number;
  readonly order: number;
  readonly map: (props: Record<string, unknown>) => unknown;
  readonly report: DynamicErrorReporter;
}

/** The contributions to one `overridable()` target, in mod order. */
export interface DynamicOverrideChain {
  readonly before: ReadonlyArray<DynamicRenderEntry>;
  readonly after: ReadonlyArray<DynamicRenderEntry>;
  readonly props: ReadonlyArray<DynamicPropsEntry>;
  /** `wrap` and `replace`, outermost first. */
  readonly wraps: ReadonlyArray<DynamicRenderEntry>;
}

export type DynamicIconComponent = ComponentType<{ readonly className?: string }>;

export interface DynamicPanelEntry extends DynamicRenderEntry {
  readonly panelId: string;
  readonly title: string;
  readonly Icon: DynamicIconComponent | null;
}

export interface DynamicPageEntry extends DynamicRenderEntry {
  readonly pageId: string;
  readonly title: string;
  readonly Icon: DynamicIconComponent | null;
  readonly nav: "sidebar" | "none";
}

export interface DynamicCommandEntry {
  readonly key: string;
  readonly modId: string;
  readonly modName: string;
  readonly commandId: string;
  readonly title: string;
  readonly keywords: ReadonlyArray<string>;
  readonly run: () => Promise<void>;
}

/** Where `<DynamicHost/>` portals an anchor contribution. */
export interface DynamicAnchorMount {
  readonly id: string;
  readonly entry: DynamicRenderEntry;
  readonly node: HTMLElement;
}

export interface DynamicSurfaces {
  readonly anchors: ReadonlyArray<DynamicAnchorMount>;
  readonly panels: ReadonlyArray<DynamicPanelEntry>;
  readonly pages: ReadonlyArray<DynamicPageEntry>;
  readonly commands: ReadonlyArray<DynamicCommandEntry>;
  readonly settings: ReadonlyArray<DynamicRenderEntry>;
}

export const EMPTY_RENDER_ENTRIES: ReadonlyArray<DynamicRenderEntry> = Object.freeze([]);

export const EMPTY_OVERRIDE_CHAIN: DynamicOverrideChain = Object.freeze({
  before: EMPTY_RENDER_ENTRIES,
  after: EMPTY_RENDER_ENTRIES,
  props: Object.freeze([]),
  wraps: EMPTY_RENDER_ENTRIES,
});

const EMPTY_SURFACES: DynamicSurfaces = Object.freeze({
  anchors: Object.freeze([]),
  panels: Object.freeze([]),
  pages: Object.freeze([]),
  commands: Object.freeze([]),
  settings: EMPTY_RENDER_ENTRIES,
});

// ── Atoms ────────────────────────────────────────────────────────────────────────

/** The last index the local server pushed; null until the first one arrives. */
export const liveIndexAtom = Atom.make<DynamicUiIndex | null>(null).pipe(
  Atom.keepAlive,
  Atom.withLabel("dynamic-live-index"),
);

export type DynamicSafeModeReason = "url" | "crash-loop" | "panic" | "user" | "unresponsive";

export interface DynamicSafeMode {
  readonly active: boolean;
  readonly reason: DynamicSafeModeReason | null;
  /** Mods that were live when safe mode began, for the banner. */
  readonly pausedModIds: ReadonlyArray<string>;
}

export const SAFE_MODE_OFF: DynamicSafeMode = Object.freeze({
  active: false,
  reason: null,
  pausedModIds: Object.freeze([]),
});

/** Mods are off for this session: no bundles, no CSS, stock slots and overrides. */
export const safeModeAtom = Atom.make<DynamicSafeMode>(SAFE_MODE_OFF).pipe(
  Atom.keepAlive,
  Atom.withLabel("dynamic-safe-mode"),
);

export const slotAtom = Atom.family((name: string) =>
  Atom.make<ReadonlyArray<DynamicRenderEntry>>(EMPTY_RENDER_ENTRIES).pipe(
    Atom.keepAlive,
    Atom.withLabel(`dynamic-slot:${name}`),
  ),
);

export const overrideAtom = Atom.family((id: string) =>
  Atom.make<DynamicOverrideChain>(EMPTY_OVERRIDE_CHAIN).pipe(
    Atom.keepAlive,
    Atom.withLabel(`dynamic-override:${id}`),
  ),
);

/** Anchors, panels, pages, commands and settings of the loaded mods. */
export const surfacesAtom = Atom.make<DynamicSurfaces>(EMPTY_SURFACES).pipe(
  Atom.keepAlive,
  Atom.withLabel("dynamic-surfaces"),
);

export type DynamicLoadState = "idle" | "loading" | "loaded" | "failed" | "blocked";

/** What this client knows about a mod beyond the index. */
export interface DynamicModRuntime {
  readonly load: DynamicLoadState;
  readonly loadedRevision: number | null;
  /** Newest first, at most 20, deduplicated with counts. */
  readonly errors: ReadonlyArray<DynamicRuntimeError & { readonly revision: number }>;
  /** Why a `blocked` mod was not loaded. */
  readonly blockedReason: string | null;
}

const IDLE_MOD_RUNTIME: DynamicModRuntime = Object.freeze({
  load: "idle",
  loadedRevision: null,
  errors: Object.freeze([]),
  blockedReason: null,
});

export const modRuntimeAtom = Atom.family((modId: string) =>
  Atom.make<DynamicModRuntime>(IDLE_MOD_RUNTIME).pipe(
    Atom.keepAlive,
    Atom.withLabel(`dynamic-mod-runtime:${modId}`),
  ),
);

export interface DynamicModStatusView extends DynamicModRuntime {
  readonly live: DynamicLiveMod | null;
  readonly library: DynamicLibraryMod | null;
}

/** @public */
export const modStatusAtom = Atom.family((modId: string) =>
  Atom.make((get): DynamicModStatusView => {
    const index = get(liveIndexAtom);
    return {
      ...get(modRuntimeAtom(modId)),
      live: index?.live.find((mod) => mod.id === modId) ?? null,
      library: index?.library.find((mod) => mod.id === modId) ?? null,
    };
  }).pipe(Atom.withLabel(`dynamic-mod-status:${modId}`)),
);

export interface DynamicDraftSummary {
  readonly count: number;
  readonly entries: ReadonlyArray<DynamicDraftEntry>;
  readonly activeView: DynamicIndexView | null;
  readonly onOriginal: boolean;
}

const EMPTY_DRAFT: DynamicDraftSummary = Object.freeze({
  count: 0,
  entries: Object.freeze([]),
  activeView: null,
  onOriginal: true,
});

/**
 * The unsaved changes the pending bar shows.
 * @public
 */
export const draftSummaryAtom = Atom.make((get): DynamicDraftSummary => {
  const index = get(liveIndexAtom);
  if (index === null) return EMPTY_DRAFT;
  return {
    count: index.draft.length,
    entries: index.draft,
    activeView: index.views.find((view) => view.id === index.activeViewId) ?? null,
    onOriginal: index.activeViewId === DYNAMIC_ORIGINAL_VIEW_ID,
  };
}).pipe(Atom.withLabel("dynamic-draft-summary"));

export type DynamicMotionSetting = "on" | "reduced" | "off";

/** Settings, Dynamic, Motion. Session state until the settings page persists it. */
export const dynamicMotionSettingAtom = Atom.make<DynamicMotionSetting>("on").pipe(
  Atom.keepAlive,
  Atom.withLabel("dynamic-motion-setting"),
);

// ── Extension points for UX (WP-E) and touchpoints (WP-D) ─────────────────────────

function createExtensionList<T>() {
  let items: ReadonlyArray<T> = Object.freeze([]);
  const listeners = new Set<() => void>();
  const notify = () => {
    for (const listener of listeners) listener();
  };
  return {
    read: () => items,
    add(item: T): () => void {
      items = Object.freeze([...items, item]);
      notify();
      return () => {
        if (!items.includes(item)) return;
        items = Object.freeze(items.filter((entry) => entry !== item));
        notify();
      };
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export interface DynamicItemDecorator {
  /** Wraps every slot, anchor, panel and page item, outermost decorator last registered. */
  readonly wrap?: (item: DynamicItem, children: ReactNode) => ReactNode;
  /** What an item that threw renders instead; the first decorator that returns one wins. */
  readonly renderError?: (item: DynamicItem, error: unknown, retry: () => void) => ReactNode;
  /** Plays a leaving motion and calls `item.onLeft()`; the registry waits for it. */
  readonly animatesLeaving?: boolean;
}

const decorators = createExtensionList<DynamicItemDecorator>();

/** WP-E plugs item chrome and motion in here, so the engine never imports UX. */
export function registerItemDecorator(decorator: DynamicItemDecorator): () => void {
  return decorators.add(decorator);
}

export function readItemDecorators(): ReadonlyArray<DynamicItemDecorator> {
  return decorators.read();
}

export function useItemDecorators(): ReadonlyArray<DynamicItemDecorator> {
  return useSyncExternalStore(decorators.subscribe, decorators.read, decorators.read);
}

export interface DynamicItemLifecycleEvent {
  readonly type: DynamicItemPhase;
  readonly item: DynamicItem;
}

const lifecycleListeners = new Set<(event: DynamicItemLifecycleEvent) => void>();

/** `entering` when an item appears live, `settled` after its motion, `leaving` on removal. */
export function subscribeItemLifecycle(
  listener: (event: DynamicItemLifecycleEvent) => void,
): () => void {
  lifecycleListeners.add(listener);
  return () => lifecycleListeners.delete(listener);
}

export function emitItemLifecycle(event: DynamicItemLifecycleEvent): void {
  for (const listener of lifecycleListeners) listener(event);
}

const hostLayers = createExtensionList<ComponentType>();

/**
 * Components `<DynamicHost/>` renders over the app: chrome layer, pending bar, banners.
 * @public
 */
export function registerDynamicHostLayer(layer: ComponentType): () => void {
  return hostLayers.add(layer);
}

export function useDynamicHostLayers(): ReadonlyArray<ComponentType> {
  return useSyncExternalStore(hostLayers.subscribe, hostLayers.read, hostLayers.read);
}

export interface DynamicMotion extends HostMotion {
  readonly Emerge: (props: {
    readonly children: ReactNode;
    readonly delayMs?: number;
  }) => ReactNode;
}

const NO_MOTION: DynamicMotion = {
  emerge: async () => {},
  melt: async () => {},
  wave: async () => {},
  Emerge: ({ children }) => createElement(Fragment, null, children),
};

let motion: DynamicMotion = NO_MOTION;

/**
 * The motion module (WP-E) backs the host's `motion` and `<Emerge>`.
 * @public
 */
export function registerDynamicMotion(next: DynamicMotion): () => void {
  motion = next;
  return () => {
    if (motion === next) motion = NO_MOTION;
  };
}

export function getDynamicMotion(): DynamicMotion {
  return motion;
}

export type DynamicSwapKind = "css" | "override" | "revert" | "scene";
export type DynamicSwapTransition = (swap: () => void, kind: DynamicSwapKind) => Promise<void>;

const swapNow: DynamicSwapTransition = async (swap) => swap();
let swapTransition = swapNow;

/**
 * Wraps a registry write that restyles the page, e.g. in a view transition (the restyle wave).
 * @public
 */
export function registerSwapTransition(next: DynamicSwapTransition): () => void {
  swapTransition = next;
  return () => {
    if (swapTransition === next) swapTransition = swapNow;
  };
}

/** Runs `swap` exactly once, inside the registered transition when it works, else directly. */
export async function runSwapTransition(swap: () => void, kind: DynamicSwapKind): Promise<void> {
  let swapped = false;
  const once = () => {
    if (swapped) return;
    swapped = true;
    swap();
  };
  try {
    await swapTransition(once, kind);
  } catch {
    // A transition that failed must not leave the page on the old state.
  }
  once();
}

export interface DynamicPanelHost {
  open(modId: string, panelId: string): void;
  close(modId: string, panelId: string): void;
}

let panelHost: DynamicPanelHost | null = null;

/**
 * The right panel registers how to open and close `dynamic` surfaces (WP-D).
 * @public
 */
export function registerDynamicPanelHost(next: DynamicPanelHost): () => void {
  panelHost = next;
  return () => {
    if (panelHost === next) panelHost = null;
  };
}

export function getDynamicPanelHost(): DynamicPanelHost | null {
  return panelHost;
}

/** Inside it, slots, overrides and anchors render stock: Settings, Mods and Views (§9.8). */
export const DynamicSuppressContext = createContext(false);
