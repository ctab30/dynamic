import {
  type DynamicActor,
  type DynamicCapability,
  type DynamicCapabilityDecisions,
  type DynamicCompileSummary,
  type DynamicContribution,
  type DynamicDiagnostic,
  type DynamicHistorySummary,
  type DynamicLibraryMod,
  type DynamicLiveMod,
  type DynamicModApplyResult,
  type DynamicModManifest,
  type DynamicModOrigin,
  type DynamicModPackage,
  type DynamicModState,
  type DynamicModStatus,
  type DynamicMountClient,
  type DynamicMountReport,
  type DynamicPackage,
  type DynamicPolicyDecision,
  type DynamicProbeResult,
  type DynamicQuarantine,
  type DynamicRuntimeError,
  type DynamicUiCommand,
  type DynamicUiCommandResult,
  type DynamicUiGetBundleResult,
  type DynamicUiGetSourceResult,
  type DynamicUiIndex,
  type DynamicUiReport,
  type DynamicUiStreamEvent,
  type DynamicView,
  type DynamicViewPackage,
  type EnvironmentThemeFile,
  DYNAMIC_MOD_LIMITS,
  DYNAMIC_MOD_PACKAGE_FORMAT,
  DYNAMIC_ORIGINAL_VIEW_ID,
  DYNAMIC_VIEW_PACKAGE_FORMAT,
  DynamicUiError,
  dynamicContributionKey,
} from "@t3tools/contracts";
import { dynamicSlot } from "@t3tools/shared/dynamic/catalog";
import { HOST_MANIFEST } from "@t3tools/shared/dynamic/hostManifest.generated";
import * as Context from "effect/Context";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as PubSub from "effect/PubSub";
import * as Ref from "effect/Ref";
import * as Schema from "effect/Schema";
import * as Semaphore from "effect/Semaphore";
import * as Stream from "effect/Stream";

import * as EnvironmentTheme from "../environmentTheme.ts";
import {
  type CompiledMod,
  type CompileModInput,
  compileMod,
  DYNAMIC_COMPILER_VERSION,
} from "./DynamicModCompiler.ts";
import * as DynamicUiStore from "./DynamicUiStore.ts";
import { type DynamicHistoryEntry, historyStacks, trimHistory } from "./history.ts";
import { modPackageIntegrity, viewPackageIntegrity } from "./packages.ts";
import { DYNAMIC_MOUNT_WAIT_MS, makeProbeBroker } from "./ProbeBroker.ts";
import {
  activePins,
  composedMods,
  coreOf,
  type DynamicCoreState,
  type DynamicModRecord,
  type DynamicPersistedState,
  type DynamicRevisionMeta,
  draftOpFor,
  dropOp,
  foldedPins,
  foldOp,
  INITIAL_DYNAMIC_STATE,
  makeView,
  nextViewName,
  ORIGINAL_VIEW,
  rebaseDraft,
  replaceActivePins,
  setLiveRevision,
} from "./state.ts";
import { canonicalJson, nearestNames } from "./support.ts";

/** Revisions kept per mod besides those a view, the draft or the history window references. */
const KEEP_NEWEST_REVISIONS = 50;
const AGENTS_DISABLED_MESSAGE =
  "The user turned off agent changes to the interface in Settings, Dynamic.";

export interface DynamicApplyModInput {
  readonly id: string;
  /** Required when the mod is new. */
  readonly name?: string | undefined;
  readonly description?: string | undefined;
  /** Required when the mod is new; omitted keeps the head revision's list. */
  readonly contributes?: ReadonlyArray<DynamicContribution> | undefined;
  /** Full files by path, merged over the head revision's files. */
  readonly files?: Readonly<Record<string, string>> | undefined;
  /** Applied in order after `files`; each `find` must match exactly once. */
  readonly edits?:
    | ReadonlyArray<{ readonly file: string; readonly find: string; readonly replace: string }>
    | undefined;
  /** When set and not the head revision, the apply fails with E_CONFLICT. */
  readonly baseRevision?: number | undefined;
  /** Wait up to 4 s for the user's client to report the mount. Defaults to true. */
  readonly wait?: boolean | undefined;
  readonly actor: DynamicActor;
  /** Recorded in the origin of a new agent-made mod. */
  readonly model?: string | undefined;
}

export interface DynamicModHealth {
  readonly id: string;
  readonly name: string;
  readonly headRevision: number;
  /** Null when the mod is not in the live set. */
  readonly liveRevision: number | null;
  readonly state: DynamicModState | null;
  readonly status: DynamicModStatus;
  readonly disabled: boolean;
  readonly quarantine: DynamicQuarantine | null;
  readonly inViews: ReadonlyArray<string>;
  readonly origin: DynamicModOrigin;
  readonly capabilities: ReadonlyArray<DynamicCapability>;
  readonly contributions: ReadonlyArray<string>;
  readonly revisions: ReadonlyArray<{
    readonly revision: number;
    readonly createdAt: string;
    readonly actor: DynamicActor;
    readonly warnings: number;
  }>;
  /** Mapped runtime errors of the shown revision, newest last. */
  readonly errors: ReadonlyArray<DynamicRuntimeError>;
  readonly mounts: ReadonlyArray<DynamicMountReport>;
  readonly source?: {
    readonly revision: number;
    readonly manifest: DynamicModManifest;
    readonly files: Readonly<Record<string, string>>;
  };
}

export interface DynamicUiStatus {
  readonly modsEnabled: boolean;
  readonly agentsMayChangeUi: boolean;
  readonly activeViewId: string;
  readonly clients: ReadonlyArray<DynamicMountClient & { readonly focusedAt: string | null }>;
  readonly mods: ReadonlyArray<DynamicModHealth>;
}

export interface DynamicUiHistoryList {
  /** Newest first. */
  readonly entries: ReadonlyArray<
    DynamicHistorySummary & { readonly kind: DynamicHistoryEntry["kind"] }
  >;
  readonly undo: string | null;
  readonly redo: string | null;
}

export class DynamicUi extends Context.Service<
  DynamicUi,
  {
    readonly applyMod: (
      input: DynamicApplyModInput,
    ) => Effect.Effect<DynamicModApplyResult, DynamicUiError>;
    readonly removeMod: (
      modId: string,
      actor: DynamicActor,
    ) => Effect.Effect<DynamicUiCommandResult, DynamicUiError>;
    readonly keep: (
      modId: string,
      actor: DynamicActor,
    ) => Effect.Effect<DynamicUiCommandResult, DynamicUiError>;
    readonly unkeep: (
      modId: string,
      actor: DynamicActor,
    ) => Effect.Effect<DynamicUiCommandResult, DynamicUiError>;
    readonly revertPending: (
      modId: string,
      actor: DynamicActor,
    ) => Effect.Effect<DynamicUiCommandResult, DynamicUiError>;
    readonly setDisabled: (
      modId: string,
      disabled: boolean,
      actor: DynamicActor,
    ) => Effect.Effect<DynamicUiCommandResult, DynamicUiError>;
    readonly deleteMod: (
      modId: string,
      actor: DynamicActor,
    ) => Effect.Effect<DynamicUiCommandResult, DynamicUiError>;
    readonly restoreRevision: (
      modId: string,
      revision: number,
      actor: DynamicActor,
    ) => Effect.Effect<DynamicUiCommandResult, DynamicUiError>;
    readonly unquarantine: (
      modId: string,
      actor: DynamicActor,
    ) => Effect.Effect<DynamicUiCommandResult, DynamicUiError>;
    readonly discardDraft: (
      actor: DynamicActor,
    ) => Effect.Effect<DynamicUiCommandResult, DynamicUiError>;
    /** Without a name, into the active view; with one (or from Original), into a new view. */
    readonly saveView: (
      name: string | undefined,
      actor: DynamicActor,
    ) => Effect.Effect<DynamicUiCommandResult, DynamicUiError>;
    readonly switchView: (
      viewId: string,
      draft: "save" | "discard" | undefined,
      actor: DynamicActor,
    ) => Effect.Effect<DynamicUiCommandResult, DynamicUiError>;
    readonly renameView: (
      viewId: string,
      name: string,
      actor: DynamicActor,
    ) => Effect.Effect<DynamicUiCommandResult, DynamicUiError>;
    readonly duplicateView: (
      viewId: string,
      name: string | undefined,
      actor: DynamicActor,
    ) => Effect.Effect<DynamicUiCommandResult, DynamicUiError>;
    readonly deleteView: (
      viewId: string,
      actor: DynamicActor,
    ) => Effect.Effect<DynamicUiCommandResult, DynamicUiError>;
    readonly undo: (
      steps: number,
      actor: DynamicActor,
    ) => Effect.Effect<DynamicUiCommandResult, DynamicUiError>;
    readonly redo: (
      steps: number,
      actor: DynamicActor,
    ) => Effect.Effect<DynamicUiCommandResult, DynamicUiError>;
    readonly setModsEnabled: (
      enabled: boolean,
      actor: DynamicActor,
    ) => Effect.Effect<DynamicUiCommandResult, DynamicUiError>;
    readonly setAgentsMayChangeUi: (
      enabled: boolean,
      actor: DynamicActor,
    ) => Effect.Effect<DynamicUiCommandResult, DynamicUiError>;
    readonly setPolicy: (
      input: {
        readonly capability: DynamicCapability;
        readonly decision: DynamicPolicyDecision | null;
        readonly modId?: string | undefined;
      },
      actor: DynamicActor,
    ) => Effect.Effect<DynamicUiCommandResult, DynamicUiError>;
    readonly importPackage: (
      pkg: DynamicPackage,
      actor: DynamicActor,
    ) => Effect.Effect<DynamicUiCommandResult, DynamicUiError>;
    readonly exportPackage: (
      target:
        | { readonly kind: "mod"; readonly modId: string; readonly revision?: number | undefined }
        | { readonly kind: "view"; readonly viewId: string },
    ) => Effect.Effect<DynamicPackage, DynamicUiError>;
    /** The `dynamicUiCommand` RPC: one tagged command to the method above it. */
    readonly command: (
      command: DynamicUiCommand,
      actor: DynamicActor,
    ) => Effect.Effect<DynamicUiCommandResult, DynamicUiError>;
    readonly getBundle: (hash: string) => Effect.Effect<DynamicUiGetBundleResult, DynamicUiError>;
    readonly getSource: (
      modId: string,
      revision: number,
    ) => Effect.Effect<DynamicUiGetSourceResult, DynamicUiError>;
    readonly index: Effect.Effect<DynamicUiIndex>;
    readonly status: (input?: {
      readonly id?: string | undefined;
      readonly revision?: number | undefined;
      readonly includeSource?: boolean | undefined;
    }) => Effect.Effect<DynamicUiStatus, DynamicUiError>;
    readonly history: (limit?: number) => Effect.Effect<DynamicUiHistoryList>;
    /** The `subscribeDynamicUi` stream for one client: index, its probes, and storage writes. */
    readonly streamIndex: (client: {
      readonly clientId: string;
      readonly surface: "desktop" | "web";
      readonly visible: boolean;
      readonly canWrite: boolean;
    }) => Stream.Stream<DynamicUiStreamEvent>;
    readonly recordReport: (input: {
      readonly clientId: string;
      readonly report: DynamicUiReport;
      readonly canWrite: boolean;
    }) => Effect.Effect<void, DynamicUiError>;
    readonly storageGet: (
      modId: string,
    ) => Effect.Effect<{ readonly values: Readonly<Record<string, Schema.Json>> }, DynamicUiError>;
    readonly storageSet: (input: {
      readonly modId: string;
      readonly key: string;
      readonly value: Schema.Json;
    }) => Effect.Effect<void, DynamicUiError>;
    readonly probe: (input: {
      readonly clientId?: string | undefined;
      readonly modId?: string | undefined;
      readonly selector?: string | undefined;
      readonly maxNodes?: number | undefined;
    }) => Effect.Effect<DynamicProbeResult, DynamicUiError>;
    readonly awaitMount: (
      modId: string,
      revision: number,
      timeoutMs?: number,
    ) => Effect.Effect<DynamicMountReport>;
  }
>()("t3/dynamic/DynamicUi") {}

const encodeStorageValues = Schema.encodeSync(
  Schema.fromJsonString(Schema.Record(Schema.String, Schema.Json)),
);

const invalid = (message: string) => new DynamicUiError({ code: "E_INVALID", message });
const notFound = (message: string) => new DynamicUiError({ code: "E_NOT_FOUND", message });

const storageError = (error: DynamicUiStore.DynamicUiStoreError) =>
  Effect.logWarning("dynamic storage failed", {
    operation: error.operation,
    path: error.path,
  }).pipe(
    Effect.andThen(
      Effect.fail(
        new DynamicUiError({ code: "E_STORAGE", message: "Dynamic could not save its state." }),
      ),
    ),
  );

interface ModInfo {
  record: DynamicModRecord;
  name: string;
  headSourceHash: string | null;
}

interface RevisionInfo {
  readonly manifest: DynamicModManifest;
  readonly meta: DynamicRevisionMeta;
  /** Set when a rebuild for a new compiler or host manifest failed. */
  readonly broken: string | null;
}

const EMPTY_SUMMARY = (diagnostics: ReadonlyArray<DynamicDiagnostic>): DynamicCompileSummary => ({
  diagnostics,
  warnings: [],
  capabilities: [],
  contributions: [],
});

const summaryOf = (compiled: CompiledMod): DynamicCompileSummary => ({
  diagnostics: compiled.diagnostics,
  warnings: compiled.warnings,
  capabilities: compiled.capabilities,
  contributions: compiled.contributions,
});

function inferEntry(files: Readonly<Record<string, string>>): string {
  if (Object.hasOwn(files, "mod.tsx")) return "mod.tsx";
  if (Object.hasOwn(files, "mod.ts")) return "mod.ts";
  const scripts = Object.keys(files).filter((path) => /\.tsx?$/.test(path));
  return scripts.length === 1 && scripts[0] !== undefined ? scripts[0] : "mod.tsx";
}

function inferCss(files: Readonly<Record<string, string>>): string | undefined {
  if (Object.hasOwn(files, "mod.css")) return "mod.css";
  const sheets = Object.keys(files).filter((path) => path.endsWith(".css"));
  return sheets.length === 1 ? sheets[0] : undefined;
}

/** Applies `find`/`replace` edits; a find must match exactly once. */
function applyEdits(
  files: Readonly<Record<string, string>>,
  edits: NonNullable<DynamicApplyModInput["edits"]>,
): { readonly files: Record<string, string> } | { readonly diagnostics: Array<DynamicDiagnostic> } {
  const next: Record<string, string> = { ...files };
  const diagnostics: Array<DynamicDiagnostic> = [];
  edits.forEach((edit, index) => {
    const text = next[edit.file];
    const at = {
      severity: "error" as const,
      code: "E_EDIT_NOT_FOUND",
      file: edit.file,
      line: 0,
      column: 0,
    };
    if (text === undefined) {
      diagnostics.push({
        ...at,
        message: `edits[${index}]: there is no file "${edit.file}".`,
        hint: `Files: ${Object.keys(next).join(", ")}.`,
      });
      return;
    }
    if (edit.find === "") {
      diagnostics.push({ ...at, message: `edits[${index}]: find is empty.` });
      return;
    }
    const first = text.indexOf(edit.find);
    if (first < 0) {
      const lines = text.split("\n");
      const wanted = (edit.find.split("\n").find((line) => line.trim() !== "") ?? edit.find).trim();
      const nearest = nearestNames(
        wanted,
        lines.map((line) => line.trim()).filter((line) => line !== ""),
        3,
      );
      const shown = (nearest.length > 0 ? nearest : lines.slice(0, 3).map((line) => line.trim()))
        .map(
          (line) => `  ${lines.findIndex((candidate) => candidate.trim() === line) + 1} | ${line}`,
        )
        .join("\n");
      diagnostics.push({
        ...at,
        message: `edits[${index}]: find text is not in ${edit.file}.`,
        hint: `Nearest lines:\n${shown}`,
      });
      return;
    }
    if (text.indexOf(edit.find, first + 1) >= 0) {
      diagnostics.push({
        ...at,
        message: `edits[${index}]: find text matches more than once in ${edit.file}. Include more context.`,
      });
      return;
    }
    next[edit.file] = text.slice(0, first) + edit.replace + text.slice(first + edit.find.length);
  });
  return diagnostics.length > 0 ? { diagnostics } : { files: next };
}

/** One line telling the agent what to do next (docs/dynamic/ENGINE_SPEC.md §7.2). */
export function nextStepFor(
  report: DynamicMountReport,
  contributes: ReadonlyArray<DynamicContribution>,
): string {
  switch (report.status) {
    case "no_client":
      return "No Dynamic window is connected, so nothing mounted yet. The change loads when the user opens Dynamic.";
    case "timeout":
      return "The user's window did not report the mount in time. Call ui_mod_status to check it.";
    case "errors":
      return "It failed on the user's screen. Fix the errors with edits and apply again with the same id.";
    case "partial": {
      const route = report.client?.route ?? "an unknown route";
      const missing = report.contributions.find((entry) => !entry.mounted);
      const contribution = contributes.find(
        (candidate) => dynamicContributionKey(candidate) === missing?.key,
      );
      if (missing?.reason === "selector-no-match" && contribution?.kind === "anchor") {
        return `Selector "${contribution.selector}" matched nothing on ${route}. Use a stable hook from ui_guide.`;
      }
      if (contribution?.kind === "slot" && dynamicSlot(contribution.slot)?.chatOnly === true) {
        return `${contribution.slot} only renders on a thread page; the user is on ${route}.`;
      }
      return `${missing?.key ?? "A contribution"} is not on screen at ${route}. It mounts when the user opens that surface.`;
    }
    case "mounted": {
      const collision = report.collisions?.[0];
      if (collision !== undefined) {
        return `Mounted, but it overlaps ${collision.target}. ${collision.suggestion}`;
      }
      const layoutWarning = report.layoutWarnings?.[0];
      if (layoutWarning !== undefined) {
        return `Mounted with a layout warning (${layoutWarning.kind} on ${layoutWarning.target}). ${layoutWarning.suggestion}`;
      }
      return report.unstyledClasses.length > 0
        ? `Mounted, but these classes have no CSS: ${report.unstyledClasses.slice(0, 8).join(", ")}. Style them in mod.css.`
        : "Mounted on the user's screen as an unsaved change. The user keeps it with ★; iterate with the same id.";
    }
  }
}

const make = Effect.gen(function* () {
  const store = yield* DynamicUiStore.DynamicUiStore;
  const themes = yield* EnvironmentTheme.EnvironmentThemeService;
  const broker = yield* makeProbeBroker;
  const lock = yield* Semaphore.make(1);
  const locked = lock.withPermits(1);

  const nowIso = DateTime.now.pipe(Effect.map(DateTime.formatIso));

  const loadedState = yield* store.readState.pipe(Effect.orElseSucceed(() => null));
  const stateRef = yield* Ref.make<DynamicPersistedState>(loadedState ?? INITIAL_DYNAMIC_STATE);
  const historyRef = yield* Ref.make<ReadonlyArray<DynamicHistoryEntry>>(
    yield* store.readHistory.pipe(Effect.orElseSucceed(() => [])),
  );
  const mods = new Map<string, ModInfo>();
  const revisions = new Map<string, RevisionInfo>();
  const bundles = new Map<string, { readonly modId: string; readonly revision: number }>();
  const revisionKey = (modId: string, revision: number) => `${modId}@${revision}`;

  const indexChanges = yield* PubSub.sliding<{
    readonly seq: number;
    readonly index: DynamicUiIndex;
  }>(1);
  const storageChanges = yield* PubSub.sliding<DynamicUiStreamEvent>(256);

  /** Reads a revision and rebuilds its bundle when the compiler or host manifest changed. */
  const loadRevision = Effect.fnUntraced(function* (modId: string, revision: number) {
    const key = revisionKey(modId, revision);
    const cached = revisions.get(key);
    if (cached !== undefined) return cached;
    const manifest = yield* store.readManifest(modId, revision);
    const meta = yield* store.readMeta(modId, revision);
    if (manifest === null || meta === null) return null;
    let info: RevisionInfo = { manifest, meta, broken: null };
    if (meta.compilerVersion !== DYNAMIC_COMPILER_VERSION || meta.hostHash !== HOST_MANIFEST.hash) {
      const files = yield* store.readFiles(modId, revision, meta.files);
      const compiled = yield* compileMod({ manifest, files, revision });
      if (!compiled.ok || compiled.bundle === undefined || compiled.manifest === null) {
        const reason = compiled.diagnostics[0]?.message ?? "It no longer compiles.";
        yield* Effect.logWarning("dynamic mod revision no longer compiles", { modId, revision });
        info = { manifest, meta, broken: reason };
      } else {
        const nextMeta: DynamicRevisionMeta = {
          ...meta,
          bundleHash: compiled.bundle.hash,
          compilerVersion: DYNAMIC_COMPILER_VERSION,
          hostHash: HOST_MANIFEST.hash,
          capabilities: compiled.capabilities,
          warnings: compiled.warnings.length,
        };
        yield* store.writeBundle(modId, revision, compiled.bundle, nextMeta);
        info = { manifest: compiled.manifest, meta: nextMeta, broken: null };
      }
    }
    revisions.set(key, info);
    bundles.set(info.meta.bundleHash, { modId, revision });
    return info;
  });

  // Startup: the library from disk.
  for (const record of yield* store.listMods.pipe(Effect.orElseSucceed(() => []))) {
    const head = yield* loadRevision(record.id, record.headRevision).pipe(
      Effect.orElseSucceed(() => null),
    );
    if (head === null) {
      yield* Effect.logWarning("ignoring dynamic mod without a readable head revision", {
        modId: record.id,
      });
      continue;
    }
    mods.set(record.id, { record, name: head.manifest.name, headSourceHash: head.meta.sourceHash });
  }

  const libraryIds = (state: DynamicPersistedState) => {
    const deleted = new Set(state.deleted);
    return [...mods.keys()].filter((id) => !deleted.has(id)).toSorted();
  };

  const modStatus = (
    state: DynamicPersistedState,
    modId: string,
    revision: number | null,
  ): DynamicModStatus => {
    if (state.quarantine[modId] !== undefined) return "quarantined";
    if (revision === null) return "ok";
    const info = revisions.get(revisionKey(modId, revision));
    if (info?.broken != null) return "errored";
    return broker.errorsFor(modId, revision).length > 0 ? "errored" : "ok";
  };

  /** The live set: active view plus draft, minus disabled, quarantined and the kill switch. */
  const liveEntries = Effect.fnUntraced(function* (state: DynamicPersistedState) {
    if (!state.modsEnabled) return [];
    const disabled = new Set(state.disabled);
    const live: Array<{
      modId: string;
      revision: number;
      state: DynamicModState;
      info: RevisionInfo;
      mod: ModInfo;
    }> = [];
    for (const entry of composedMods(coreOf(state))) {
      if (disabled.has(entry.modId)) continue;
      if (state.quarantine[entry.modId] !== undefined) continue;
      const mod = mods.get(entry.modId);
      if (mod === undefined) continue;
      const info = yield* loadRevision(entry.modId, entry.revision).pipe(
        Effect.orElseSucceed(() => null),
      );
      if (info === null || info.broken !== null) continue;
      live.push({ ...entry, info, mod });
      if (live.length >= DYNAMIC_MOD_LIMITS.liveMods) break;
    }
    return live;
  });

  const buildIndex = Effect.fnUntraced(function* (state: DynamicPersistedState) {
    const live = yield* liveEntries(state);
    const views: ReadonlyArray<DynamicView> = [ORIGINAL_VIEW, ...state.views];
    const liveRevisionOf = new Map(live.map((entry) => [entry.modId, entry.revision]));
    const index: DynamicUiIndex = {
      seq: state.seq,
      modsEnabled: state.modsEnabled,
      agentsMayChangeUi: state.agentsMayChangeUi,
      activeViewId: state.activeViewId,
      views: views.map((view) => ({
        id: view.id,
        name: view.name,
        ...(view.builtIn ? { builtIn: view.builtIn } : {}),
        modCount: view.pins.length,
        ...(view.themeId ? { themeId: view.themeId } : {}),
        updatedAt: view.updatedAt,
      })),
      live: live.map((entry): DynamicLiveMod => ({
        id: entry.modId,
        name: entry.info.manifest.name,
        revision: entry.revision,
        bundleHash: entry.info.meta.bundleHash,
        contributes: entry.info.manifest.contributes,
        capabilities: entry.info.manifest.capabilities,
        state: entry.state,
        status: modStatus(state, entry.modId, entry.revision) === "errored" ? "errored" : "ok",
        origin: entry.mod.record.origin,
      })),
      draft: state.draft.map((op) => ({
        op: op.op,
        modId: op.modId,
        name: mods.get(op.modId)?.name ?? op.modId,
        ...(op.revision === undefined ? {} : { revision: op.revision }),
        at: op.at,
      })),
      library: libraryIds(state).flatMap((id): Array<DynamicLibraryMod> => {
        const mod = mods.get(id);
        if (mod === undefined) return [];
        return [
          {
            id,
            name: mod.name,
            headRevision: mod.record.headRevision,
            status: modStatus(state, id, liveRevisionOf.get(id) ?? mod.record.headRevision),
            disabled: state.disabled.includes(id),
            inViews: state.views
              .filter((view) => view.pins.some((pin) => pin.modId === id))
              .map((view) => view.id),
            origin: mod.record.origin,
          },
        ];
      }),
      policies: state.policies,
    };
    return index;
  });

  const publishedRef = yield* Ref.make({
    seq: -1,
    index: yield* buildIndex(yield* Ref.get(stateRef)).pipe(Effect.orDie),
  });
  const publish = Effect.gen(function* () {
    const state = yield* Ref.get(stateRef);
    const index = yield* buildIndex(state);
    const published = { seq: state.seq, index };
    yield* Ref.set(publishedRef, published);
    yield* PubSub.publish(indexChanges, published);
  });

  const collectGarbage = Effect.gen(function* () {
    const state = yield* Ref.get(stateRef);
    const history = yield* Ref.get(historyRef);
    const cores: Array<DynamicCoreState> = [
      coreOf(state),
      ...history.flatMap((entry) => [entry.before, entry.after]),
    ];
    const referenced = new Map<string, Set<number>>();
    const reference = (modId: string, revision: number | undefined) => {
      if (revision === undefined) return;
      const set = referenced.get(modId) ?? new Set<number>();
      set.add(revision);
      referenced.set(modId, set);
    };
    for (const core of cores) {
      for (const view of core.views)
        for (const pin of view.pins) reference(pin.modId, pin.revision);
      for (const op of core.draft) reference(op.modId, op.revision);
    }
    for (const [modId, mod] of mods) {
      if (cores.every((core) => core.deleted.includes(modId))) {
        yield* store.removeMod(modId);
        yield* store.removeStorage(modId);
        mods.delete(modId);
        continue;
      }
      const all = yield* store.listRevisions(modId);
      const keep = new Set([
        ...(referenced.get(modId) ?? []),
        ...all.slice(-KEEP_NEWEST_REVISIONS),
        mod.record.headRevision,
      ]);
      for (const revision of all) {
        if (keep.has(revision)) continue;
        yield* store.removeRevision(modId, revision);
        revisions.delete(revisionKey(modId, revision));
      }
    }
  });

  /**
   * Persists `next`, logs the core change for undo, and publishes the index. Callers hold the
   * lock. Returns the new `seq`, or the old one when nothing changed.
   */
  const commit = Effect.fnUntraced(function* (
    previous: DynamicPersistedState,
    next: DynamicPersistedState,
    log: {
      readonly actor: DynamicActor;
      readonly label: string;
      readonly kind?: DynamicHistoryEntry["kind"];
      readonly target?: number;
    } | null,
  ) {
    if (canonicalJson(previous) === canonicalJson(next)) return previous.seq;
    const seq = previous.seq + 1;
    const saved: DynamicPersistedState = { ...next, seq };
    yield* store.writeState(saved);
    const before = coreOf(previous);
    const after = coreOf(saved);
    if (log !== null && canonicalJson(before) !== canonicalJson(after)) {
      const entry: DynamicHistoryEntry = {
        seq,
        at: yield* nowIso,
        actor: log.actor,
        label: log.label.slice(0, 200),
        kind: log.kind ?? "change",
        ...(log.target === undefined ? {} : { target: log.target }),
        before,
        after,
      };
      yield* store.appendHistory(entry);
      const history = [...(yield* Ref.get(historyRef)), entry];
      const trimmed = trimHistory(history);
      yield* Ref.set(historyRef, trimmed ?? history);
      yield* Ref.set(stateRef, saved);
      if (trimmed !== null) {
        yield* store.writeHistory(trimmed);
        yield* collectGarbage;
      }
    } else {
      yield* Ref.set(stateRef, saved);
    }
    yield* publish;
    return seq;
  });

  /** Status lives only in the index; a new seq makes clients take the republished copy. */
  const bumpSeq = Effect.fnUntraced(function* (state: DynamicPersistedState) {
    const saved = { ...state, seq: state.seq + 1 };
    yield* store.writeState(saved);
    yield* Ref.set(stateRef, saved);
    yield* publish;
  });

  const guard = (state: DynamicPersistedState, actor: DynamicActor) =>
    actor.kind === "agent" && !state.agentsMayChangeUi
      ? Effect.fail(
          new DynamicUiError({ code: "E_AGENTS_DISABLED", message: AGENTS_DISABLED_MESSAGE }),
        )
      : Effect.void;

  /** Runs one state transition under the lock and commits it. */
  const mutate = (
    actor: DynamicActor,
    label: string | ((state: DynamicPersistedState) => string),
    change: (
      state: DynamicPersistedState,
      at: string,
    ) => Effect.Effect<
      { readonly state: DynamicPersistedState; readonly viewId?: string | undefined },
      DynamicUiError
    >,
    options: { readonly history?: boolean } = {},
  ): Effect.Effect<DynamicUiCommandResult, DynamicUiError> =>
    locked(
      Effect.gen(function* () {
        const state = yield* Ref.get(stateRef);
        yield* guard(state, actor);
        const at = yield* nowIso;
        const { state: next, viewId } = yield* change(state, at);
        const seq = yield* commit(
          state,
          next,
          options.history === false
            ? null
            : { actor, label: typeof label === "string" ? label : label(state) },
        ).pipe(Effect.catchTags({ DynamicUiStoreError: storageError }));
        return viewId === undefined ? { seq } : { seq, viewId };
      }),
    );

  const withCore = (
    state: DynamicPersistedState,
    core: DynamicCoreState,
  ): DynamicPersistedState => ({
    ...state,
    ...core,
  });

  const requireMod = (state: DynamicPersistedState, modId: string) => {
    const mod = mods.get(modId);
    return mod === undefined || state.deleted.includes(modId)
      ? Effect.fail(notFound(`There is no mod "${modId}".`))
      : Effect.succeed(mod);
  };

  const nameOf = (modId: string) => mods.get(modId)?.name ?? modId;

  const findView = (state: DynamicPersistedState, viewId: string) =>
    viewId === DYNAMIC_ORIGINAL_VIEW_ID
      ? Effect.succeed(ORIGINAL_VIEW)
      : Effect.fromNullishOr(state.views.find((view) => view.id === viewId)).pipe(
          Effect.mapError(() => notFound(`There is no view "${viewId}".`)),
        );

  /** With Original active, a fold first creates and activates "View N" holding the same pins. */
  const ensureUserView = (core: DynamicCoreState, at: string, name?: string) => {
    if (core.activeViewId !== DYNAMIC_ORIGINAL_VIEW_ID) return { core, created: undefined };
    const view = makeView(core, { name: name ?? nextViewName(core.views), pins: [], at });
    return {
      core: { ...core, views: [...core.views, view], activeViewId: view.id },
      created: view.id,
    };
  };

  // ── Mods ──────────────────────────────────────────────────────────────────────

  const keep = Effect.fn("DynamicUi.keep")(function* (modId: string, actor: DynamicActor) {
    return yield* mutate(actor, `Kept ${nameOf(modId)}`, (state, at) =>
      Effect.gen(function* () {
        const core = coreOf(state);
        if (draftOpFor(core, modId) === undefined) {
          if (activePins(core).some((pin) => pin.modId === modId)) return { state };
          return yield* notFound(`"${modId}" has no unsaved change to keep.`);
        }
        const ensured = ensureUserView(core, at);
        return {
          state: withCore(state, foldOp(ensured.core, modId, at)),
          viewId: ensured.created,
        };
      }),
    );
  });

  const unkeep = Effect.fn("DynamicUi.unkeep")(function* (modId: string, actor: DynamicActor) {
    return yield* mutate(actor, `Unkept ${nameOf(modId)}`, (state, at) =>
      Effect.gen(function* () {
        const core = coreOf(state);
        const pin = activePins(core).find((candidate) => candidate.modId === modId);
        if (pin === undefined) return yield* invalid(`"${modId}" is not kept in the active view.`);
        const op = draftOpFor(core, modId);
        const unpinned = replaceActivePins(
          core,
          activePins(core).filter((candidate) => candidate.modId !== modId),
          at,
        );
        const base = dropOp(unpinned, modId);
        if (op?.op === "remove") return { state: withCore(state, base) };
        const revision = op?.revision ?? pin.revision;
        return { state: withCore(state, setLiveRevision(base, { modId, revision, at, actor })) };
      }),
    );
  });

  const removeMod = Effect.fn("DynamicUi.removeMod")(function* (
    modId: string,
    actor: DynamicActor,
  ) {
    return yield* mutate(actor, `Removed ${nameOf(modId)}`, (state, at) =>
      Effect.gen(function* () {
        const core = coreOf(state);
        const op = draftOpFor(core, modId);
        if (op?.op === "add" || op?.op === "update")
          return { state: withCore(state, dropOp(core, modId)) };
        if (op?.op === "remove") return { state };
        if (!activePins(core).some((pin) => pin.modId === modId)) {
          return yield* notFound(`"${modId}" is not live.`);
        }
        return {
          state: withCore(state, {
            ...core,
            draft: [...core.draft, { op: "remove", modId, at, actor }],
          }),
        };
      }),
    );
  });

  const revertPending = Effect.fn("DynamicUi.revertPending")(function* (
    modId: string,
    actor: DynamicActor,
  ) {
    return yield* mutate(actor, `Reverted ${nameOf(modId)}`, (state) =>
      Effect.succeed({ state: withCore(state, dropOp(coreOf(state), modId)) }),
    );
  });

  const setDisabled = Effect.fn("DynamicUi.setDisabled")(function* (
    modId: string,
    disabled: boolean,
    actor: DynamicActor,
  ) {
    return yield* mutate(actor, `${disabled ? "Disabled" : "Enabled"} ${nameOf(modId)}`, (state) =>
      Effect.gen(function* () {
        yield* requireMod(state, modId);
        const others = state.disabled.filter((id) => id !== modId);
        return { state: { ...state, disabled: disabled ? [...others, modId] : others } };
      }),
    );
  });

  const deleteMod = Effect.fn("DynamicUi.deleteMod")(function* (
    modId: string,
    actor: DynamicActor,
  ) {
    return yield* mutate(actor, `Deleted ${nameOf(modId)}`, (state, at) =>
      Effect.gen(function* () {
        yield* requireMod(state, modId);
        const { [modId]: _dropped, ...quarantine } = state.quarantine;
        const core = coreOf(state);
        return {
          state: withCore(
            { ...state, quarantine },
            {
              ...dropOp(core, modId),
              views: core.views.map((view) =>
                view.pins.some((pin) => pin.modId === modId)
                  ? { ...view, pins: view.pins.filter((pin) => pin.modId !== modId), updatedAt: at }
                  : view,
              ),
              deleted: [...core.deleted, modId],
            },
          ),
        };
      }),
    );
  });

  const restoreRevision = Effect.fn("DynamicUi.restoreRevision")(function* (
    modId: string,
    revision: number,
    actor: DynamicActor,
  ) {
    return yield* mutate(actor, `Restored ${nameOf(modId)} to revision ${revision}`, (state, at) =>
      Effect.gen(function* () {
        if (!mods.has(modId)) return yield* notFound(`There is no mod "${modId}".`);
        const info = yield* loadRevision(modId, revision).pipe(
          Effect.catchTags({ DynamicUiStoreError: storageError }),
        );
        if (info === null) return yield* notFound(`"${modId}" has no revision ${revision}.`);
        const core = coreOf(state);
        const revived = { ...core, deleted: core.deleted.filter((id) => id !== modId) };
        return { state: withCore(state, setLiveRevision(revived, { modId, revision, at, actor })) };
      }),
    );
  });

  const unquarantine = Effect.fn("DynamicUi.unquarantine")(function* (
    modId: string,
    actor: DynamicActor,
  ) {
    const result = yield* mutate(
      actor,
      "",
      (state) =>
        Effect.gen(function* () {
          yield* requireMod(state, modId);
          const { [modId]: _dropped, ...quarantine } = state.quarantine;
          yield* broker.clearErrors(modId);
          return { state: { ...state, quarantine } };
        }),
      { history: false },
    );
    return result;
  });

  // ── Views and draft ───────────────────────────────────────────────────────────

  const discardDraft = Effect.fn("DynamicUi.discardDraft")(function* (actor: DynamicActor) {
    return yield* mutate(actor, "Discarded unsaved changes", (state) =>
      Effect.succeed({ state: { ...state, draft: [] } }),
    );
  });

  /** Folds the draft into the active view, or into a new one when named or Original is active. */
  const saveDraft = (core: DynamicCoreState, at: string, name: string | undefined) => {
    const pins = foldedPins(core);
    if (name === undefined && core.activeViewId !== DYNAMIC_ORIGINAL_VIEW_ID) {
      return {
        core: { ...replaceActivePins(core, pins, at), draft: [] },
        viewId: core.activeViewId,
      };
    }
    const view = makeView(core, { name: name ?? nextViewName(core.views), pins, at });
    return {
      core: { ...core, views: [...core.views, view], activeViewId: view.id, draft: [] },
      viewId: view.id,
    };
  };

  const saveView = Effect.fn("DynamicUi.saveView")(function* (
    name: string | undefined,
    actor: DynamicActor,
  ) {
    return yield* mutate(
      actor,
      name === undefined ? "Saved changes to the view" : `Saved view ${name}`,
      (state, at) => {
        const core = coreOf(state);
        if (core.draft.length === 0 && name === undefined) {
          return Effect.succeed({ state, viewId: core.activeViewId });
        }
        const saved = saveDraft(core, at, name);
        return Effect.succeed({ state: withCore(state, saved.core), viewId: saved.viewId });
      },
    );
  });

  const switchView = Effect.fn("DynamicUi.switchView")(function* (
    viewId: string,
    draft: "save" | "discard" | undefined,
    actor: DynamicActor,
  ) {
    let themeTarget: DynamicView | undefined;
    const result = yield* mutate(
      actor,
      (state) =>
        `Switched view to ${state.views.find((view) => view.id === viewId)?.name ?? "Original"}`,
      (state, at) =>
        Effect.gen(function* () {
          const target = yield* findView(state, viewId);
          let core = coreOf(state);
          if (core.activeViewId === viewId) return { state, viewId };
          if (core.draft.length > 0) {
            if (draft === undefined) {
              return yield* new DynamicUiError({
                code: "E_DRAFT_NOT_EMPTY",
                message:
                  "There are unsaved changes. Ask the user whether to save them to the current view or discard them, then pass draft.",
              });
            }
            core = draft === "save" ? saveDraft(core, at, undefined).core : { ...core, draft: [] };
          }
          themeTarget = target;
          return { state: withCore(state, rebaseDraft({ ...core, activeViewId: viewId })), viewId };
        }),
    );
    const view = themeTarget;
    if (view?.themeId !== undefined) {
      const stored = yield* store.readViewTheme(view.id).pipe(Effect.orElseSucceed(() => null));
      yield* themes
        .apply(
          stored === null ? { themeId: view.themeId } : { themeId: view.themeId, theme: stored },
        )
        .pipe(Effect.ignoreCause({ log: true }));
    }
    return result;
  });

  const renameView = Effect.fn("DynamicUi.renameView")(function* (
    viewId: string,
    name: string,
    actor: DynamicActor,
  ) {
    return yield* mutate(actor, `Renamed view to ${name}`, (state, at) =>
      Effect.gen(function* () {
        const view = yield* findView(state, viewId);
        if (view.builtIn !== undefined) {
          return yield* new DynamicUiError({
            code: "E_BUILT_IN_VIEW",
            message: "The Original view cannot be renamed.",
          });
        }
        return {
          state: {
            ...state,
            views: state.views.map((candidate) =>
              candidate.id === viewId ? { ...candidate, name, updatedAt: at } : candidate,
            ),
          },
        };
      }),
    );
  });

  const duplicateView = Effect.fn("DynamicUi.duplicateView")(function* (
    viewId: string,
    name: string | undefined,
    actor: DynamicActor,
  ) {
    return yield* mutate(actor, "Duplicated a view", (state, at) =>
      Effect.gen(function* () {
        const source = yield* findView(state, viewId);
        const core = coreOf(state);
        const view = makeView(core, {
          name: (name ?? `${source.name} copy`).slice(0, 60),
          pins: source.pins,
          at,
          themeId: source.themeId,
        });
        return { state: { ...state, views: [...state.views, view] }, viewId: view.id };
      }),
    );
  });

  const deleteView = Effect.fn("DynamicUi.deleteView")(function* (
    viewId: string,
    actor: DynamicActor,
  ) {
    return yield* mutate(actor, "Deleted a view", (state) =>
      Effect.gen(function* () {
        const view = yield* findView(state, viewId);
        if (view.builtIn !== undefined) {
          return yield* new DynamicUiError({
            code: "E_BUILT_IN_VIEW",
            message: "The Original view cannot be deleted.",
          });
        }
        const core = coreOf(state);
        const views = core.views.filter((candidate) => candidate.id !== viewId);
        if (core.activeViewId !== viewId) return { state: { ...state, views } };
        // The draft stays, re-expressed on top of Original.
        return {
          state: withCore(
            state,
            rebaseDraft({ ...core, views, activeViewId: DYNAMIC_ORIGINAL_VIEW_ID }),
          ),
        };
      }),
    );
  });

  // ── History ───────────────────────────────────────────────────────────────────

  const step = (direction: "undo" | "redo", actor: DynamicActor) =>
    locked(
      Effect.gen(function* () {
        const state = yield* Ref.get(stateRef);
        yield* guard(state, actor);
        const stacks = historyStacks(yield* Ref.get(historyRef));
        const target = (direction === "undo" ? stacks.undo : stacks.redo).at(-1);
        if (target === undefined) return null;
        const core = direction === "undo" ? target.before : target.after;
        return yield* commit(state, withCore(state, core), {
          actor,
          label: `${direction === "undo" ? "Undo" : "Redo"}: ${target.label}`,
          kind: direction,
          target: target.seq,
        }).pipe(Effect.catchTags({ DynamicUiStoreError: storageError }));
      }),
    );

  const stepMany = Effect.fnUntraced(function* (
    direction: "undo" | "redo",
    steps: number,
    actor: DynamicActor,
  ) {
    let seq: number | null = null;
    for (let index = 0; index < Math.max(1, steps); index += 1) {
      const next = yield* step(direction, actor);
      if (next === null) break;
      seq = next;
    }
    if (seq === null)
      return yield* invalid(direction === "undo" ? "Nothing to undo." : "Nothing to redo.");
    return { seq } satisfies DynamicUiCommandResult;
  });

  const undo = Effect.fn("DynamicUi.undo")(function* (steps: number, actor: DynamicActor) {
    return yield* stepMany("undo", steps, actor);
  });
  const redo = Effect.fn("DynamicUi.redo")(function* (steps: number, actor: DynamicActor) {
    return yield* stepMany("redo", steps, actor);
  });

  const history = Effect.fn("DynamicUi.history")(function* (limit = 20) {
    const entries = yield* Ref.get(historyRef);
    const stacks = historyStacks(entries);
    return {
      entries: entries
        .slice(-Math.max(1, limit))
        .toReversed()
        .map((entry) => ({
          seq: entry.seq,
          at: entry.at,
          actor: entry.actor,
          label: entry.label,
          kind: entry.kind,
        })),
      undo: stacks.undo.at(-1)?.label ?? null,
      redo: stacks.redo.at(-1)?.label ?? null,
    } satisfies DynamicUiHistoryList;
  });

  // ── Settings ──────────────────────────────────────────────────────────────────

  const setModsEnabled = Effect.fn("DynamicUi.setModsEnabled")(function* (
    enabled: boolean,
    actor: DynamicActor,
  ) {
    return yield* mutate(
      actor,
      "",
      (state) => Effect.succeed({ state: { ...state, modsEnabled: enabled } }),
      {
        history: false,
      },
    );
  });

  const setAgentsMayChangeUi = Effect.fn("DynamicUi.setAgentsMayChangeUi")(function* (
    enabled: boolean,
    actor: DynamicActor,
  ) {
    if (actor.kind === "agent") {
      return yield* new DynamicUiError({
        code: "E_AGENTS_DISABLED",
        message: "Only the user can change this setting.",
      });
    }
    return yield* mutate(
      actor,
      "",
      (state) => Effect.succeed({ state: { ...state, agentsMayChangeUi: enabled } }),
      {
        history: false,
      },
    );
  });

  const setPolicy = Effect.fn("DynamicUi.setPolicy")(function* (
    input: {
      readonly capability: DynamicCapability;
      readonly decision: DynamicPolicyDecision | null;
      readonly modId?: string | undefined;
    },
    actor: DynamicActor,
  ) {
    if (actor.kind === "agent") {
      return yield* new DynamicUiError({
        code: "E_AGENTS_DISABLED",
        message: "Only the user can change permissions.",
      });
    }
    const apply = (
      decisions: DynamicCapabilityDecisions | undefined,
    ): DynamicCapabilityDecisions => {
      const { [input.capability]: _previous, ...rest } = decisions ?? {};
      return input.decision === null ? rest : { ...rest, [input.capability]: input.decision };
    };
    return yield* mutate(
      actor,
      "",
      (state) => {
        const policies = state.policies;
        if (input.modId === undefined) {
          return Effect.succeed({
            state: {
              ...state,
              policies: { ...policies, capabilities: apply(policies.capabilities) },
            },
          });
        }
        const { [input.modId]: current, ...otherMods } = policies.mods;
        const next = apply(current);
        return Effect.succeed({
          state: {
            ...state,
            policies: {
              ...policies,
              mods:
                Object.keys(next).length === 0 ? otherMods : { ...otherMods, [input.modId]: next },
            },
          },
        });
      },
      { history: false },
    );
  });

  // ── Apply and import ──────────────────────────────────────────────────────────

  /** Stores a compiled revision and updates the in-memory library. Callers hold the lock. */
  const storeRevision = Effect.fnUntraced(function* (input: {
    readonly modId: string;
    readonly revision: number;
    readonly compiled: CompiledMod;
    readonly files: Readonly<Record<string, string>>;
    readonly actor: DynamicActor;
    readonly origin: DynamicModOrigin;
    readonly at: string;
  }) {
    const { compiled } = input;
    if (
      compiled.manifest === null ||
      compiled.bundle === undefined ||
      compiled.sourceHash === null
    ) {
      return yield* Effect.die("storeRevision needs a successful compile");
    }
    const meta: DynamicRevisionMeta = {
      revision: input.revision,
      createdAt: input.at,
      actor: input.actor,
      files: Object.keys(input.files).toSorted(),
      sourceHash: compiled.sourceHash,
      bundleHash: compiled.bundle.hash,
      compilerVersion: DYNAMIC_COMPILER_VERSION,
      hostHash: HOST_MANIFEST.hash,
      capabilities: compiled.capabilities,
      warnings: compiled.warnings.length,
    };
    yield* store.writeRevision({
      modId: input.modId,
      revision: input.revision,
      manifest: compiled.manifest,
      files: input.files,
      bundle: compiled.bundle,
      meta,
    });
    const existing = mods.get(input.modId);
    const record: DynamicModRecord = {
      id: input.modId,
      headRevision: input.revision,
      origin: existing?.record.origin ?? input.origin,
      createdAt: existing?.record.createdAt ?? input.at,
    };
    yield* store.writeMod(record);
    mods.set(input.modId, {
      record,
      name: compiled.manifest.name,
      headSourceHash: compiled.sourceHash,
    });
    revisions.set(revisionKey(input.modId, input.revision), {
      manifest: compiled.manifest,
      meta,
      broken: null,
    });
    bundles.set(meta.bundleHash, { modId: input.modId, revision: input.revision });
  });

  /** The live set after `core`, checked against the cap. */
  const checkLiveLimit = (core: DynamicCoreState) =>
    composedMods(core).length > DYNAMIC_MOD_LIMITS.liveMods
      ? Effect.fail(
          new DynamicUiError({
            code: "E_LIMIT",
            message: `At most ${DYNAMIC_MOD_LIMITS.liveMods} mods can be live. Remove one first.`,
          }),
        )
      : Effect.void;

  const applyMod = Effect.fn("DynamicUi.applyMod")(function* (input: DynamicApplyModInput) {
    const applied = yield* locked(
      Effect.gen(function* () {
        const state = yield* Ref.get(stateRef);
        yield* guard(state, input.actor);
        const existing =
          state.deleted.includes(input.id) && !mods.has(input.id) ? undefined : mods.get(input.id);
        const headRevision = existing?.record.headRevision ?? 0;
        if (input.baseRevision !== undefined && input.baseRevision !== headRevision) {
          return yield* new DynamicUiError({
            code: "E_CONFLICT",
            message: `"${input.id}" is at revision ${headRevision}, not ${input.baseRevision}. Read it with ui_mod_status and apply on top of it.`,
            ...(headRevision > 0 ? { headRevision } : {}),
          });
        }
        if (existing === undefined) {
          if (input.name === undefined) return yield* invalid("A new mod needs a name.");
          if (input.contributes === undefined)
            return yield* invalid("A new mod needs contributes.");
          if (input.files === undefined) return yield* invalid("A new mod needs files.");
          if (libraryIds(state).length >= DYNAMIC_MOD_LIMITS.libraryMods) {
            return yield* new DynamicUiError({
              code: "E_LIMIT",
              message: `The library holds at most ${DYNAMIC_MOD_LIMITS.libraryMods} mods. Delete one first.`,
            });
          }
        }
        const head = existing === undefined ? null : yield* loadRevision(input.id, headRevision);
        const headFiles =
          head === null ? {} : yield* store.readFiles(input.id, headRevision, head.meta.files);
        const edited = applyEdits({ ...headFiles, ...input.files }, input.edits ?? []);
        if ("diagnostics" in edited) {
          return {
            rejected: {
              ok: false as const,
              id: input.id,
              revision: headRevision,
              compile: EMPTY_SUMMARY(edited.diagnostics),
              next: "Fix the edits: each find must match the current source exactly once.",
            },
          };
        }
        const files = edited.files;
        const previous = head?.manifest;
        const manifestInput = {
          id: input.id,
          name: input.name ?? previous?.name,
          ...((input.description ?? previous?.description) === undefined
            ? {}
            : { description: input.description ?? previous?.description }),
          ...(previous?.author ? { author: previous.author } : {}),
          ...(previous ? { version: previous.version, engine: previous.engine } : {}),
          entry: previous?.entry ?? inferEntry(files),
          ...((previous?.css ?? inferCss(files)) === undefined
            ? {}
            : { css: previous?.css ?? inferCss(files) }),
          ...(previous?.preview ? { preview: previous.preview } : {}),
          contributes: input.contributes ?? previous?.contributes ?? [],
        };
        const compileInput: CompileModInput = {
          manifest: manifestInput,
          files,
          revision: headRevision + 1,
          headSourceHash: existing?.headSourceHash ?? undefined,
        };
        const compiled = yield* compileMod(compileInput);
        if (!compiled.ok) {
          return {
            rejected: {
              ok: false as const,
              id: input.id,
              revision: headRevision,
              compile: summaryOf(compiled),
              next: "Nothing changed on screen. Fix the errors and apply again with the same id.",
            },
          };
        }
        const at = yield* nowIso;
        const revision = compiled.unchanged === true ? headRevision : headRevision + 1;
        const core = coreOf(state);
        const revived: DynamicCoreState = {
          ...core,
          deleted: core.deleted.filter((id) => id !== input.id),
          disabled: core.disabled.filter((id) => id !== input.id),
        };
        const nextCore = setLiveRevision(revived, {
          modId: input.id,
          revision,
          at,
          actor: input.actor,
        });
        yield* checkLiveLimit(nextCore);
        if (compiled.unchanged !== true) {
          yield* storeRevision({
            modId: input.id,
            revision,
            compiled,
            files,
            actor: input.actor,
            at,
            origin: {
              kind: input.actor.kind === "agent" ? "agent" : "user",
              ...(input.actor.threadId === undefined ? {} : { threadId: input.actor.threadId }),
              ...(input.model === undefined ? {} : { model: input.model }),
              at,
            },
          });
        }
        const { [input.id]: _cleared, ...quarantine } = state.quarantine;
        yield* commit(
          state,
          { ...withCore(state, nextCore), quarantine },
          {
            actor: input.actor,
            label: `${existing === undefined ? "Added" : "Updated"} ${compiled.manifest?.name ?? input.id}`,
          },
        );
        const liveState =
          composedMods(nextCore).find((entry) => entry.modId === input.id)?.state ?? "pending-add";
        return {
          applied: {
            revision,
            compiled,
            state: liveState,
            modsEnabled: state.modsEnabled,
          },
        };
      }).pipe(Effect.catchTags({ DynamicUiStoreError: storageError })),
    );
    if ("rejected" in applied) return applied.rejected;
    const { compiled, revision } = applied.applied;
    const contributes = compiled.manifest?.contributes ?? [];
    const mount: DynamicMountReport = !applied.applied.modsEnabled
      ? { status: "no_client", contributions: [], errors: [], unstyledClasses: [] }
      : input.wait === false
        ? { status: "timeout", contributions: [], errors: [], unstyledClasses: [] }
        : yield* broker.awaitMount(input.id, revision, DYNAMIC_MOUNT_WAIT_MS);
    const next = !applied.applied.modsEnabled
      ? "Mods are turned off in Settings, Dynamic, so nothing loads until the user turns them back on."
      : input.wait === false
        ? "Applied without waiting. Call ui_mod_status to see whether it mounted."
        : nextStepFor(mount, contributes);
    return {
      ok: true,
      id: input.id,
      revision,
      ...(compiled.unchanged === true ? { unchanged: true as const } : {}),
      state: applied.applied.state,
      compile: summaryOf(compiled),
      mount,
      next,
    } satisfies DynamicModApplyResult;
  });

  const verifyIntegrity = (pkg: DynamicPackage) => {
    const expected =
      pkg.format === DYNAMIC_MOD_PACKAGE_FORMAT
        ? modPackageIntegrity(pkg)
        : viewPackageIntegrity(pkg);
    const modsOk =
      pkg.format === DYNAMIC_VIEW_PACKAGE_FORMAT
        ? pkg.mods.every((mod) => modPackageIntegrity(mod) === mod.integrity)
        : true;
    return expected === pkg.integrity && modsOk
      ? Effect.void
      : Effect.fail(
          new DynamicUiError({
            code: "E_INTEGRITY",
            message: "The package's integrity check failed. It may be damaged or edited.",
          }),
        );
  };

  const importPackage = Effect.fn("DynamicUi.importPackage")(function* (
    pkg: DynamicPackage,
    actor: DynamicActor,
  ) {
    yield* verifyIntegrity(pkg);
    const modPackages: ReadonlyArray<DynamicModPackage> =
      pkg.format === DYNAMIC_MOD_PACKAGE_FORMAT ? [pkg] : pkg.mods;
    return yield* locked(
      Effect.gen(function* () {
        const state = yield* Ref.get(stateRef);
        yield* guard(state, actor);
        const at = yield* nowIso;
        const compiledMods: Array<{
          pkg: DynamicModPackage;
          compiled: CompiledMod;
          revision: number;
        }> = [];
        const newIds = modPackages.filter((mod) => !mods.has(mod.manifest.id)).length;
        if (libraryIds(state).length + newIds > DYNAMIC_MOD_LIMITS.libraryMods) {
          return yield* new DynamicUiError({
            code: "E_LIMIT",
            message: `The library holds at most ${DYNAMIC_MOD_LIMITS.libraryMods} mods.`,
          });
        }
        for (const modPackage of modPackages) {
          const existing = mods.get(modPackage.manifest.id);
          const headRevision = existing?.record.headRevision ?? 0;
          const compiled = yield* compileMod({
            manifest: modPackage.manifest,
            files: modPackage.files,
            revision: headRevision + 1,
            headSourceHash: existing?.headSourceHash ?? undefined,
          });
          if (!compiled.ok) {
            return yield* new DynamicUiError({
              code: "E_COMPILE",
              message: `"${modPackage.manifest.id}" does not compile with this version of Dynamic.`,
              diagnostics: compiled.diagnostics,
            });
          }
          compiledMods.push({
            pkg: modPackage,
            compiled,
            revision: compiled.unchanged === true ? headRevision : headRevision + 1,
          });
        }
        const importedIds = new Set(
          compiledMods.map(({ pkg: modPackage }) => modPackage.manifest.id),
        );
        const baseCore = coreOf(state);
        let core: DynamicCoreState = {
          ...baseCore,
          deleted: baseCore.deleted.filter((id) => !importedIds.has(id)),
        };
        for (const { pkg: modPackage, compiled, revision } of compiledMods) {
          const modId = modPackage.manifest.id;
          if (pkg.format === DYNAMIC_MOD_PACKAGE_FORMAT)
            core = setLiveRevision(core, { modId, revision, at, actor });
          if (compiled.unchanged === true) continue;
          yield* storeRevision({
            modId,
            revision,
            compiled,
            files: modPackage.files,
            actor,
            at,
            origin: { kind: "import", at },
          });
        }
        let viewId: string | undefined;
        if (pkg.format === DYNAMIC_VIEW_PACKAGE_FORMAT) {
          const draftView = makeView(core, {
            name: pkg.name,
            pins: compiledMods.map(({ pkg: modPackage, revision }) => ({
              modId: modPackage.manifest.id,
              revision,
            })),
            at,
          });
          const view =
            pkg.theme === undefined
              ? draftView
              : { ...draftView, themeId: `view-${draftView.id}`.slice(0, 48).replace(/-+$/, "") };
          if (pkg.theme !== undefined) yield* store.writeViewTheme(view.id, pkg.theme);
          core = { ...core, views: [...core.views, view] };
          viewId = view.id;
        } else {
          yield* checkLiveLimit(core);
        }
        const seq = yield* commit(state, withCore(state, core), {
          actor,
          label:
            pkg.format === DYNAMIC_MOD_PACKAGE_FORMAT
              ? `Imported ${pkg.manifest.name}`
              : `Imported view ${pkg.name}`,
        });
        return {
          seq,
          importedModIds: compiledMods.map(({ pkg: modPackage }) => modPackage.manifest.id),
          ...(viewId === undefined ? {} : { viewId }),
        } satisfies DynamicUiCommandResult;
      }).pipe(Effect.catchTags({ DynamicUiStoreError: storageError })),
    );
  });

  const sourceOf = Effect.fnUntraced(function* (modId: string, revision: number) {
    const info = yield* loadRevision(modId, revision);
    if (info === null) return yield* notFound(`"${modId}" has no revision ${revision}.`);
    const files = yield* store.readFiles(modId, revision, info.meta.files);
    return { manifest: info.manifest, files };
  });

  const exportMod = Effect.fnUntraced(function* (modId: string, revision: number) {
    const { manifest, files } = yield* sourceOf(modId, revision);
    const unsigned = { format: DYNAMIC_MOD_PACKAGE_FORMAT, manifest, files } as const;
    return { ...unsigned, integrity: modPackageIntegrity(unsigned) } satisfies DynamicModPackage;
  });

  const exportPackage = Effect.fn("DynamicUi.exportPackage")(function* (
    target:
      | { readonly kind: "mod"; readonly modId: string; readonly revision?: number | undefined }
      | { readonly kind: "view"; readonly viewId: string },
  ) {
    const state = yield* Ref.get(stateRef);
    if (target.kind === "mod") {
      const mod = yield* requireMod(state, target.modId);
      const live = composedMods(coreOf(state)).find((entry) => entry.modId === target.modId);
      return yield* exportMod(
        target.modId,
        target.revision ?? live?.revision ?? mod.record.headRevision,
      ).pipe(Effect.catchTags({ DynamicUiStoreError: storageError }));
    }
    const view = yield* findView(state, target.viewId);
    const modPackages = yield* Effect.forEach(view.pins, (pin) =>
      exportMod(pin.modId, pin.revision).pipe(
        Effect.catchTags({ DynamicUiStoreError: storageError }),
      ),
    );
    const theme: EnvironmentThemeFile | null =
      view.themeId === undefined
        ? null
        : yield* store.readViewTheme(view.id).pipe(Effect.orElseSucceed(() => null));
    const unsigned = {
      format: DYNAMIC_VIEW_PACKAGE_FORMAT,
      name: view.name,
      ...(theme === null ? {} : { theme }),
      mods: modPackages,
    } as const;
    return { ...unsigned, integrity: viewPackageIntegrity(unsigned) } satisfies DynamicViewPackage;
  });

  // ── Reads ─────────────────────────────────────────────────────────────────────

  const getBundle = Effect.fn("DynamicUi.getBundle")(function* (hash: string) {
    const location = bundles.get(hash);
    if (location === undefined) return yield* notFound("No bundle has that hash.");
    const bundle = yield* store
      .readBundle(location.modId, location.revision)
      .pipe(Effect.catchTags({ DynamicUiStoreError: storageError }));
    if (bundle === null || bundle.hash !== hash) return yield* notFound("No bundle has that hash.");
    return {
      entry: bundle.entry,
      files: bundle.files,
      css: bundle.css,
    } satisfies DynamicUiGetBundleResult;
  });

  const getSource = Effect.fn("DynamicUi.getSource")(function* (modId: string, revision: number) {
    if (!mods.has(modId)) return yield* notFound(`There is no mod "${modId}".`);
    return yield* sourceOf(modId, revision).pipe(
      Effect.catchTags({ DynamicUiStoreError: storageError }),
    );
  });

  const healthOf = Effect.fnUntraced(function* (
    state: DynamicPersistedState,
    modId: string,
    options: {
      readonly revision?: number | undefined;
      readonly includeSource?: boolean | undefined;
    },
  ) {
    const mod = yield* requireMod(state, modId);
    const live = (yield* liveEntries(state)).find((entry) => entry.modId === modId);
    const revision = options.revision ?? live?.revision ?? mod.record.headRevision;
    const info = yield* loadRevision(modId, revision);
    if (info === null) return yield* notFound(`"${modId}" has no revision ${revision}.`);
    const revisionList: Array<DynamicModHealth["revisions"][number]> = [];
    for (const number of (yield* store.listRevisions(modId)).toReversed().slice(0, 20)) {
      const meta = (yield* loadRevision(modId, number))?.meta;
      if (meta !== undefined) {
        revisionList.push({
          revision: number,
          createdAt: meta.createdAt,
          actor: meta.actor,
          warnings: meta.warnings,
        });
      }
    }
    const errors = [...broker.errorsFor(modId, revision)];
    if (info.broken !== null) errors.push({ phase: "load", message: info.broken, count: 1 });
    const health: DynamicModHealth = {
      id: modId,
      name: info.manifest.name,
      headRevision: mod.record.headRevision,
      liveRevision: live?.revision ?? null,
      state: live?.state ?? null,
      status: modStatus(state, modId, revision),
      disabled: state.disabled.includes(modId),
      quarantine: state.quarantine[modId] ?? null,
      inViews: state.views
        .filter((view) => view.pins.some((pin) => pin.modId === modId))
        .map((view) => view.id),
      origin: mod.record.origin,
      capabilities: info.manifest.capabilities,
      contributions: info.manifest.contributes.map(dynamicContributionKey),
      revisions: revisionList,
      errors,
      mounts: broker.mountReports(modId, revision),
      ...(options.includeSource === true
        ? { source: { revision, ...(yield* sourceOf(modId, revision)) } }
        : {}),
    };
    return health;
  });

  const status = Effect.fn("DynamicUi.status")(function* (
    input: {
      readonly id?: string | undefined;
      readonly revision?: number | undefined;
      readonly includeSource?: boolean | undefined;
    } = {},
  ) {
    const state = yield* Ref.get(stateRef);
    const ids =
      input.id !== undefined ? [input.id] : (yield* liveEntries(state)).map((entry) => entry.modId);
    const healths = yield* Effect.forEach(ids, (id) =>
      healthOf(state, id, input.id === undefined ? {} : input).pipe(
        Effect.catchTags({ DynamicUiStoreError: storageError }),
      ),
    );
    return {
      modsEnabled: state.modsEnabled,
      agentsMayChangeUi: state.agentsMayChangeUi,
      activeViewId: state.activeViewId,
      clients: broker.clients().map(({ clientId, surface, route, visible, focusedAt }) => ({
        clientId,
        surface,
        route,
        visible,
        focusedAt,
      })),
      mods: healths,
    } satisfies DynamicUiStatus;
  });

  // ── Stream, reports, storage, probes ──────────────────────────────────────────

  const streamIndex = (client: {
    readonly clientId: string;
    readonly surface: "desktop" | "web";
    readonly visible: boolean;
    readonly canWrite: boolean;
  }): Stream.Stream<DynamicUiStreamEvent> =>
    Stream.unwrap(
      Effect.gen(function* () {
        const indexSubscription = yield* PubSub.subscribe(indexChanges);
        const storageSubscription = yield* PubSub.subscribe(storageChanges);
        const probes = yield* broker.connect(client);
        const snapshot = yield* Ref.get(publishedRef);
        const indexes = Stream.concat(
          Stream.make(snapshot.index),
          Stream.fromSubscription(indexSubscription).pipe(
            Stream.filter((update) => update.seq > snapshot.seq),
            Stream.map((update) => update.index),
          ),
        ).pipe(Stream.map((index): DynamicUiStreamEvent => ({ type: "index", index })));
        return Stream.mergeAll(
          [
            indexes,
            Stream.fromSubscription(storageSubscription),
            Stream.fromQueue(probes).pipe(
              Stream.map((probe): DynamicUiStreamEvent => ({ type: "probe", probe })),
            ),
          ],
          { concurrency: "unbounded" },
        );
      }),
    );

  /** Marks errored mods in the index, and quarantines a revision that keeps failing. */
  const onErrors = (
    modId: string,
    revision: number,
    outcome: { readonly newlyErrored: boolean; readonly quarantineReason: string | null },
  ) =>
    locked(
      Effect.gen(function* () {
        const state = yield* Ref.get(stateRef);
        const live = composedMods(coreOf(state)).find((entry) => entry.modId === modId);
        if (live?.revision !== revision || state.quarantine[modId] !== undefined) {
          if (outcome.newlyErrored) yield* bumpSeq(state);
          return;
        }
        if (outcome.quarantineReason === null) {
          if (outcome.newlyErrored) yield* bumpSeq(state);
          return;
        }
        const at = yield* nowIso;
        yield* commit(
          state,
          {
            ...state,
            quarantine: {
              ...state.quarantine,
              [modId]: { revision, reason: outcome.quarantineReason, at },
            },
          },
          null,
        );
      }).pipe(Effect.catchTags({ DynamicUiStoreError: storageError })),
    );

  const recordReport = Effect.fn("DynamicUi.recordReport")(function* (input: {
    readonly clientId: string;
    readonly report: DynamicUiReport;
    readonly canWrite: boolean;
  }) {
    if (!(yield* broker.admit(input.clientId))) return;
    const report = input.report;
    switch (report._tag) {
      case "Presence":
        return yield* broker.presence(input.clientId, {
          visible: report.visible,
          focusedAt: report.focusedAt,
          route: report.route,
        });
      case "Mounted":
        return yield* broker.recordMounted(input.clientId, report);
      case "Errors": {
        const outcome = yield* broker.recordErrors(input.clientId, report);
        if (outcome.newlyErrored || outcome.quarantineReason !== null) {
          yield* onErrors(report.modId, report.revision, outcome);
        }
        return;
      }
      case "ProbeReply":
        return yield* broker.reply(input.clientId, report.probeId, report.result);
    }
  });

  const storageGet = Effect.fn("DynamicUi.storageGet")(function* (modId: string) {
    yield* requireMod(yield* Ref.get(stateRef), modId);
    const values = yield* store
      .readStorage(modId)
      .pipe(Effect.catchTags({ DynamicUiStoreError: storageError }));
    return { values };
  });

  const storageLock = yield* Semaphore.make(1);
  const storageSet = Effect.fn("DynamicUi.storageSet")(function* (input: {
    readonly modId: string;
    readonly key: string;
    readonly value: Schema.Json;
  }) {
    yield* requireMod(yield* Ref.get(stateRef), input.modId);
    yield* storageLock.withPermits(1)(
      Effect.gen(function* () {
        const current = yield* store.readStorage(input.modId);
        const { [input.key]: _previous, ...rest } = current;
        const next = input.value === null ? rest : { ...rest, [input.key]: input.value };
        if (Buffer.byteLength(encodeStorageValues(next)) > DYNAMIC_MOD_LIMITS.modStateBytes) {
          return yield* new DynamicUiError({
            code: "E_LIMIT",
            message: `A mod stores at most ${DYNAMIC_MOD_LIMITS.modStateBytes} bytes.`,
          });
        }
        yield* store.writeStorage(input.modId, next);
        yield* PubSub.publish(storageChanges, {
          type: "storage",
          modId: input.modId,
          key: input.key,
          value: input.value,
        });
      }).pipe(Effect.catchTags({ DynamicUiStoreError: storageError })),
    );
  });

  const probe = Effect.fn("DynamicUi.probe")(function* (input: {
    readonly clientId?: string | undefined;
    readonly modId?: string | undefined;
    readonly selector?: string | undefined;
    readonly maxNodes?: number | undefined;
  }) {
    return yield* broker.probe({
      clientId: input.clientId,
      request: {
        kind: "inspect",
        ...(input.modId === undefined ? {} : { modId: input.modId }),
        ...(input.selector === undefined ? {} : { selector: input.selector }),
        maxNodes: Math.min(DYNAMIC_MOD_LIMITS.inspectNodes, Math.max(1, input.maxNodes ?? 120)),
      },
    });
  });

  const command = Effect.fn("DynamicUi.command")(function* (
    input: DynamicUiCommand,
    actor: DynamicActor,
  ) {
    switch (input._tag) {
      case "Keep":
        return yield* keep(input.modId, actor);
      case "Unkeep":
        return yield* unkeep(input.modId, actor);
      case "Remove":
        return yield* removeMod(input.modId, actor);
      case "RevertPending":
        return yield* revertPending(input.modId, actor);
      case "SetDisabled":
        return yield* setDisabled(input.modId, input.disabled, actor);
      case "DeleteMod":
        return yield* deleteMod(input.modId, actor);
      case "RestoreRevision":
        return yield* restoreRevision(input.modId, input.revision, actor);
      case "Unquarantine":
        return yield* unquarantine(input.modId, actor);
      case "DiscardDraft":
        return yield* discardDraft(actor);
      case "SaveView":
        return yield* saveView(input.name, actor);
      case "SwitchView":
        return yield* switchView(input.viewId, input.draft, actor);
      case "RenameView":
        return yield* renameView(input.viewId, input.name, actor);
      case "DuplicateView":
        return yield* duplicateView(input.viewId, input.name, actor);
      case "DeleteView":
        return yield* deleteView(input.viewId, actor);
      case "Undo":
        return yield* undo(input.steps ?? 1, actor);
      case "Redo":
        return yield* redo(input.steps ?? 1, actor);
      case "SetModsEnabled":
        return yield* setModsEnabled(input.enabled, actor);
      case "SetAgentsMayChangeUi":
        return yield* setAgentsMayChangeUi(input.enabled, actor);
      case "SetPolicy":
        return yield* setPolicy(input, actor);
      case "ImportPackage":
        return yield* importPackage(input.package, actor);
      case "ExportPackage": {
        const pkg = yield* exportPackage(input.target);
        return {
          seq: (yield* Ref.get(stateRef)).seq,
          package: pkg,
        } satisfies DynamicUiCommandResult;
      }
    }
  });

  yield* collectGarbage.pipe(Effect.ignoreCause({ log: true }));
  yield* publish.pipe(Effect.ignoreCause({ log: true }));

  return DynamicUi.of({
    applyMod,
    removeMod,
    keep,
    unkeep,
    revertPending,
    setDisabled,
    deleteMod,
    restoreRevision,
    unquarantine,
    discardDraft,
    saveView,
    switchView,
    renameView,
    duplicateView,
    deleteView,
    undo,
    redo,
    setModsEnabled,
    setAgentsMayChangeUi,
    setPolicy,
    importPackage,
    exportPackage,
    command,
    getBundle,
    getSource,
    index: Ref.get(publishedRef).pipe(Effect.map((published) => published.index)),
    status,
    history,
    streamIndex,
    recordReport,
    storageGet,
    storageSet,
    probe,
    awaitMount: broker.awaitMount,
  });
});

export const layer = Layer.effect(DynamicUi, make).pipe(Layer.provide(DynamicUiStore.layer));
