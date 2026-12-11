// An eval harness, not server code: it runs the server's Dynamic service in process.
import * as NodeServices from "@effect/platform-node/NodeServices";
import {
  type DynamicContribution,
  type DynamicLiveMod,
  type DynamicUiReport,
  EnvironmentId,
  ProviderInstanceId,
  ThreadId,
} from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as ManagedRuntime from "effect/ManagedRuntime";
import * as Stream from "effect/Stream";
import { Tool } from "effect/ai";

import * as ServerConfig from "../../apps/server/src/config.ts";
import * as DynamicUi from "../../apps/server/src/dynamic/DynamicUi.ts";
import * as EnvironmentTheme from "../../apps/server/src/environmentTheme.ts";
import { advertisedJsonSchema } from "../../apps/server/src/mcp/advertisedJsonSchema.ts";
import * as McpInvocationContext from "../../apps/server/src/mcp/McpInvocationContext.ts";
import * as McpToolAccess from "../../apps/server/src/mcp/McpToolAccess.ts";
import { liveThreadsLayer } from "../../apps/server/src/mcp/McpToolAccess.testkit.ts";
import * as UiHandlers from "../../apps/server/src/mcp/toolkits/ui/handlers.ts";
import { UiToolkit } from "../../apps/server/src/mcp/toolkits/ui/tools.ts";
import * as ThreadCommandExecutor from "../../apps/server/src/orchestration-v2/ThreadCommandExecutor.ts";
import * as ServerSettings from "../../apps/server/src/serverSettings.ts";

/** The tools an authoring agent gets: it learns from the guide and status alone, never the source. */
export const AUTHORING_TOOLS = ["ui_guide", "ui_mod_status", "ui_mod_apply"] as const;
export type AuthoringTool = (typeof AUTHORING_TOOLS)[number];

/** Each tool as the MCP server advertises it: its real name, description and JSON schema. */
export const authoringToolDefinitions = () =>
  AUTHORING_TOOLS.map((name) => {
    const tool: Tool.Any = UiToolkit.tools[name];
    return {
      name,
      description: Tool.getDescription(tool) ?? "",
      input_schema: advertisedJsonSchema(tool),
    };
  });

/** One live mod as a client loads it: what `mountModForTest` takes, in plain JSON. */
export interface MountMod {
  readonly id: string;
  readonly name: string;
  readonly revision: number;
  readonly contributes: ReadonlyArray<DynamicContribution>;
  readonly capabilities: DynamicLiveMod["capabilities"];
  readonly state: DynamicLiveMod["state"];
  readonly entry: string;
  readonly files: Readonly<Record<string, string>>;
  readonly css: string | null;
}

/** Loads one mod the way the Dynamic window does and returns the reports its runtime sent. */
export type Mounter = (mod: MountMod) => Promise<ReadonlyArray<DynamicUiReport>>;

const CLIENT_ID = "eval-client";
/** `liveThreadsLayer`'s threads run on this instance, so the caller owns the thread's run. */
const PROVIDER_INSTANCE = ProviderInstanceId.make("codex");

const layer = McpToolAccess.HandlersLayer.layer(UiHandlers.layer).pipe(
  Layer.provideMerge(
    Layer.mergeAll(
      ThreadCommandExecutor.layer,
      Layer.succeed(McpInvocationContext.McpInvocationContext, {
        environmentId: EnvironmentId.make("environment:eval"),
        requestNamespace: "provider:eval",
        thread: {
          threadId: ThreadId.make("thread:eval"),
          providerSessionId: "provider:eval",
          providerInstanceId: PROVIDER_INSTANCE,
        },
        client: undefined,
        capabilities: new Set(["orchestration" as const]),
        issuedAt: 0,
      }),
      liveThreadsLayer,
      DynamicUi.layer.pipe(
        Layer.provideMerge(EnvironmentTheme.layer),
        Layer.provideMerge(ServerSettings.layerTest()),
        // A temporary state directory per session, removed when the session closes.
        Layer.provideMerge(ServerConfig.layerTest(process.cwd(), { prefix: "dynamic-authoring-" })),
      ),
    ),
  ),
  Layer.provideMerge(NodeServices.layer),
);

/** Answers each new live revision with `mount`, as one visible window connected to the server. */
const connectClient = Effect.fn("DynamicUiAuthoring.connectClient")(function* (mount: Mounter) {
  const dynamic = yield* DynamicUi.DynamicUi;
  const mounted = new Set<string>();
  const client = { clientId: CLIENT_ID, surface: "desktop", visible: true, canWrite: true };
  yield* dynamic.streamIndex(client as Parameters<typeof dynamic.streamIndex>[0]).pipe(
    Stream.runForEach((event) =>
      event.type !== "index"
        ? Effect.void
        : Effect.forEach(
            event.index.live.filter((mod) => !mounted.has(`${mod.id}@${mod.revision}`)),
            (mod) =>
              Effect.gen(function* () {
                mounted.add(`${mod.id}@${mod.revision}`);
                const bundle = yield* dynamic.getBundle(mod.bundleHash);
                const reports = yield* Effect.promise(() =>
                  mount({
                    id: mod.id,
                    name: mod.name,
                    revision: mod.revision,
                    contributes: mod.contributes,
                    capabilities: mod.capabilities,
                    state: mod.state,
                    ...bundle,
                  }),
                );
                yield* Effect.forEach(reports, (report) =>
                  dynamic.recordReport({ clientId: CLIENT_ID, report, canWrite: true }),
                );
              }).pipe(
                Effect.catchCause((cause) =>
                  Effect.logWarning("eval client could not mount", { modId: mod.id, cause }),
                ),
              ),
            { discard: true },
          ),
    ),
  );
});

export interface AuthoringSession {
  /** Calls a tool as the agent would; the result is what the agent sees, success or failure. */
  readonly call: (name: AuthoringTool, params: Record<string, unknown>) => Promise<unknown>;
  readonly close: () => Promise<void>;
}

/** A fresh Dynamic server state with one connected window that mounts through `mount`. */
export const openSession = async (mount: Mounter | null): Promise<AuthoringSession> => {
  const runtime = ManagedRuntime.make(layer);
  if (mount !== null) {
    runtime.runFork(connectClient(mount));
    // The window is connected once the broker lists it.
    await runtime.runPromise(
      Effect.gen(function* () {
        const dynamic = yield* DynamicUi.DynamicUi;
        while ((yield* dynamic.status()).clients.length === 0) yield* Effect.sleep("10 millis");
      }),
    );
  }
  return {
    call: (name, params) =>
      runtime.runPromise(
        Effect.flatMap(UiToolkit, (toolkit) =>
          toolkit.handle(name, params as never).pipe(Stream.unwrap, Stream.runCollect),
        ).pipe(Effect.map((results) => results.at(-1)?.result)),
      ),
    close: () => runtime.dispose(),
  };
};
