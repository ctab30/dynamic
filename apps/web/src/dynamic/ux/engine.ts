import { useAtomValue } from "@effect/atom-react";
import {
  type AtomCommandResult,
  createEnvironmentRpcCommand,
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import {
  type DynamicContribution,
  type DynamicLibraryMod,
  type DynamicLiveMod,
  type DynamicModState,
  type DynamicRuntimeError,
  type DynamicUiCommand,
  type DynamicUiCommandResult,
  DynamicUiError,
  type DynamicUiGetSourceResult,
  type DynamicUiIndex,
  WS_METHODS,
} from "@t3tools/contracts";
import * as Schema from "effect/Schema";
import { Atom } from "effect/reactivity";
import { msg } from "gt-react";
import { type ComponentType, createContext, type ReactNode, useContext } from "react";

import { connectionAtomRuntime } from "../../connection/runtime";
import { m } from "../../i18n/messages";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { localEnvironmentIdAtom } from "../../state/primaryEnvironment";
import { useAtomCommand } from "../../state/use-atom-command";

/*
 * The seam between WP-E's UX and WP-C's runtime (ENGINE_SPEC §14). WP-C owns the live index, the
 * item registry, safe mode and the RPC wrappers; until it lands, the stand-ins below keep the same
 * names and shapes so swapping them for imports from `../store` and `../commands` is one edit here.
 */

/** Stand-in for WP-C's `liveIndexAtom`, filled by `startDynamicUi()`. Null until the first index. */
export const liveIndexAtom = Atom.make<DynamicUiIndex | null>(null).pipe(
  Atom.keepAlive,
  Atom.withLabel("dynamic-live-index"),
);

export type DynamicLoadState = "idle" | "loading" | "loaded" | "failed" | "blocked";

/** Stand-in for WP-C's `DynamicModRuntime`: what this client knows about a mod beyond the index. */
export interface DynamicModRuntime {
  readonly load: DynamicLoadState;
  readonly loadedRevision: number | null;
  /** Newest first, deduplicated with counts. */
  readonly errors: ReadonlyArray<DynamicRuntimeError & { readonly revision: number }>;
  readonly blockedReason: string | null;
}

const IDLE_MOD_RUNTIME: DynamicModRuntime = {
  load: "idle",
  loadedRevision: null,
  errors: [],
  blockedReason: null,
};

/** Stand-in for WP-C's `modRuntimeAtom(id)`, which its runtime writes. */
const modRuntimeAtom = Atom.family((modId: string) =>
  Atom.make<DynamicModRuntime>(IDLE_MOD_RUNTIME).pipe(
    Atom.keepAlive,
    Atom.withLabel(`dynamic-mod-runtime:${modId}`),
  ),
);

export interface DynamicModStatusView extends DynamicModRuntime {
  readonly live: DynamicLiveMod | null;
  readonly library: DynamicLibraryMod | null;
}

/** Stand-in for WP-C's `modStatusAtom(id)`. */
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

export type DynamicSafeModeReason = "url" | "crash-loop" | "panic" | "user" | "unresponsive";

export interface DynamicSafeMode {
  readonly active: boolean;
  readonly reason: DynamicSafeModeReason | null;
  /** Mods that were live when safe mode began, for the banner. */
  readonly pausedModIds: ReadonlyArray<string>;
}

const SAFE_MODE_OFF: DynamicSafeMode = { active: false, reason: null, pausedModIds: [] };

/** Stand-in for WP-C's `safeModeAtom`; safe mode is per session and changes nothing on the server. */
export const safeModeAtom = Atom.make<DynamicSafeMode>(SAFE_MODE_OFF).pipe(
  Atom.keepAlive,
  Atom.withLabel("dynamic-safe-mode"),
);

/**
 * Turns mods off for this session. WP-C has no writer for `safeModeAtom` yet besides boot; when it
 * adds one (and persists the choice for reloads), this calls it.
 */
export function enterDynamicSafeMode(reason: DynamicSafeModeReason = "user"): void {
  const live = appAtomRegistry.get(liveIndexAtom)?.live ?? [];
  appAtomRegistry.set(safeModeAtom, {
    active: true,
    reason,
    pausedModIds: live.map((mod) => mod.id),
  });
}

export function exitDynamicSafeMode(): void {
  appAtomRegistry.set(safeModeAtom, SAFE_MODE_OFF);
}

/**
 * WP-C renders a mod's `settings` contribution inside its boundary; it sets `Host` when its runtime
 * loads. Until then the mod detail page says the settings appear while the mod is live.
 */
export const modSettingsHost: { Host: ComponentType<{ readonly modId: string }> | null } = {
  Host: null,
};

/** Stand-in for WP-C's `DynamicSuppressContext`: inside it, slots and overrides render stock. */
export const DynamicSuppressContext = createContext(false);

// ── Extension points (WP-C's `store.ts`) ─────────────────────────────────────────

export type DynamicItemPhase = "entering" | "settled" | "leaving";

/** One rendered contribution, as WP-C hands it to item decorators. */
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
  /** False for mods restored at boot or by a view switch: they appear without the emerge. */
  readonly animate: boolean;
  readonly onSettled: () => void;
  /** Call once the leaving item may unmount. */
  readonly onLeft: () => void;
}

export interface DynamicItemDecorator {
  /** Wraps every slot, anchor, panel and page item. */
  readonly wrap?: (item: DynamicItem, children: ReactNode) => ReactNode;
  /** What an item that threw renders instead; the first decorator that returns one wins. */
  readonly renderError?: (item: DynamicItem, error: unknown, retry: () => void) => ReactNode;
  /** Plays a leaving motion and calls `item.onLeft()`; the registry waits for it. */
  readonly animatesLeaving?: boolean;
}

/** `@dynamic/host`'s `motion` and `<Emerge>`, which WP-E backs. */
export interface DynamicMotion {
  readonly emerge: (el: Element, options?: { readonly from?: Element | DOMRect }) => Promise<void>;
  readonly melt: (el: Element) => Promise<void>;
  readonly wave: (target?: Element | DOMRect) => Promise<void>;
  readonly Emerge: (props: {
    readonly children: ReactNode;
    readonly delayMs?: number;
  }) => ReactNode;
}

export type DynamicSwapKind = "css" | "override" | "revert" | "scene";
export type DynamicSwapTransition = (swap: () => void, kind: DynamicSwapKind) => Promise<void>;

function extensionList<T>() {
  const items: T[] = [];
  return {
    add(item: T): () => void {
      if (!items.includes(item)) items.push(item);
      return () => {
        const at = items.indexOf(item);
        if (at >= 0) items.splice(at, 1);
      };
    },
    read: (): ReadonlyArray<T> => items,
  };
}

const itemDecorators = extensionList<DynamicItemDecorator>();
const hostLayers = extensionList<ComponentType>();
const motions = extensionList<DynamicMotion>();
const swapTransitions = extensionList<DynamicSwapTransition>();

/** Stand-ins for WP-C's registration functions. They hold the value so the install is testable. */
export const registerItemDecorator = itemDecorators.add;
export const readItemDecorators = itemDecorators.read;
export const registerDynamicHostLayer = hostLayers.add;
export const readDynamicHostLayers = hostLayers.read;
export const registerDynamicMotion = motions.add;
export const registerSwapTransition = swapTransitions.add;

// ── Commands (WP-C's `commands.ts`) ──────────────────────────────────────────────

const dynamicUiCommandRpc = createEnvironmentRpcCommand(connectionAtomRuntime, {
  label: "dynamic-ui:command",
  tag: WS_METHODS.dynamicUiCommand,
});

const dynamicUiGetSourceRpc = createEnvironmentRpcCommand(connectionAtomRuntime, {
  label: "dynamic-ui:get-source",
  tag: WS_METHODS.dynamicUiGetSource,
});

export interface DynamicCommandFailure {
  readonly code: DynamicUiError["code"] | null;
  readonly message: string;
  readonly error: DynamicUiError | null;
}

export type DynamicOutcome<A> =
  | { readonly ok: true; readonly value: A }
  | { readonly ok: false; readonly failure: DynamicCommandFailure };

/** Everything the UX asks of the engine. Tests and stories pass their own through context. */
export interface DynamicUxEngine {
  readonly canWrite: boolean;
  readonly command: (command: DynamicUiCommand) => Promise<DynamicOutcome<DynamicUiCommandResult>>;
  readonly getSource: (
    modId: string,
    revision: number,
  ) => Promise<DynamicOutcome<DynamicUiGetSourceResult>>;
}

export const DynamicUxEngineContext = createContext<DynamicUxEngine | null>(null);

function noEnvironmentFailure(): DynamicCommandFailure {
  return {
    code: "E_UNAVAILABLE",
    message: m(msg("This window is not connected to its own environment.")),
    error: null,
  };
}

const isDynamicUiError = Schema.is(DynamicUiError);

function toFailure(cause: unknown): DynamicCommandFailure {
  if (isDynamicUiError(cause)) return { code: cause.code, message: cause.message, error: cause };
  if (cause instanceof Error) return { code: null, message: cause.message, error: null };
  return { code: null, message: String(cause), error: null };
}

function settle<A, E>(result: AtomCommandResult<A, E>): DynamicOutcome<A> {
  if (result._tag === "Success") return { ok: true, value: result.value };
  if (isAtomCommandInterrupted(result)) {
    return { ok: false, failure: { code: null, message: m(msg("Cancelled.")), error: null } };
  }
  return { ok: false, failure: toFailure(squashAtomCommandFailure(result)) };
}

export function useDynamicUxEngine(): DynamicUxEngine {
  const provided = useContext(DynamicUxEngineContext);
  const environmentId = useAtomValue(localEnvironmentIdAtom);
  const canWrite = useAtomValue(dynamicUiCommandRpc.permissionAtom(environmentId));
  const runCommand = useAtomCommand(dynamicUiCommandRpc, { reportFailure: false });
  const runGetSource = useAtomCommand(dynamicUiGetSourceRpc, { reportFailure: false });
  if (provided) return provided;
  return {
    canWrite,
    command: async (input) => {
      if (environmentId === null) return { ok: false, failure: noEnvironmentFailure() };
      return settle(await runCommand({ environmentId, input }));
    },
    getSource: async (modId, revision) => {
      if (environmentId === null) return { ok: false, failure: noEnvironmentFailure() };
      return settle(await runGetSource({ environmentId, input: { modId, revision } }));
    },
  };
}
