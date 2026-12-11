import {
  DYNAMIC_EMPTY_POLICIES,
  DynamicModOrigin,
  NonNegativeInt,
  DYNAMIC_ORIGINAL_VIEW_ID,
  DynamicActor,
  DynamicDraftOp,
  DynamicModId,
  DynamicModRevision,
  DynamicPin,
  DynamicPolicies,
  DynamicQuarantine,
  type DynamicModState,
  DynamicView,
  DynamicViewId,
} from "@t3tools/contracts";
import * as Schema from "effect/Schema";

/**
 * The undoable part of the state: only ids, names and numbers (docs/dynamic/ENGINE_SPEC.md §7.1).
 * Settings, policies and quarantine are not undone.
 */
export const DynamicCoreState = Schema.Struct({
  activeViewId: DynamicViewId,
  /** User views only. The built-in Original view is synthesized and never stored. */
  views: Schema.Array(DynamicView),
  /** At most one op per mod. */
  draft: Schema.Array(DynamicDraftOp),
  disabled: Schema.Array(DynamicModId),
  /** Deleted mods stay on disk until no history entry can bring them back. */
  deleted: Schema.Array(DynamicModId),
});
export type DynamicCoreState = typeof DynamicCoreState.Type;

/** `state.json`. */
export const DynamicPersistedState = Schema.Struct({
  version: Schema.Literal(1),
  seq: NonNegativeInt,
  ...DynamicCoreState.fields,
  quarantine: Schema.Record(DynamicModId, DynamicQuarantine),
  modsEnabled: Schema.Boolean,
  agentsMayChangeUi: Schema.Boolean,
  policies: DynamicPolicies,
});
export type DynamicPersistedState = typeof DynamicPersistedState.Type;

export const INITIAL_DYNAMIC_STATE: DynamicPersistedState = {
  version: 1,
  seq: 0,
  activeViewId: DYNAMIC_ORIGINAL_VIEW_ID,
  views: [],
  draft: [],
  disabled: [],
  deleted: [],
  quarantine: {},
  modsEnabled: true,
  agentsMayChangeUi: true,
  policies: DYNAMIC_EMPTY_POLICIES,
};

/** `mods/<id>/mod.json`. */
export const DynamicModRecord = Schema.Struct({
  id: DynamicModId,
  headRevision: DynamicModRevision,
  origin: DynamicModOrigin,
  createdAt: Schema.String,
});
export type DynamicModRecord = typeof DynamicModRecord.Type;

/** `mods/<id>/rev-<n>/meta.json`. */
export const DynamicRevisionMeta = Schema.Struct({
  revision: DynamicModRevision,
  createdAt: Schema.String,
  actor: DynamicActor,
  /** Source file paths, so the files folder needs no recursive listing. */
  files: Schema.Array(Schema.String),
  sourceHash: Schema.String,
  bundleHash: Schema.String,
  compilerVersion: Schema.String,
  hostHash: Schema.String,
  capabilities: Schema.Array(Schema.String),
  warnings: NonNegativeInt,
});
export type DynamicRevisionMeta = typeof DynamicRevisionMeta.Type;

export const coreOf = (state: DynamicPersistedState): DynamicCoreState => ({
  activeViewId: state.activeViewId,
  views: state.views,
  draft: state.draft,
  disabled: state.disabled,
  deleted: state.deleted,
});

export const activePins = (core: DynamicCoreState): ReadonlyArray<DynamicPin> =>
  core.views.find((view) => view.id === core.activeViewId)?.pins ?? [];

export const draftOpFor = (core: DynamicCoreState, modId: string): DynamicDraftOp | undefined =>
  core.draft.find((op) => op.modId === modId);

const withoutOp = (draft: ReadonlyArray<DynamicDraftOp>, modId: string) =>
  draft.filter((op) => op.modId !== modId);

/**
 * The mods the active view plus draft would show, in a stable order, before the
 * disabled, quarantined and kill-switch filters.
 */
export function composedMods(core: DynamicCoreState): ReadonlyArray<{
  readonly modId: string;
  readonly revision: number;
  readonly state: DynamicModState;
}> {
  const out = new Map<string, { modId: string; revision: number; state: DynamicModState }>();
  for (const pin of activePins(core)) {
    out.set(pin.modId, { modId: pin.modId, revision: pin.revision, state: "kept" });
  }
  for (const op of core.draft) {
    if (op.op === "remove") {
      out.delete(op.modId);
    } else if (op.revision !== undefined) {
      out.set(op.modId, {
        modId: op.modId,
        revision: op.revision,
        state: op.op === "add" ? "pending-add" : "pending-update",
      });
    }
  }
  const deleted = new Set(core.deleted);
  return [...out.values()].filter((entry) => !deleted.has(entry.modId));
}

/**
 * Makes `revision` the mod's live revision as an unsaved change: an op relative to the active
 * view's pin, or no op when the pin already matches.
 */
export function setLiveRevision(
  core: DynamicCoreState,
  input: {
    readonly modId: string;
    readonly revision: number;
    readonly at: string;
    readonly actor: DynamicActor;
  },
): DynamicCoreState {
  const pinned = activePins(core).find((pin) => pin.modId === input.modId)?.revision;
  const draft = withoutOp(core.draft, input.modId);
  if (pinned === input.revision) return { ...core, draft };
  return {
    ...core,
    draft: [
      ...draft,
      {
        op: pinned === undefined ? "add" : "update",
        modId: input.modId,
        revision: input.revision,
        at: input.at,
        actor: input.actor,
      },
    ],
  };
}

/** Re-expresses the draft against the active view after its pins changed under it. */
export function rebaseDraft(core: DynamicCoreState): DynamicCoreState {
  const pins = new Map(activePins(core).map((pin) => [pin.modId, pin.revision]));
  const draft: Array<DynamicDraftOp> = [];
  for (const op of core.draft) {
    const pinned = pins.get(op.modId);
    if (op.op === "remove") {
      if (pinned !== undefined) draft.push(op);
      continue;
    }
    if (op.revision === undefined || pinned === op.revision) continue;
    draft.push({ ...op, op: pinned === undefined ? "add" : "update" });
  }
  return { ...core, draft };
}

export function replaceActivePins(
  core: DynamicCoreState,
  pins: ReadonlyArray<DynamicPin>,
  at: string,
): DynamicCoreState {
  return {
    ...core,
    views: core.views.map((view) =>
      view.id === core.activeViewId ? { ...view, pins, updatedAt: at } : view,
    ),
  };
}

/** The pins the active view would have with every draft op folded in. */
export const foldedPins = (core: DynamicCoreState): ReadonlyArray<DynamicPin> =>
  composedMods(core).map(({ modId, revision }) => ({ modId, revision }));

/** Folds one mod's op into the active view's pins. */
export function foldOp(core: DynamicCoreState, modId: string, at: string): DynamicCoreState {
  const op = draftOpFor(core, modId);
  if (op === undefined) return core;
  const pins = activePins(core).filter((pin) => pin.modId !== modId);
  if (op.op !== "remove" && op.revision !== undefined) pins.push({ modId, revision: op.revision });
  return { ...replaceActivePins(core, pins, at), draft: withoutOp(core.draft, modId) };
}

export const dropOp = (core: DynamicCoreState, modId: string): DynamicCoreState => ({
  ...core,
  draft: withoutOp(core.draft, modId),
});

function slugifyViewId(name: string, taken: ReadonlySet<string>): string {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "view";
  const root = base === DYNAMIC_ORIGINAL_VIEW_ID ? "view" : base;
  if (!taken.has(root)) return root;
  for (let suffix = 2; ; suffix += 1) {
    const candidate = `${root.slice(0, 56)}-${suffix}`;
    if (!taken.has(candidate)) return candidate;
  }
}

/** "View N" with the smallest N no view uses. */
export function nextViewName(views: ReadonlyArray<DynamicView>): string {
  const names = new Set(views.map((view) => view.name));
  for (let index = views.length + 1; ; index += 1) {
    const name = `View ${index}`;
    if (!names.has(name)) return name;
  }
}

export function makeView(
  core: DynamicCoreState,
  input: {
    readonly name: string;
    readonly pins: ReadonlyArray<DynamicPin>;
    readonly at: string;
    readonly themeId?: string | undefined;
  },
): DynamicView {
  const taken = new Set([DYNAMIC_ORIGINAL_VIEW_ID, ...core.views.map((view) => view.id)]);
  return {
    id: slugifyViewId(input.name, taken),
    name: input.name,
    pins: input.pins,
    ...(input.themeId === undefined ? {} : { themeId: input.themeId }),
    createdAt: input.at,
    updatedAt: input.at,
  };
}

export const ORIGINAL_VIEW: DynamicView = {
  id: DYNAMIC_ORIGINAL_VIEW_ID,
  name: "Original",
  builtIn: "original",
  pins: [],
  createdAt: "1970-01-01T00:00:00.000Z",
  updatedAt: "1970-01-01T00:00:00.000Z",
};
