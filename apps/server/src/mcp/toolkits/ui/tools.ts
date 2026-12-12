import {
  DynamicActor,
  DynamicCapability,
  DynamicClientId,
  DynamicContribution,
  DynamicDraftEntry,
  DynamicIndexView,
  DynamicModApplyResult,
  DynamicModId,
  DynamicModManifest,
  DynamicModOrigin,
  DynamicModState,
  DynamicModStatus,
  DynamicMountClient,
  DynamicMountReport,
  DynamicProbe,
  DynamicProbeResult,
  DynamicQuarantine,
  DynamicRuntimeError,
  DynamicViewId,
  NonNegativeInt,
  OrchestratorMcpFailure,
} from "@t3tools/contracts";
import { DYNAMIC_GUIDE_TOPICS } from "@t3tools/shared/dynamic/guide";
import * as Schema from "effect/Schema";
import { Tool, Toolkit } from "effect/ai";

import * as DynamicUi from "../../../dynamic/DynamicUi.ts";
import * as ThreadCommandExecutor from "../../../orchestration-v2/ThreadCommandExecutor.ts";
import * as ThreadManagementService from "../../../orchestration-v2/ThreadManagementService.ts";
import * as McpInvocationContext from "../../McpInvocationContext.ts";

const shared = {
  failure: OrchestratorMcpFailure,
  failureMode: "return" as const,
  dependencies: [
    McpInvocationContext.McpInvocationContext,
    ThreadManagementService.ThreadManagementService,
    ThreadCommandExecutor.ThreadCommandExecutor,
    DynamicUi.DynamicUi,
  ],
};

const ModId = DynamicModId.annotate({ description: "The mod's id, e.g. `pulse`." });

const GuideTool = Tool.make("ui_guide", {
  ...shared,
  description:
    "Read before changing Dynamic's own interface, only when the user asks to change, add or remove something in this app. Returns the mod API, slots, override points, stable selectors, placement rules, the live mods, and the rules. Call `ui_inspect` next, then `ui_mod_apply`. Prefer a flow slot or a panel. Reserve `app.overlay` for a transient popover.",
  parameters: Schema.Struct({
    topic: Schema.optionalKey(
      Schema.Literals(DYNAMIC_GUIDE_TOPICS).annotate({ description: "Default `overview`." }),
    ),
    query: Schema.optionalKey(
      Schema.String.annotate({ description: "With `internals`: a path or export name." }),
    ),
  }),
  success: Schema.Struct({
    topic: Schema.Literals(DYNAMIC_GUIDE_TOPICS),
    guide: Schema.String,
  }),
})
  .annotate(Tool.Readonly, true)
  .annotate(Tool.Destructive, false);

const ModApplyTool = Tool.make("ui_mod_apply", {
  ...shared,
  description:
    "Create or update a mod: TSX, CSS and behavior loaded live into Dynamic's running interface, only when the user asks to change this app. Call `ui_inspect` first and avoid occupied slots. The same `id` updates it. Returns compile diagnostics, or shows the change live as unsaved and reports whether it mounted, with runtime errors and `layoutWarnings` / `collisions` when it overlaps chrome, another mod, or is clipped. Fix those before you finish. Never edit repo files to change this app's interface. Live full-access or default caller thread only.",
  parameters: Schema.Struct({
    id: ModId,
    name: Schema.optionalKey(
      Schema.String.annotate({ description: "Required on create. At most 60 characters." }),
    ),
    description: Schema.optionalKey(Schema.String),
    contributes: Schema.optionalKey(
      Schema.Array(DynamicContribution).annotate({
        description: "Required on create; omitted keeps the previous list. See `ui_guide`.",
      }),
    ),
    files: Schema.optionalKey(
      Schema.Record(Schema.String, Schema.String).annotate({
        description: 'Whole files by path, e.g. {"mod.tsx": "…", "mod.css": "…"}.',
      }),
    ),
    edits: Schema.optionalKey(
      Schema.Array(
        Schema.Struct({ file: Schema.String, find: Schema.String, replace: Schema.String }),
      ).annotate({
        description: "Exact find/replace on the latest revision; each find must match once.",
      }),
    ),
    baseRevision: Schema.optionalKey(
      NonNegativeInt.annotate({ description: "Fails if the mod moved past this revision." }),
    ),
    wait: Schema.optionalKey(
      Schema.Boolean.annotate({ description: "Default true: wait up to 4 s for the mount." }),
    ),
  }),
  success: DynamicModApplyResult,
}).annotate(Tool.Destructive, true);

const ModRemoveTool = Tool.make("ui_mod_remove", {
  ...shared,
  description:
    "Remove a mod from Dynamic's live interface. A change the user has not kept disappears; a kept mod becomes an unsaved removal the user can discard. History keeps every revision.",
  parameters: Schema.Struct({ id: ModId }),
  success: Schema.Struct({
    id: DynamicModId,
    outcome: Schema.Literals(["removed", "reverted", "pending-removal", "already-removed"]),
    next: Schema.String,
  }),
}).annotate(Tool.Destructive, true);

const ModHealth = Schema.Struct({
  id: DynamicModId,
  name: Schema.String,
  headRevision: NonNegativeInt,
  liveRevision: Schema.NullOr(NonNegativeInt),
  state: Schema.NullOr(DynamicModState),
  status: DynamicModStatus,
  disabled: Schema.Boolean,
  quarantine: Schema.NullOr(DynamicQuarantine),
  inViews: Schema.Array(Schema.String),
  origin: DynamicModOrigin,
  capabilities: Schema.Array(DynamicCapability),
  contributions: Schema.Array(Schema.String),
  revisions: Schema.Array(
    Schema.Struct({
      revision: NonNegativeInt,
      createdAt: Schema.String,
      actor: DynamicActor,
      warnings: NonNegativeInt,
    }),
  ),
  errors: Schema.Array(DynamicRuntimeError),
  mounts: Schema.Array(DynamicMountReport),
  source: Schema.optionalKey(
    Schema.Struct({
      revision: NonNegativeInt,
      manifest: DynamicModManifest,
      files: Schema.Record(Schema.String, Schema.String),
    }),
  ),
});

const ModStatusTool = Tool.make("ui_mod_status", {
  ...shared,
  description:
    "Read a mod's health on connected clients, its recent errors mapped to source lines, its revisions, `mounts[].layoutWarnings` and `collisions`, and with `includeSource` its files. Use after `ui_mod_apply` reports errors or a layout warning, or when the user says a mod looks wrong.",
  parameters: Schema.Struct({
    id: Schema.optionalKey(ModId.annotate({ description: "Omit for every live mod." })),
    revision: Schema.optionalKey(NonNegativeInt),
    includeSource: Schema.optionalKey(Schema.Boolean),
  }),
  success: Schema.Struct({
    modsEnabled: Schema.Boolean,
    agentsMayChangeUi: Schema.Boolean,
    activeViewId: Schema.String,
    clients: Schema.Array(
      Schema.Struct({ ...DynamicMountClient.fields, focusedAt: Schema.NullOr(Schema.String) }),
    ),
    mods: Schema.Array(ModHealth),
  }),
})
  .annotate(Tool.Readonly, true)
  .annotate(Tool.Destructive, false);

const InspectTool = Tool.make("ui_inspect", {
  ...shared,
  description:
    "Outline what a connected Dynamic window shows, including `layout`: viewport-sized chrome landmarks and every slot, panel, page and anchor with its rect, flow, available space and which mods occupy it. Also lists elements, text, sizes, and problems such as clipped or low-contrast. Call this before `ui_mod_apply`. Scope it with a mod or a CSS selector to check one result.",
  parameters: Schema.Struct({
    modId: Schema.optionalKey(DynamicModId),
    selector: DynamicProbe.fields.selector,
    clientId: Schema.optionalKey(
      DynamicClientId.annotate({ description: "Default: the user's focused window." }),
    ),
    maxNodes: Schema.optionalKey(
      Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 200 })).annotate({
        description: "Default 120.",
      }),
    ),
  }),
  success: DynamicProbeResult,
})
  .annotate(Tool.Readonly, true)
  .annotate(Tool.Destructive, false);

const ViewTool = Tool.make("ui_view", {
  ...shared,
  description:
    "Manage Dynamic views, saved sets of mods the user switches between: `list`, `save` the unsaved changes into the active view or a new named one, `switch`, `rename`, `delete`, or `discard` the unsaved changes. The built-in Original view is the stock interface and cannot change. Only when the user asks.",
  parameters: Schema.Struct({
    action: Schema.Literals(["list", "save", "switch", "rename", "delete", "discard"]),
    viewId: Schema.optionalKey(DynamicViewId),
    name: Schema.optionalKey(
      Schema.String.annotate({ description: "`save`: a new view's name. `rename`: required." }),
    ),
    draft: Schema.optionalKey(
      Schema.Literals(["save", "discard"]).annotate({
        description: "`switch` with unsaved changes: what the user chose to do with them.",
      }),
    ),
  }),
  success: Schema.Struct({
    activeViewId: Schema.String,
    views: Schema.Array(DynamicIndexView),
    unsaved: Schema.Array(DynamicDraftEntry),
  }),
}).annotate(Tool.Destructive, true);

const HistoryTool = Tool.make("ui_history", {
  ...shared,
  description:
    "List recent changes to Dynamic's mods and views, undo or redo them, or restore a mod to an earlier revision as an unsaved change. Only when the user asks.",
  parameters: Schema.Struct({
    action: Schema.Literals(["list", "undo", "redo", "restore"]),
    steps: Schema.optionalKey(
      Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 50 })).annotate({
        description: "Undo or redo count, default 1.",
      }),
    ),
    id: Schema.optionalKey(ModId.annotate({ description: "`restore`: the mod." })),
    revision: Schema.optionalKey(
      NonNegativeInt.annotate({ description: "`restore`: the revision." }),
    ),
  }),
  success: Schema.Struct({
    entries: Schema.Array(
      Schema.Struct({
        seq: NonNegativeInt,
        at: Schema.String,
        actor: DynamicActor,
        label: Schema.String,
        kind: Schema.Literals(["change", "undo", "redo"]),
      }),
    ),
    undo: Schema.NullOr(Schema.String),
    redo: Schema.NullOr(Schema.String),
  }),
}).annotate(Tool.Destructive, true);

export const UiToolkit = Toolkit.make(
  GuideTool,
  ModApplyTool,
  ModRemoveTool,
  ModStatusTool,
  InspectTool,
  ViewTool,
  HistoryTool,
);
