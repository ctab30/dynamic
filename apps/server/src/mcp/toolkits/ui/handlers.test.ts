import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import { EnvironmentId, ProviderInstanceId, ThreadId } from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Stream from "effect/Stream";
import type { Tool } from "effect/ai";

import * as ServerConfig from "../../../config.ts";
import * as DynamicUi from "../../../dynamic/DynamicUi.ts";
import * as EnvironmentTheme from "../../../environmentTheme.ts";
import * as ThreadCommandExecutor from "../../../orchestration-v2/ThreadCommandExecutor.ts";
import * as ServerSettings from "../../../serverSettings.ts";
import * as McpInvocationContext from "../../McpInvocationContext.ts";
import * as McpToolAccess from "../../McpToolAccess.ts";
import { liveThreadsLayer } from "../../McpToolAccess.testkit.ts";
import * as UiHandlers from "./handlers.ts";
import { UiToolkit } from "./tools.ts";

const threadId = ThreadId.make("thread:ui-agent");

const card = (text: string) => ({
  name: "Card",
  contributes: [{ kind: "slot" as const, slot: "sidebar.footer", export: "Card" }],
  files: { "mod.tsx": `export function Card() {\n  return <div>${text}</div>;\n}\n` },
  wait: false,
});

const threadCaller = {
  threadId,
  providerSessionId: "provider:ui",
  providerInstanceId: ProviderInstanceId.make("codex"),
};
const readOnlyClient = { sessionId: "client:ui", label: "Viewer", access: "read-only" as const };

const layerFor = (caller: "thread" | "read-only client" = "thread") =>
  McpToolAccess.HandlersLayer.layer(UiHandlers.layer).pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        ThreadCommandExecutor.layer,
        Layer.succeed(McpInvocationContext.McpInvocationContext, {
          environmentId: EnvironmentId.make("environment:ui"),
          requestNamespace: "provider:ui",
          thread: caller === "thread" ? threadCaller : undefined,
          client: caller === "thread" ? undefined : readOnlyClient,
          capabilities: new Set(["orchestration" as const]),
          issuedAt: 0,
        }),
        liveThreadsLayer,
        DynamicUi.layer.pipe(
          Layer.provideMerge(EnvironmentTheme.layer),
          Layer.provideMerge(ServerSettings.layerTest()),
          Layer.provideMerge(ServerConfig.layerTest(process.cwd(), { prefix: "t3code-ui-tools-" })),
        ),
      ),
    ),
    Layer.provideMerge(NodeServices.layer),
  );

/** The result the agent sees: the tool's success or its returned failure. */
const call = <Name extends keyof typeof UiToolkit.tools>(
  name: Name,
  params: Tool.Parameters<(typeof UiToolkit.tools)[Name]>,
) =>
  Effect.flatMap(UiToolkit, (toolkit) =>
    toolkit.handle(name, params as never).pipe(Stream.unwrap, Stream.runCollect),
  ).pipe(Effect.map((results) => results.at(-1)?.result as Record<string, unknown>));

it.effect("an applied mod is an unsaved change made by the calling thread and its model", () =>
  Effect.gen(function* () {
    const applied = yield* call("ui_mod_apply", { id: "card", ...card("Hello") });
    expect(applied).toMatchObject({ ok: true, revision: 1, state: "pending-add" });

    const status = yield* call("ui_mod_status", { id: "card" });
    expect(status).toMatchObject({
      mods: [
        {
          id: "card",
          state: "pending-add",
          origin: { kind: "agent", threadId, model: "gpt-5" },
          revisions: [{ revision: 1, actor: { kind: "agent", threadId } }],
        },
      ],
    });

    const guide = yield* call("ui_guide", {});
    expect(guide.topic).toBe("overview");
    expect(guide.guide).toContain('- card "Card" r1, pending-add');
  }).pipe(Effect.provide(layerFor())),
);

it.effect("a compile error changes nothing and points at the line with a frame", () =>
  Effect.gen(function* () {
    const result = yield* call("ui_mod_apply", {
      id: "broken",
      ...card("Hello"),
      files: { "mod.tsx": "export function Card() {\n  return <div>;\n}\n" },
    });
    expect(result).toMatchObject({
      ok: false,
      revision: 0,
      compile: { diagnostics: [{ code: "E_SYNTAX", file: "mod.tsx", line: 2 }] },
    });
    expect(
      (result.compile as { diagnostics: Array<{ frame?: string }> }).diagnostics[0]?.frame,
    ).toContain("return <div>;");
    expect(yield* call("ui_view", { action: "list" })).toMatchObject({ unsaved: [] });
  }).pipe(Effect.provide(layerFor())),
);

it.effect("edits fix the latest revision without resending files", () =>
  Effect.gen(function* () {
    yield* call("ui_mod_apply", { id: "card", ...card("Hello") });
    const fixed = yield* call("ui_mod_apply", {
      id: "card",
      edits: [{ file: "mod.tsx", find: "Hello", replace: "Hi there" }],
      wait: false,
    });
    expect(fixed).toMatchObject({ ok: true, revision: 2, state: "pending-add" });
    const status = yield* call("ui_mod_status", { id: "card", includeSource: true });
    expect(status).toMatchObject({
      mods: [
        { source: { revision: 2, files: { "mod.tsx": expect.stringContaining("Hi there") } } },
      ],
    });

    const missed = yield* call("ui_mod_apply", {
      id: "card",
      edits: [{ file: "mod.tsx", find: "Goodbye", replace: "x" }],
      wait: false,
    });
    expect(missed).toMatchObject({
      ok: false,
      revision: 2,
      compile: { diagnostics: [{ code: "E_EDIT_NOT_FOUND" }] },
    });
  }).pipe(Effect.provide(layerFor())),
);

it.effect("writes stop when the user turns agent changes off; reads keep working", () =>
  Effect.gen(function* () {
    yield* call("ui_mod_apply", { id: "card", ...card("Hello") });
    const dynamic = yield* DynamicUi.DynamicUi;
    yield* dynamic.setAgentsMayChangeUi(false, { kind: "user" });

    const refused = "The user turned off agent changes to the interface in Settings, Dynamic.";
    expect(yield* call("ui_mod_apply", { id: "card", ...card("Again") })).toMatchObject({
      _tag: "OrchestratorMcpFailure",
      code: "capability_denied",
      message: refused,
    });
    expect(yield* call("ui_mod_remove", { id: "card" })).toMatchObject({ message: refused });
    expect(yield* call("ui_view", { action: "discard" })).toMatchObject({ message: refused });
    expect(yield* call("ui_history", { action: "undo" })).toMatchObject({ message: refused });

    expect(yield* call("ui_mod_status", {})).toMatchObject({
      agentsMayChangeUi: false,
      mods: [{ id: "card" }],
    });
    expect(yield* call("ui_view", { action: "list" })).toMatchObject({
      unsaved: [{ op: "add", modId: "card" }],
    });
  }).pipe(Effect.provide(layerFor())),
);

it.effect("a read-only client reads the interface but cannot change it", () =>
  Effect.gen(function* () {
    expect(yield* call("ui_mod_apply", { id: "card", ...card("Hello") })).toMatchObject({
      _tag: "OrchestratorMcpFailure",
      code: "capability_denied",
    });
    expect(yield* call("ui_guide", { topic: "slots" })).toMatchObject({ topic: "slots" });
    expect(yield* call("ui_history", { action: "list" })).toEqual({
      entries: [],
      undo: null,
      redo: null,
    });
  }).pipe(Effect.provide(layerFor("read-only client"))),
);

it.effect("removing reports what the user sees: gone, or an unsaved removal of a kept mod", () =>
  Effect.gen(function* () {
    yield* call("ui_mod_apply", { id: "draft-only", ...card("A") });
    expect(yield* call("ui_mod_remove", { id: "draft-only" })).toMatchObject({
      outcome: "removed",
    });

    yield* call("ui_mod_apply", { id: "kept", ...card("B") });
    const saved = yield* call("ui_view", { action: "save", name: "Mine" });
    expect(saved).toMatchObject({ activeViewId: expect.any(String), unsaved: [] });

    expect(yield* call("ui_mod_remove", { id: "kept" })).toMatchObject({
      outcome: "pending-removal",
    });
    expect(yield* call("ui_mod_remove", { id: "kept" })).toMatchObject({
      outcome: "already-removed",
    });
    expect(yield* call("ui_mod_remove", { id: "draft-only" })).toMatchObject({
      code: "invalid_request",
    });
  }).pipe(Effect.provide(layerFor())),
);

it.effect("switching views with unsaved changes needs the user's choice", () =>
  Effect.gen(function* () {
    yield* call("ui_mod_apply", { id: "kept", ...card("A") });
    const saved = yield* call("ui_view", { action: "save", name: "Mine" });
    const mine = saved.activeViewId as string;
    yield* call("ui_mod_apply", { id: "extra", ...card("B") });

    expect(yield* call("ui_view", { action: "switch", viewId: "original" })).toMatchObject({
      code: "invalid_request",
      message: expect.stringContaining("Ask the user"),
    });
    expect(
      yield* call("ui_view", { action: "switch", viewId: "original", draft: "discard" }),
    ).toMatchObject({ activeViewId: "original", unsaved: [] });
    expect(yield* call("ui_view", { action: "rename", viewId: mine })).toMatchObject({
      code: "invalid_request",
    });
    expect(yield* call("ui_view", { action: "switch", viewId: mine })).toMatchObject({
      activeViewId: mine,
      views: expect.arrayContaining([expect.objectContaining({ id: mine, name: "Mine" })]),
    });
  }).pipe(Effect.provide(layerFor())),
);

it.effect("undo takes back the last change and restore brings back an old revision", () =>
  Effect.gen(function* () {
    yield* call("ui_mod_apply", { id: "card", ...card("One") });
    yield* call("ui_mod_apply", { id: "card", ...card("Two") });

    const undone = yield* call("ui_history", { action: "undo" });
    expect(undone).toMatchObject({ redo: "Updated Card" });
    expect(yield* call("ui_view", { action: "list" })).toMatchObject({
      unsaved: [{ op: "add", modId: "card", revision: 1 }],
    });

    yield* call("ui_history", { action: "restore", id: "card", revision: 2 });
    expect(yield* call("ui_view", { action: "list" })).toMatchObject({
      unsaved: [{ modId: "card", revision: 2 }],
    });
    expect(yield* call("ui_history", { action: "restore", id: "card" })).toMatchObject({
      code: "invalid_request",
    });
  }).pipe(Effect.provide(layerFor())),
);

it.effect("inspect says plainly when no Dynamic window is connected", () =>
  Effect.gen(function* () {
    expect(yield* call("ui_inspect", {})).toMatchObject({
      _tag: "OrchestratorMcpFailure",
      code: "orchestration_error",
      message: "No Dynamic window is connected.",
    });
  }).pipe(Effect.provide(layerFor())),
);
