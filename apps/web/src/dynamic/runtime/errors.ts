import type { DynamicRuntimeError, DynamicRuntimeErrorPhase } from "@t3tools/contracts";
import { DYNAMIC_MOD_LIMITS } from "@t3tools/contracts";

/**
 * Error attribution. Every mod file carries `//# sourceURL=dynamic-mod://<id>/<revision>/<path>`
 * and keeps its TSX line numbers, so a stack frame or an `error` event's filename names the mod,
 * file and line without source maps.
 */

const DYNAMIC_SOURCE_URL_PREFIX = "dynamic-mod://";

export interface DynamicSourceLocation {
  readonly modId: string;
  readonly revision: number;
  readonly file: string;
  readonly line?: number;
  readonly column?: number;
}

const SOURCE_URL = /dynamic-mod:\/\/([a-z0-9][a-z0-9-]*)\/(\d+)\/([^\s:()]+)(?::(\d+))?(?::(\d+))?/;

export function dynamicSourceUrl(modId: string, revision: number, path: string): string {
  return `${DYNAMIC_SOURCE_URL_PREFIX}${modId}/${revision}/${path}`;
}

/** The first `dynamic-mod://` location in a stack, a filename or a component stack. */
export function findDynamicSource(text: string | null | undefined): DynamicSourceLocation | null {
  if (!text) return null;
  const match = SOURCE_URL.exec(text);
  if (!match) return null;
  const [, modId, revision, file, line, column] = match;
  return {
    modId: modId!,
    revision: Number(revision),
    file: file!,
    ...(line === undefined ? {} : { line: Number(line) }),
    ...(column === undefined ? {} : { column: Number(column) }),
  };
}

const errorStack = (error: unknown): string | null =>
  error instanceof Error && typeof error.stack === "string" ? error.stack : null;

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message || error.name;
  if (typeof error === "string") return error;
  try {
    return JSON.stringify(error) ?? String(error);
  } catch {
    return String(error);
  }
}

// Production React replaces its messages with codes; these are the ones mods hit most.
const RUNTIME_HINTS: ReadonlyArray<readonly [RegExp, string]> = [
  [
    /Invalid hook call|Minified React error #321/,
    "Hooks run only at the top of a component. Import React from 'react', never bundle your own.",
  ],
  [
    /Objects are not valid as a React child|Minified React error #31\b/,
    "Rendered a plain object. Render a string, number or element instead.",
  ],
  [
    /getSnapshot should be cached|Minified React error #185|Maximum update depth/,
    "A state update runs on every render. Derive values in render and update state only in handlers.",
  ],
  [
    /Rendered (?:more|fewer) hooks|Minified React error #(?:300|310)\b/,
    "A hook runs conditionally. Call every hook unconditionally, in the same order on each render.",
  ],
  [
    /is not a function|is not defined/,
    "Check the import's name against ui_guide topic api; names are case-sensitive.",
  ],
];

function runtimeHint(message: string): string | undefined {
  return RUNTIME_HINTS.find(([pattern]) => pattern.test(message))?.[1];
}

const truncate = (text: string, max: number) =>
  text.length <= max ? text : `${text.slice(0, max - 1)}…`;

/** A wire error for `error`, located through its stack when it came from mod code. */
export function toRuntimeError(
  error: unknown,
  phase: DynamicRuntimeErrorPhase,
  extra: {
    readonly componentStack?: string | null | undefined;
    readonly contributionKey?: string;
    readonly location?: DynamicSourceLocation | null;
  } = {},
): DynamicRuntimeError {
  const message = truncate(errorMessage(error), 2000);
  const location =
    extra.location ??
    findDynamicSource(errorStack(error)) ??
    findDynamicSource(extra.componentStack ?? null);
  const hint = runtimeHint(message);
  return {
    phase,
    message,
    ...(location ? { file: truncate(location.file, 256) } : {}),
    ...(location?.line === undefined ? {} : { line: location.line }),
    ...(location?.column === undefined ? {} : { column: location.column }),
    ...(extra.componentStack
      ? { componentStack: truncate(extra.componentStack.trim(), 4000) }
      : {}),
    ...(extra.contributionKey ? { contributionKey: truncate(extra.contributionKey, 600) } : {}),
    count: 1,
    ...(hint ? { hint } : {}),
  };
}

const sameError = (a: DynamicRuntimeError, b: DynamicRuntimeError) =>
  a.phase === b.phase &&
  a.message === b.message &&
  a.file === b.file &&
  a.line === b.line &&
  a.contributionKey === b.contributionKey;

/** Adds `error` to `errors`, newest first, counting repeats instead of listing them again. */
export function mergeRuntimeError<E extends DynamicRuntimeError>(
  errors: ReadonlyArray<E>,
  error: E,
): ReadonlyArray<E> {
  const previous = errors.find((entry) => sameError(entry, error));
  const merged = previous ? { ...error, count: previous.count + error.count } : error;
  return [merged, ...errors.filter((entry) => entry !== previous)].slice(
    0,
    DYNAMIC_MOD_LIMITS.reportErrors,
  );
}

export interface AttributedError {
  readonly location: DynamicSourceLocation;
  readonly error: DynamicRuntimeError;
}

/** Attributes an uncaught `error` or `unhandledrejection` event to a mod, or returns null. */
function attributeWindowError(event: Event): AttributedError | null {
  if (event.type === "unhandledrejection") {
    const reason = (event as PromiseRejectionEvent).reason;
    const location = findDynamicSource(errorStack(reason));
    return location ? { location, error: toRuntimeError(reason, "async", { location }) } : null;
  }
  const errorEvent = event as ErrorEvent;
  const fromFile = findDynamicSource(errorEvent.filename);
  const location = fromFile
    ? {
        ...fromFile,
        ...(errorEvent.lineno ? { line: errorEvent.lineno } : {}),
        ...(errorEvent.colno ? { column: errorEvent.colno } : {}),
      }
    : findDynamicSource(errorStack(errorEvent.error));
  if (!location) return null;
  return {
    location,
    error: toRuntimeError(errorEvent.error ?? errorEvent.message, "async", { location }),
  };
}

/** Listens for uncaught mod errors on `target` until the returned function runs. */
export function installWindowErrorAttribution(
  target: Window,
  onError: (attributed: AttributedError) => void,
): () => void {
  const listener = (event: Event) => {
    const attributed = attributeWindowError(event);
    if (attributed) onError(attributed);
  };
  target.addEventListener("error", listener, true);
  target.addEventListener("unhandledrejection", listener, true);
  return () => {
    target.removeEventListener("error", listener, true);
    target.removeEventListener("unhandledrejection", listener, true);
  };
}
