import type {
  DynamicIndexView,
  DynamicLibraryMod,
  DynamicLiveMod,
  DynamicUiCommand,
  DynamicUiIndex,
} from "@t3tools/contracts";
import type { ReactNode } from "react";
import { vi } from "vite-plus/test";

import { AppAtomRegistryProvider, appAtomRegistry } from "../../rpc/atomRegistry";
import { liveIndexAtom } from "../store";
import { type DynamicUxEngine, DynamicUxEngineContext } from "./engine";
import { dismissReceipt } from "./receipt";

const FIXTURE_AT = "2026-12-11T00:00:00.000Z";

export const ORIGINAL_VIEW: DynamicIndexView = {
  id: "original",
  name: "Original",
  builtIn: "original",
  modCount: 0,
  updatedAt: FIXTURE_AT,
} as DynamicIndexView;

export function fixtureView(id: string, name: string, modCount: number): DynamicIndexView {
  return { id, name, modCount, updatedAt: FIXTURE_AT } as DynamicIndexView;
}

export function fixtureLiveMod(
  id: string,
  name: string,
  state: DynamicLiveMod["state"],
): DynamicLiveMod {
  return {
    id,
    name,
    revision: 1,
    bundleHash: "a".repeat(64),
    contributes: [{ kind: "slot", slot: "sidebar.footer", export: "Widget" }],
    capabilities: [],
    state,
    status: "ok",
    origin: { kind: "agent", at: FIXTURE_AT },
  } as DynamicLiveMod;
}

export function fixtureLibraryMod(
  id: string,
  name: string,
  overrides: Partial<DynamicLibraryMod> = {},
): DynamicLibraryMod {
  return {
    id,
    name,
    headRevision: 1,
    status: "ok",
    disabled: false,
    inViews: [],
    origin: { kind: "agent", at: FIXTURE_AT },
    ...overrides,
  } as DynamicLibraryMod;
}

/** An index with the given live mods; mods that are not kept become `add` draft entries. */
export function fixtureIndex(input: {
  readonly live?: ReadonlyArray<DynamicLiveMod>;
  readonly views?: ReadonlyArray<DynamicIndexView>;
  readonly activeViewId?: string;
  readonly library?: ReadonlyArray<DynamicLibraryMod>;
}): DynamicUiIndex {
  const live = input.live ?? [];
  return {
    seq: 1,
    modsEnabled: true,
    agentsMayChangeUi: true,
    activeViewId: input.activeViewId ?? "original",
    views: [...(input.views ?? [ORIGINAL_VIEW])],
    live: [...live],
    draft: live
      .filter((mod) => mod.state !== "kept")
      .map((mod) => ({ op: "add", modId: mod.id, name: mod.name, at: FIXTURE_AT })),
    library: [...(input.library ?? [])],
    policies: { capabilities: {}, mods: {} },
  } as DynamicUiIndex;
}

/**
 * Publishes `index` as the live index and records the commands the UX sends, with a fake engine
 * that accepts every one. Acquire it with `using` so the index and receipt reset after the test.
 */
export function setupDynamicUx(
  index: DynamicUiIndex,
  options: { readonly getSource?: DynamicUxEngine["getSource"] } = {},
) {
  const command = vi.fn<DynamicUxEngine["command"]>(async () => ({
    ok: true as const,
    value: { seq: index.seq + 1 },
  }));
  const engine: DynamicUxEngine = {
    canWrite: true,
    command,
    getSource:
      options.getSource ??
      (async () => ({
        ok: false,
        // oxlint-disable-next-line t3code/no-untranslated-copy -- test fixture text, never shown in the app
        failure: { code: null, message: "No source in this test.", error: null },
      })),
  };
  appAtomRegistry.set(liveIndexAtom, index);
  return {
    command,
    sent: (): ReadonlyArray<DynamicUiCommand> => command.mock.calls.map(([input]) => input),
    wrap: (ui: ReactNode) => (
      <AppAtomRegistryProvider>
        <DynamicUxEngineContext value={engine}>{ui}</DynamicUxEngineContext>
      </AppAtomRegistryProvider>
    ),
    [Symbol.dispose]() {
      dismissReceipt();
      appAtomRegistry.set(liveIndexAtom, null);
    },
  };
}
