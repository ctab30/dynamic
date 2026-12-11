import {
  type DynamicActor,
  type DynamicUiError,
  type DynamicUiIndex,
  OrchestratorMcpFailure,
} from "@t3tools/contracts";
import { dynamicUiGuide } from "@t3tools/shared/dynamic/guide";
import * as Effect from "effect/Effect";

import * as DynamicUi from "../../../dynamic/DynamicUi.ts";
import * as ThreadCommandExecutor from "../../../orchestration-v2/ThreadCommandExecutor.ts";
import * as McpInvocationContext from "../../McpInvocationContext.ts";
import * as McpToolAccess from "../../McpToolAccess.ts";
import type { Caller } from "../../threadAccess.ts";
import { UiToolkit } from "./tools.ts";

const toFailure = (error: DynamicUiError) =>
  new OrchestratorMcpFailure({
    code:
      error.code === "E_AGENTS_DISABLED"
        ? "capability_denied"
        : error.code === "E_UNAVAILABLE" || error.code === "E_STORAGE"
          ? "orchestration_error"
          : "invalid_request",
    message: error.message,
  });

const invalid = (message: string) =>
  new OrchestratorMcpFailure({ code: "invalid_request", message });

const viewsOf = (index: DynamicUiIndex) => ({
  activeViewId: index.activeViewId,
  views: index.views,
  unsaved: index.draft,
});

/** Runs a write as the calling agent under its thread's lock, rechecking access once it holds it. */
const asAgent = Effect.fn("UiToolkit.asAgent")(function* <A, E, R, RC>(
  check: Effect.Effect<Caller, OrchestratorMcpFailure, RC>,
  write: (actor: DynamicActor, caller: Caller) => Effect.Effect<A, E, R>,
) {
  const scope = yield* McpInvocationContext.McpInvocationContext;
  const executor = yield* ThreadCommandExecutor.ThreadCommandExecutor;
  const threadId = scope.thread?.threadId;
  const actor: DynamicActor = { kind: "agent", ...(threadId === undefined ? {} : { threadId }) };
  // The turn may have ended, or the thread's modes changed, while this waited for the lock.
  const run = Effect.flatMap(check, (caller) => write(actor, caller));
  return yield* threadId === undefined ? run : executor.withLock(threadId, run);
});

const REMOVE_NEXT = {
  removed: "The unsaved mod is gone from the user's screen. Its revisions stay in history.",
  reverted: "The unsaved update was dropped; the kept revision shows again.",
  "pending-removal":
    "The kept mod is hidden as an unsaved removal. Saving the view makes it final; discarding brings it back.",
  "already-removed": "It was already an unsaved removal.",
} as const;

const changeView = Effect.fn("UiToolkit.changeView")(function* (
  input: {
    readonly action: "save" | "switch" | "rename" | "delete" | "discard";
    readonly viewId?: string | undefined;
    readonly name?: string | undefined;
    readonly draft?: "save" | "discard" | undefined;
  },
  actor: DynamicActor,
) {
  const dynamic = yield* DynamicUi.DynamicUi;
  const name = input.name?.trim() || undefined;
  if (input.action === "save") return yield* dynamic.saveView(name, actor);
  if (input.action === "discard") return yield* dynamic.discardDraft(actor);
  if (input.viewId === undefined) {
    return yield* invalid(`\`${input.action}\` needs a \`viewId\`. \`list\` shows them.`);
  }
  if (input.action === "switch") return yield* dynamic.switchView(input.viewId, input.draft, actor);
  if (input.action === "delete") return yield* dynamic.deleteView(input.viewId, actor);
  if (name === undefined) return yield* invalid("`rename` needs the new `name`.");
  return yield* dynamic.renameView(input.viewId, name, actor);
});

export const layer = McpToolAccess.toLayer(UiToolkit, {
  ui_guide: McpToolAccess.reads(({ topic, query }) =>
    Effect.gen(function* () {
      const dynamic = yield* DynamicUi.DynamicUi;
      const index = yield* dynamic.index;
      const resolved = topic ?? "overview";
      return {
        topic: resolved,
        guide: dynamicUiGuide({ topic: resolved, query, live: index.live, library: index.library }),
      };
    }),
  ),
  ui_mod_status: McpToolAccess.reads(({ id, revision, includeSource }) =>
    Effect.flatMap(DynamicUi.DynamicUi, (dynamic) =>
      dynamic.status({ id, revision, includeSource }).pipe(Effect.mapError(toFailure)),
    ),
  ),
  ui_inspect: McpToolAccess.reads(({ modId, selector, clientId, maxNodes }) =>
    Effect.flatMap(DynamicUi.DynamicUi, (dynamic) =>
      dynamic.probe({ clientId, modId, selector, maxNodes }).pipe(Effect.mapError(toFailure)),
    ),
  ),
  ui_mod_apply: McpToolAccess.writesEnvironment((input, check) =>
    asAgent(check, (actor, caller) =>
      Effect.flatMap(DynamicUi.DynamicUi, (dynamic) =>
        dynamic
          .applyMod({ ...input, actor, model: caller.caller?.modelSelection.model })
          .pipe(Effect.mapError(toFailure)),
      ),
    ),
  ),
  ui_mod_remove: McpToolAccess.writesEnvironment(({ id }, check) =>
    asAgent(check, (actor) =>
      Effect.gen(function* () {
        const dynamic = yield* DynamicUi.DynamicUi;
        const index = yield* dynamic.index;
        const state = index.live.find((mod) => mod.id === id)?.state;
        const outcome =
          state === "pending-add"
            ? "removed"
            : state === "pending-update"
              ? "reverted"
              : state === "kept"
                ? "pending-removal"
                : index.draft.some((entry) => entry.modId === id && entry.op === "remove")
                  ? "already-removed"
                  : undefined;
        if (outcome === undefined) {
          return yield* invalid(
            `"${id}" is not live. ui_mod_status lists the live mods; ui_view and ui_history reach saved ones.`,
          );
        }
        yield* dynamic.removeMod(id, actor).pipe(Effect.mapError(toFailure));
        return { id, outcome, next: REMOVE_NEXT[outcome] };
      }),
    ),
  ),
  ui_view: McpToolAccess.either(
    ({ action }) => action === "list",
    McpToolAccess.reads(() =>
      Effect.flatMap(DynamicUi.DynamicUi, (dynamic) => Effect.map(dynamic.index, viewsOf)),
    ),
    McpToolAccess.writesEnvironment(({ action, ...input }, check) =>
      asAgent(check, (actor) =>
        Effect.gen(function* () {
          const dynamic = yield* DynamicUi.DynamicUi;
          if (action !== "list") {
            yield* changeView({ action, ...input }, actor).pipe(
              Effect.catchTags({ DynamicUiError: (error) => Effect.fail(toFailure(error)) }),
            );
          }
          return viewsOf(yield* dynamic.index);
        }),
      ),
    ),
  ),
  ui_history: McpToolAccess.either(
    ({ action }) => action === "list",
    McpToolAccess.reads(() => Effect.flatMap(DynamicUi.DynamicUi, (dynamic) => dynamic.history())),
    McpToolAccess.writesEnvironment(({ action, steps, id, revision }, check) =>
      asAgent(check, (actor) =>
        Effect.gen(function* () {
          const dynamic = yield* DynamicUi.DynamicUi;
          if (action === "restore") {
            if (id === undefined || revision === undefined) {
              return yield* invalid("`restore` needs the mod `id` and the `revision`.");
            }
            yield* dynamic.restoreRevision(id, revision, actor).pipe(Effect.mapError(toFailure));
          } else if (action !== "list") {
            const step = action === "undo" ? dynamic.undo : dynamic.redo;
            yield* step(steps ?? 1, actor).pipe(Effect.mapError(toFailure));
          }
          return yield* dynamic.history();
        }),
      ),
    ),
  ),
});
