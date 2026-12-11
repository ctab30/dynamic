import { RegistryContext } from "@effect/atom-react";
import {
  DYNAMIC_EMPTY_POLICIES,
  type DynamicCapability,
  type DynamicContribution,
  type DynamicLiveMod,
  type DynamicModOrigin,
  type DynamicModState,
  type DynamicPolicies,
  type DynamicRuntimeError,
  type DynamicUiGetBundleResult,
  type DynamicUiIndex,
  type DynamicUiReport,
} from "@t3tools/contracts";
import { DYNAMIC_OVERRIDES, DYNAMIC_SLOTS } from "@t3tools/shared/dynamic/catalog";
import type { Json } from "@t3tools/shared/dynamic/hostApi";
import { useAtomValue } from "@effect/atom-react";
import { AtomRegistry } from "effect/reactivity";
import type { ReactNode } from "react";

import { render, type RenderOptions, type Screen } from "../../../test/render";
import { DynamicHost } from "../slots/DynamicHost";
import { DynamicModPage, DynamicModSettings } from "../slots/DynamicModPage";
import { DynamicPanelSurface } from "../slots/DynamicPanelSurface";
import { DynamicSlot } from "../slots/DynamicSlot";
import { overridable } from "../slots/overridable";
import { useDynamicPaletteItems } from "../slots/useDynamicPaletteItems";
import { liveIndexAtom, modRuntimeAtom, surfacesAtom } from "../store";
import { dynamicSourceUrl } from "./errors";
import { DYNAMIC_MODULE_PARAMETERS } from "./loader";
import { createDynamicRuntime, type DynamicRuntime } from "./registry";

/**
 * The mount harness (docs/dynamic/ENGINE_SPEC.md §14, WP-B's examples test): loads mods through
 * the real registry, loader and boundaries against an in-memory server, renders every slot, a
 * stub for every override target, every panel, page and settings surface and the palette rows,
 * and resolves once each mod's Mounted report arrives.
 */

export interface TestMod {
  readonly id: string;
  readonly name?: string;
  readonly revision?: number;
  readonly contributes: ReadonlyArray<DynamicContribution>;
  readonly capabilities?: ReadonlyArray<DynamicCapability>;
  /** Compiled files by path, as `dynamicUi.getBundle` returns them. See `compiledModule`. */
  readonly files: Readonly<Record<string, string>>;
  /** The file evaluated first, as the manifest names it; defaults to `mod.tsx`. */
  readonly entry?: string;
  readonly css?: string | null;
  readonly state?: DynamicModState;
  readonly origin?: DynamicModOrigin["kind"];
}

/** Wraps a CommonJS body the way the server compiler does, with its `dynamic-mod://` URL. */
export function compiledModule(
  cjs: string,
  source: { readonly modId: string; readonly revision: number; readonly path: string },
): string {
  return `export default function(${DYNAMIC_MODULE_PARAMETERS.join(",")}){${cjs}\n}\n//# sourceURL=${dynamicSourceUrl(source.modId, source.revision, source.path)}`;
}

type MountedReport = Extract<DynamicUiReport, { readonly _tag: "Mounted" }>;

export interface ModTestHarness extends AsyncDisposable {
  readonly screen: Screen;
  readonly registry: AtomRegistry.AtomRegistry;
  readonly runtime: DynamicRuntime;
  /** Every report the runtime sent, in order. */
  readonly reports: ReadonlyArray<DynamicUiReport>;
  /** Resolves with the Mounted report of `modId` (at `revision`, when given). */
  mounted(modId: string, revision?: number): Promise<MountedReport>;
  /** Runtime errors this client recorded for `modId`, newest first (the Errors reports batch them). */
  errors(modId: string): ReadonlyArray<DynamicRuntimeError>;
  /** Pushes a new index with `mods` live and waits for the registry to apply it. */
  setMods(mods: ReadonlyArray<TestMod>): Promise<void>;
  /** Values `useModState` wrote, by mod. */
  readonly storage: ReadonlyMap<string, ReadonlyMap<string, Json>>;
}

export interface MountModOptions extends RenderOptions {
  /** Rendered instead of the default stage of every slot and override stub. */
  readonly children?: ReactNode;
  readonly policies?: DynamicPolicies;
  /** Settles the mount report; defaults to two animation frames. */
  readonly settle?: () => Promise<void>;
}

/** Stand-ins for the override targets: each renders its id and passes clicks through. */
const OVERRIDE_STUBS = DYNAMIC_OVERRIDES.map(({ id }) => ({
  id,
  Component: overridable(id, function OverrideStub(props: { readonly label?: string }) {
    return <div data-testid={`override:${id}`}>{props.label ?? id}</div>;
  }),
}));

const TEST_THREAD_REF = Object.freeze({ environmentId: "test-env", threadId: "test-thread" });

/** Every loaded panel, page and settings contribution, open at once. */
function DynamicTestSurfaces() {
  const { panels, pages, settings } = useAtomValue(surfacesAtom);
  const settingsMods = [...new Set(settings.map((entry) => entry.modId))];
  return (
    <>
      {panels.map((panel) => (
        <section key={panel.key} data-testid={`panel:${panel.modId}/${panel.panelId}`}>
          <DynamicPanelSurface modId={panel.modId} panelId={panel.panelId} />
        </section>
      ))}
      {pages.map((page) => (
        <section key={page.key} data-testid={`page:${page.modId}/${page.pageId}`}>
          <DynamicModPage modId={page.modId} path={page.pageId} />
        </section>
      ))}
      {settingsMods.map((modId) => (
        <section key={modId} data-testid={`settings:${modId}`}>
          <DynamicModSettings modId={modId} />
        </section>
      ))}
    </>
  );
}

/** The palette rows the mods add, as buttons. */
function DynamicTestPalette() {
  const items = useDynamicPaletteItems();
  return (
    <nav data-testid="dynamic-test-palette">
      {items.map((item) => (
        <button key={item.value} type="button" onClick={() => void item.run()}>
          {item.title}
        </button>
      ))}
    </nav>
  );
}

/** Every slot, override target and mod surface, as the app would place them. */
function DynamicTestStage() {
  return (
    <div data-testid="dynamic-test-stage">
      {DYNAMIC_SLOTS.map(({ id }) => (
        <section key={id} data-testid={`slot:${id}`}>
          <DynamicSlot name={id} context={{ threadRef: TEST_THREAD_REF, isDraft: false }} />
        </section>
      ))}
      {OVERRIDE_STUBS.map(({ id, Component }) => (
        <Component key={id} />
      ))}
      <DynamicTestSurfaces />
      <DynamicTestPalette />
      <DynamicHost />
    </div>
  );
}

async function bundleHash(mod: TestMod, revision: number): Promise<string> {
  const text = JSON.stringify([mod.id, revision, mod.files, mod.css ?? null]);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function mountModForTest(
  mods: TestMod | ReadonlyArray<TestMod>,
  options: MountModOptions = {},
): Promise<ModTestHarness> {
  const registry = AtomRegistry.make();
  const bundles = new Map<string, DynamicUiGetBundleResult>();
  const reports: DynamicUiReport[] = [];
  const waiters = new Set<(report: DynamicUiReport) => void>();
  const storage = new Map<string, Map<string, Json>>();
  let seq = 0;
  let policies = options.policies ?? DYNAMIC_EMPTY_POLICIES;

  const runtime = createDynamicRuntime({
    registry,
    transport: {
      getBundle: async (hash) => {
        const bundle = bundles.get(hash);
        if (!bundle) throw new Error(`No bundle ${hash}.`);
        return bundle;
      },
      report: (report) => {
        reports.push(report);
        for (const waiter of waiters) waiter(report);
      },
      storage: {
        get: async (modId) => Object.fromEntries(storage.get(modId) ?? []),
        set: async (modId, key, value) => {
          const values = storage.get(modId) ?? new Map<string, Json>();
          if (value === null) values.delete(key);
          else values.set(key, value);
          storage.set(modId, values);
        },
      },
      allowForMod: async (modId, capability) => {
        policies = {
          ...policies,
          mods: { ...policies.mods, [modId]: { ...policies.mods[modId], [capability]: "allow" } },
        };
      },
    },
    ...(options.settle ? { settle: options.settle } : {}),
  });

  const setMods = async (next: ReadonlyArray<TestMod>) => {
    const live: DynamicLiveMod[] = [];
    for (const mod of next) {
      const revision = mod.revision ?? 1;
      const hash = await bundleHash(mod, revision);
      bundles.set(hash, {
        entry: mod.entry ?? "mod.tsx",
        files: { ...mod.files },
        css: mod.css ?? null,
      });
      live.push({
        id: mod.id,
        name: mod.name ?? mod.id,
        revision,
        bundleHash: hash,
        contributes: mod.contributes,
        capabilities: mod.capabilities ?? [],
        state: mod.state ?? "kept",
        status: "ok",
        origin: { kind: mod.origin ?? "agent", at: new Date(0).toISOString() },
      });
    }
    seq += 1;
    const index: DynamicUiIndex = {
      seq,
      modsEnabled: true,
      agentsMayChangeUi: true,
      activeViewId: "original",
      views: [],
      live,
      draft: [],
      library: [],
      policies,
    };
    registry.set(liveIndexAtom, index);
    await runtime.sync(index, { active: true });
  };

  const findMounted = (modId: string, revision: number | undefined) =>
    reports.find(
      (report): report is MountedReport =>
        report._tag === "Mounted" &&
        report.modId === modId &&
        (revision === undefined || report.revision === revision),
    );

  const { children, policies: _policies, settle: _settle, ...renderOptions } = options;
  const screen = await render(
    <RegistryContext.Provider value={registry}>
      {children ?? <DynamicTestStage />}
    </RegistryContext.Provider>,
    renderOptions,
  );

  const harness: ModTestHarness = {
    screen,
    registry,
    runtime,
    reports,
    storage,
    mounted: (modId, revision) => {
      const existing = findMounted(modId, revision);
      if (existing) return Promise.resolve(existing);
      return new Promise((resolve) => {
        const waiter = () => {
          const found = findMounted(modId, revision);
          if (!found) return;
          waiters.delete(waiter);
          resolve(found);
        };
        waiters.add(waiter);
      });
    },
    errors: (modId) => registry.get(modRuntimeAtom(modId)).errors,
    setMods,
    async [Symbol.asyncDispose]() {
      try {
        runtime.dispose();
      } finally {
        await screen[Symbol.asyncDispose]();
      }
    },
  };

  try {
    await setMods(Array.isArray(mods) ? mods : [mods as TestMod]);
  } catch (error) {
    await harness[Symbol.asyncDispose]();
    throw error;
  }
  return harness;
}
