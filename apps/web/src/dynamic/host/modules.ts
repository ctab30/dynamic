import * as AtomReact from "@effect/atom-react";
import { resolveDynamicSpecifier } from "@t3tools/shared/dynamic/catalog";
import * as Schema from "effect/Schema";
import * as React from "react";
import * as ReactDom from "react-dom";
import * as ReactJsxRuntime from "react/jsx-runtime";

import * as Glass from "./glass";

/**
 * The module table behind a mod's `require` (docs/dynamic/ENGINE_SPEC.md §4.1, §5.2). React and
 * friends are the app's own instances. UI, icon and app modules load lazily and are preloaded
 * before a mod runs, so `require` stays synchronous.
 */

const STATIC_MODULES: Readonly<Record<string, unknown>> = {
  react: React,
  "react/jsx-runtime": ReactJsxRuntime,
  "react-dom": ReactDom,
  "@effect/atom-react": AtomReact,
};

type ModuleLoader = () => Promise<unknown>;

const uiModules: Record<string, ModuleLoader> = import.meta.glob([
  "../../components/ui/*.tsx",
  "!../../components/ui/*.test.tsx",
  "!../../components/ui/*.browser.test.tsx",
]);

// Any app module, so mods with `internal` see the real singletons. Prefer @dynamic/host: these
// paths change whenever T3 Code does.
const appModules: Record<string, ModuleLoader> = import.meta.glob([
  "../../components/**/*.{ts,tsx}",
  "../../state/**/*.ts",
  "../../hooks/**/*.ts",
  "../../lib/**/*.ts",
  "../../rpc/**/*.ts",
  "!**/*.test.*",
  "!**/*.browser.*",
  "!**/*.stories.*",
  "!**/*.d.ts",
]);

const loadIcons = () => import("lucide-react");

function loaderFor(specifier: string): ModuleLoader | null {
  const resolution = resolveDynamicSpecifier(specifier);
  if (resolution === null) return null;
  switch (resolution.kind) {
    case "icons":
      return loadIcons;
    case "ui":
      if (resolution.subpath === "glass") return async () => Glass;
      return uiModules[`../../components/ui/${resolution.subpath}.tsx`] ?? null;
    case "app": {
      const base = `../../${resolution.subpath}`;
      for (const candidate of [
        `${base}.ts`,
        `${base}.tsx`,
        `${base}/index.ts`,
        `${base}/index.tsx`,
      ]) {
        const loader = appModules[candidate];
        if (loader) return loader;
      }
      return null;
    }
    default:
      return null;
  }
}

/** Modules a bundle requires by name: sucrase writes each import as `require('<specifier>')`. */
export function requiredSpecifiers(files: Readonly<Record<string, string>>): Set<string> {
  const specifiers = new Set<string>();
  const pattern = /\brequire\(\s*(['"])([^'"\n]+)\1\s*\)/g;
  for (const code of Object.values(files)) {
    for (const match of code.matchAll(pattern)) specifiers.add(match[2]!);
  }
  return specifiers;
}

export class DynamicModuleNotFoundError extends Schema.TaggedError<DynamicModuleNotFoundError>()(
  "DynamicModuleNotFoundError",
  { specifier: Schema.String },
) {
  override get message(): string {
    return `No module named "${this.specifier}" is available to mods.`;
  }
}

/**
 * Loads the lazy modules among `specifiers`. Unknown or missing ones fail here, before the mod
 * runs, with the specifier in the message.
 */
export async function preloadHostModules(
  specifiers: Iterable<string>,
): Promise<ReadonlyMap<string, unknown>> {
  const loaded = new Map<string, unknown>();
  await Promise.all(
    [...specifiers].map(async (specifier) => {
      if (specifier.startsWith(".") || specifier === "@dynamic/host") return;
      if (Object.hasOwn(STATIC_MODULES, specifier)) return;
      const loader = loaderFor(specifier);
      if (loader === null) {
        throw new DynamicModuleNotFoundError({ specifier });
      }
      loaded.set(specifier, await loader());
    }),
  );
  return loaded;
}

/** The synchronous lookup `require` uses after `preloadHostModules`. */
export function hostModule(
  specifier: string,
  preloaded: ReadonlyMap<string, unknown>,
): { readonly value: unknown } | null {
  if (Object.hasOwn(STATIC_MODULES, specifier)) return { value: STATIC_MODULES[specifier] };
  return preloaded.has(specifier) ? { value: preloaded.get(specifier) } : null;
}

/** Loaded lucide icons by PascalCase name, for panel and page icons. */
export async function loadIconComponents(): Promise<Readonly<Record<string, unknown>>> {
  return (await loadIcons()) as Readonly<Record<string, unknown>>;
}
