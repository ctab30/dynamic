import { dynamicContributionKey, type DynamicContribution } from "@t3tools/contracts";
import * as Schema from "effect/Schema";

/**
 * Loads one revision of a mod (docs/dynamic/ENGINE_SPEC.md §4.2). The server compiles each file
 * to a CommonJS body wrapped as a blob ES module whose default export takes `require`, `exports`,
 * `module` and the shadowed timers. The code starts on line 1, so stack lines are TSX lines.
 */

export type DynamicModuleFactory = (
  require: (specifier: string) => unknown,
  exports: Record<string, unknown>,
  module: { exports: Record<string, unknown> },
  setTimeout: Window["setTimeout"],
  setInterval: Window["setInterval"],
  clearTimeout: Window["clearTimeout"],
  clearInterval: Window["clearInterval"],
  requestAnimationFrame: Window["requestAnimationFrame"],
  cancelAnimationFrame: Window["cancelAnimationFrame"],
) => void;

/** The parameter list of the wrapper the compiler emits, in order. */
export const DYNAMIC_MODULE_PARAMETERS = [
  "require",
  "exports",
  "module",
  "setTimeout",
  "setInterval",
  "clearTimeout",
  "clearInterval",
  "requestAnimationFrame",
  "cancelAnimationFrame",
] as const;

/** A revision that cannot load (`load`) or whose exports do not match its manifest (`link`). */
export class DynamicLoadError extends Schema.TaggedError<DynamicLoadError>()("DynamicLoadError", {
  phase: Schema.Literals(["load", "link"]),
  message: Schema.String,
}) {}

export const isDynamicLoadError = Schema.is(DynamicLoadError);

// ── Timers ───────────────────────────────────────────────────────────────────────

/** The timers a mod's code sees. They are cleared when the revision unloads. */
export interface ModTimers {
  readonly setTimeout: Window["setTimeout"];
  readonly setInterval: Window["setInterval"];
  readonly clearTimeout: Window["clearTimeout"];
  readonly clearInterval: Window["clearInterval"];
  readonly requestAnimationFrame: Window["requestAnimationFrame"];
  readonly cancelAnimationFrame: Window["cancelAnimationFrame"];
  /** Timers and frames still scheduled. */
  active(): number;
  dispose(): void;
}

export function createModTimers(target: Window, onError: (error: unknown) => void): ModTimers {
  const timeouts = new Set<number>();
  const intervals = new Set<number>();
  const frames = new Set<number>();
  let disposed = false;
  const invoke = (handler: unknown, args: ReadonlyArray<unknown>) => {
    if (typeof handler !== "function") return;
    try {
      handler(...args);
    } catch (error) {
      onError(error);
    }
  };
  const setTimeout = ((handler: unknown, delay?: number, ...args: unknown[]) => {
    if (disposed) return 0;
    const id = target.setTimeout(() => {
      timeouts.delete(id);
      invoke(handler, args);
    }, delay);
    timeouts.add(id);
    return id;
  }) as Window["setTimeout"];
  const setInterval = ((handler: unknown, delay?: number, ...args: unknown[]) => {
    if (disposed) return 0;
    const id = target.setInterval(() => invoke(handler, args), delay);
    intervals.add(id);
    return id;
  }) as Window["setInterval"];
  const requestAnimationFrame: Window["requestAnimationFrame"] = (callback) => {
    if (disposed) return 0;
    const id = target.requestAnimationFrame((time) => {
      frames.delete(id);
      invoke(callback, [time]);
    });
    frames.add(id);
    return id;
  };
  return {
    setTimeout,
    setInterval,
    clearTimeout: (id) => {
      if (id === undefined) return;
      timeouts.delete(id);
      target.clearTimeout(id);
    },
    clearInterval: (id) => {
      if (id === undefined) return;
      intervals.delete(id);
      target.clearInterval(id);
    },
    requestAnimationFrame,
    cancelAnimationFrame: (id) => {
      frames.delete(id);
      target.cancelAnimationFrame(id);
    },
    active: () => timeouts.size + intervals.size + frames.size,
    dispose() {
      disposed = true;
      for (const id of timeouts) target.clearTimeout(id);
      for (const id of intervals) target.clearInterval(id);
      for (const id of frames) target.cancelAnimationFrame(id);
      timeouts.clear();
      intervals.clear();
      frames.clear();
    },
  };
}

// ── Import ───────────────────────────────────────────────────────────────────────

/** Imports each compiled file as a blob module and keeps its wrapper. */
export async function importModuleFactories(
  files: Readonly<Record<string, string>>,
): Promise<Record<string, DynamicModuleFactory>> {
  const entries = await Promise.all(
    Object.entries(files).map(async ([path, code]) => {
      const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
      try {
        const namespace = (await import(/* @vite-ignore */ url)) as { default?: unknown };
        if (typeof namespace.default !== "function") {
          throw new DynamicLoadError({
            phase: "load",
            message: `${path} is not a compiled mod module.`,
          });
        }
        return [path, namespace.default as DynamicModuleFactory] as const;
      } catch (error) {
        if (isDynamicLoadError(error)) throw error;
        throw new DynamicLoadError({
          phase: "load",
          message: `Could not load ${path}: ${String(error)}`,
        });
      } finally {
        URL.revokeObjectURL(url);
      }
    }),
  );
  return Object.fromEntries(entries);
}

// ── Evaluate ─────────────────────────────────────────────────────────────────────

const normalize = (segments: ReadonlyArray<string>) => {
  const out: string[] = [];
  for (const segment of segments) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      if (out.length === 0) return null;
      out.pop();
    } else {
      out.push(segment);
    }
  }
  return out.join("/");
};

/** The bundle path a relative `require` from `from` names, trying the usual extensions. */
export function resolveModPath(
  from: string,
  specifier: string,
  paths: ReadonlySet<string>,
): string | null {
  const directory = from.split("/").slice(0, -1);
  const base = normalize([...directory, ...specifier.split("/")]);
  if (base === null) return null;
  for (const candidate of [
    base,
    `${base}.tsx`,
    `${base}.ts`,
    `${base}.json`,
    `${base}/index.tsx`,
    `${base}/index.ts`,
  ]) {
    if (paths.has(candidate)) return candidate;
  }
  return null;
}

export interface EvaluateModInput {
  readonly entry: string;
  readonly factories: Readonly<Record<string, DynamicModuleFactory>>;
  /** A host module by specifier, or null when there is none. */
  readonly resolveExternal: (specifier: string) => { readonly value: unknown } | null;
  readonly timers: ModTimers;
}

/**
 * Runs the entry file CommonJS-style: relative files evaluate lazily, once, and cycles see the
 * partly filled `exports`, as in Node. Returns the entry's exports.
 */
export function evaluateMod(input: EvaluateModInput): Record<string, unknown> {
  const paths = new Set(Object.keys(input.factories));
  const cache = new Map<string, { exports: Record<string, unknown> }>();
  const { timers } = input;
  const load = (path: string): Record<string, unknown> => {
    const cached = cache.get(path);
    if (cached) return cached.exports;
    const factory = input.factories[path];
    if (!factory)
      throw new DynamicLoadError({ phase: "load", message: `The bundle has no file ${path}.` });
    const module = { exports: {} as Record<string, unknown> };
    cache.set(path, module);
    const require = (specifier: string): unknown => {
      if (specifier.startsWith("./") || specifier.startsWith("../")) {
        // The manifest's css file is applied as a sheet; an import of it is only a marker.
        if (specifier.endsWith(".css")) return {};
        const target = resolveModPath(path, specifier, paths);
        if (target === null) {
          throw new DynamicLoadError({
            phase: "load",
            message: `Cannot find "${specifier}" from ${path}.`,
          });
        }
        return load(target);
      }
      const external = input.resolveExternal(specifier);
      if (external === null) {
        throw new DynamicLoadError({
          phase: "load",
          message: `No module named "${specifier}" is available to mods.`,
        });
      }
      return external.value;
    };
    factory(
      require,
      module.exports,
      module,
      timers.setTimeout,
      timers.setInterval,
      timers.clearTimeout,
      timers.clearInterval,
      timers.requestAnimationFrame,
      timers.cancelAnimationFrame,
    );
    return module.exports;
  };
  return load(input.entry);
}

// ── Link ─────────────────────────────────────────────────────────────────────────

export interface LinkedContribution {
  readonly key: string;
  readonly contribution: DynamicContribution;
  readonly value: unknown;
}

const RENDER_KINDS = new Set<DynamicContribution["kind"]>([
  "slot",
  "anchor",
  "panel",
  "page",
  "settings",
]);

const isComponentLike = (value: unknown) =>
  typeof value === "function" ||
  (typeof value === "object" && value !== null && "$$typeof" in value);

/** Pairs each declared contribution with its export, or fails naming every missing one. */
export function linkContributions(
  exports: Readonly<Record<string, unknown>>,
  contributes: ReadonlyArray<DynamicContribution>,
): ReadonlyArray<LinkedContribution> {
  const problems: string[] = [];
  const linked = contributes.map((contribution) => {
    const value = exports[contribution.export];
    const renders =
      RENDER_KINDS.has(contribution.kind) ||
      (contribution.kind === "override" && contribution.mode !== "props");
    const ok = renders ? isComponentLike(value) : typeof value === "function";
    if (!ok) {
      problems.push(
        value === undefined
          ? `"${contribution.export}" is not exported by the entry file.`
          : `"${contribution.export}" must be ${renders ? "a component" : "a function"}, got ${typeof value}.`,
      );
    }
    return { key: dynamicContributionKey(contribution), contribution, value };
  });
  if (problems.length > 0)
    throw new DynamicLoadError({ phase: "link", message: problems.join(" ") });
  return linked;
}
