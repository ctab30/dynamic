import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, describe, it } from "@effect/vitest";
import {
  type DynamicActor,
  type DynamicModPackage,
  type DynamicUiIndex,
  type DynamicUiStreamEvent,
  type DynamicViewPackage,
  ThreadId,
} from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as Queue from "effect/Queue";
import type * as Scope from "effect/Scope";
import * as Stream from "effect/Stream";
import { TestClock } from "effect/testing";

import * as ServerConfig from "../config.ts";
import * as EnvironmentTheme from "../environmentTheme.ts";
import * as ServerSettings from "../serverSettings.ts";
import * as DynamicUi from "./DynamicUi.ts";
import { viewPackageIntegrity } from "./packages.ts";

const AGENT: DynamicActor = { kind: "agent", threadId: ThreadId.make("thread-agent") };
const USER: DynamicActor = { kind: "user" };

const cardFiles = (text: string) => ({
  "mod.tsx": `export function Card() {\n  return <div className="card">${text}</div>;\n}\n`,
});

type Env =
  | DynamicUi.DynamicUi
  | EnvironmentTheme.EnvironmentThemeService
  | ServerConfig.ServerConfig
  | FileSystem.FileSystem
  | Path.Path
  | Scope.Scope;

const layerFor = (baseDir: string) =>
  DynamicUi.layer.pipe(
    Layer.provideMerge(EnvironmentTheme.layer),
    Layer.provideMerge(ServerSettings.layerTest()),
    Layer.provideMerge(ServerConfig.layerTest(process.cwd(), baseDir)),
  );

/** Runs `body` against a service on `baseDir`; a second call on the same dir is a restart. */
const onService = <A, E>(baseDir: string, body: Effect.Effect<A, E, Env>) =>
  body.pipe(Effect.provide(layerFor(baseDir)));

const withTempDir = <A, E>(
  body: (baseDir: string) => Effect.Effect<A, E, FileSystem.FileSystem | Path.Path | Scope.Scope>,
) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    return yield* body(yield* fs.makeTempDirectoryScoped({ prefix: "t3code-dynamic-ui-" }));
  }).pipe(Effect.provide(NodeServices.layer));

const withDynamicUi = <A, E>(
  body: (ui: DynamicUi.DynamicUi["Service"]) => Effect.Effect<A, E, Env>,
) =>
  withTempDir((baseDir) =>
    onService(
      baseDir,
      Effect.gen(function* () {
        return yield* body(yield* DynamicUi.DynamicUi);
      }),
    ),
  );

const applyCard = (
  ui: DynamicUi.DynamicUi["Service"],
  id: string,
  text: string,
  extra: Partial<DynamicUi.DynamicApplyModInput> = {},
) =>
  ui.applyMod({
    id,
    name: `Card ${id}`,
    contributes: [{ kind: "slot", slot: "sidebar.footer", export: "Card" }],
    files: cardFiles(text),
    wait: false,
    actor: AGENT,
    ...extra,
  });

const liveOf = (index: DynamicUiIndex) =>
  index.live.map((mod) => `${mod.id}@${mod.revision}:${mod.state}`);
const draftOf = (index: DynamicUiIndex) =>
  index.draft.map(
    (op) => `${op.op}:${op.modId}${op.revision === undefined ? "" : `@${op.revision}`}`,
  );

/** Subscribes like a client; resolves once the first index arrived, so the client is registered. */
const connect = (ui: DynamicUi.DynamicUi["Service"], clientId: string, canWrite: boolean) =>
  Effect.gen(function* () {
    const events = yield* Queue.unbounded<DynamicUiStreamEvent>();
    yield* ui.streamIndex({ clientId, surface: "web", visible: true, canWrite }).pipe(
      Stream.runForEach((event) => Queue.offer(events, event)),
      Effect.forkScoped,
    );
    const first = yield* Queue.take(events);
    assert.strictEqual(first.type, "index");
    return events;
  });

const takeOfType = <T extends DynamicUiStreamEvent["type"]>(
  events: Queue.Queue<DynamicUiStreamEvent>,
  type: T,
) =>
  Effect.gen(function* () {
    for (;;) {
      const event = yield* Queue.take(events);
      if (event.type === type) return event as Extract<DynamicUiStreamEvent, { type: T }>;
    }
  });

const errorCode = <A, R>(effect: Effect.Effect<A, { readonly code: string }, R>) =>
  effect.pipe(Effect.match({ onFailure: (error) => error.code, onSuccess: () => "succeeded" }));

describe("DynamicUi state machine", () => {
  it.effect("moves a mod through pending, kept, update, remove and discard", () =>
    withDynamicUi((ui) =>
      Effect.gen(function* () {
        const added = yield* applyCard(ui, "card", "one");
        assert.isTrue(added.ok);
        assert.strictEqual(added.ok && added.state, "pending-add");
        let index = yield* ui.index;
        assert.deepStrictEqual(liveOf(index), ["card@1:pending-add"]);
        assert.deepStrictEqual(draftOf(index), ["add:card@1"]);
        assert.strictEqual(index.activeViewId, "original");

        // ★ on Original creates "View 1" and activates it.
        const kept = yield* ui.keep("card", USER);
        assert.strictEqual(kept.viewId, "view-1");
        index = yield* ui.index;
        assert.strictEqual(index.activeViewId, "view-1");
        assert.deepStrictEqual(liveOf(index), ["card@1:kept"]);
        assert.deepStrictEqual(draftOf(index), []);
        assert.deepStrictEqual(
          index.views.map((view) => `${view.id}:${view.modCount}`),
          ["original:0", "view-1:1"],
        );

        // An agent update of a kept mod is a pending update; ✕ reverts it to the kept revision.
        yield* applyCard(ui, "card", "two");
        assert.deepStrictEqual(liveOf(yield* ui.index), ["card@2:pending-update"]);
        yield* ui.removeMod("card", USER);
        assert.deepStrictEqual(liveOf(yield* ui.index), ["card@1:kept"]);

        // ✕ on a kept mod is an unsaved removal that Discard brings back.
        yield* ui.removeMod("card", USER);
        index = yield* ui.index;
        assert.deepStrictEqual(liveOf(index), []);
        assert.deepStrictEqual(draftOf(index), ["remove:card"]);
        yield* ui.discardDraft(USER);
        assert.deepStrictEqual(liveOf(yield* ui.index), ["card@1:kept"]);

        // Un-keep turns it back into a visible unsaved addition.
        yield* ui.unkeep("card", USER);
        index = yield* ui.index;
        assert.deepStrictEqual(liveOf(index), ["card@1:pending-add"]);
        assert.strictEqual(index.views.find((view) => view.id === "view-1")?.modCount, 0);
        const keptAgain = yield* ui.keep("card", USER);
        assert.isUndefined(keptAgain.viewId);
        assert.strictEqual(yield* errorCode(ui.unkeep("missing", USER)), "E_INVALID");
        assert.strictEqual(yield* errorCode(ui.removeMod("missing", USER)), "E_NOT_FOUND");
      }),
    ),
  );

  it.effect("saves, switches and deletes views around the draft", () =>
    withDynamicUi((ui) =>
      Effect.gen(function* () {
        yield* applyCard(ui, "card", "one");
        yield* applyCard(ui, "other", "one");
        const saved = yield* ui.saveView("Focus", USER);
        assert.strictEqual(saved.viewId, "focus");
        let index = yield* ui.index;
        assert.strictEqual(index.activeViewId, "focus");
        assert.deepStrictEqual(liveOf(index), ["card@1:kept", "other@1:kept"]);

        yield* ui.switchView("original", undefined, USER);
        assert.deepStrictEqual(liveOf(yield* ui.index), []);

        // A draft blocks switching until the caller says what to do with it.
        yield* applyCard(ui, "other", "two");
        assert.deepStrictEqual(liveOf(yield* ui.index), ["other@2:pending-add"]);
        assert.strictEqual(
          yield* errorCode(ui.switchView("focus", undefined, USER)),
          "E_DRAFT_NOT_EMPTY",
        );
        yield* ui.switchView("focus", "discard", USER);
        index = yield* ui.index;
        assert.deepStrictEqual(liveOf(index), ["card@1:kept", "other@1:kept"]);
        assert.deepStrictEqual(draftOf(index), []);

        // Saving into the active view folds the draft into its pins.
        yield* applyCard(ui, "other", "three");
        yield* ui.saveView(undefined, USER);
        assert.deepStrictEqual(liveOf(yield* ui.index), ["card@1:kept", "other@3:kept"]);

        assert.strictEqual(
          yield* errorCode(ui.renameView("original", "Mine", USER)),
          "E_BUILT_IN_VIEW",
        );
        assert.strictEqual(yield* errorCode(ui.deleteView("original", USER)), "E_BUILT_IN_VIEW");
        const copy = yield* ui.duplicateView("focus", undefined, USER);
        assert.strictEqual(copy.viewId, "focus-copy");
        yield* ui.renameView("focus-copy", "Calm", USER);

        // Deleting the active view falls back to Original and keeps the draft on top of it.
        yield* applyCard(ui, "card", "two");
        yield* ui.deleteView("focus", USER);
        index = yield* ui.index;
        assert.strictEqual(index.activeViewId, "original");
        assert.deepStrictEqual(liveOf(index), ["card@2:pending-add"]);
        assert.deepStrictEqual(
          index.views.map((view) => view.name),
          ["Original", "Calm"],
        );
      }),
    ),
  );

  it.effect("undoes and redoes changes, including a delete, and new changes clear redo", () =>
    withDynamicUi((ui) =>
      Effect.gen(function* () {
        yield* applyCard(ui, "card", "one");
        yield* ui.keep("card", USER);
        yield* ui.deleteMod("card", USER);
        let index = yield* ui.index;
        assert.deepStrictEqual(index.library, []);
        assert.deepStrictEqual(liveOf(index), []);

        yield* ui.undo(1, USER);
        index = yield* ui.index;
        assert.deepStrictEqual(
          index.library.map((mod) => mod.id),
          ["card"],
        );
        assert.deepStrictEqual(liveOf(index), ["card@1:kept"]);

        yield* ui.undo(2, USER);
        index = yield* ui.index;
        assert.deepStrictEqual(liveOf(index), []);
        assert.deepStrictEqual(
          index.views.map((view) => view.id),
          ["original"],
        );

        yield* ui.redo(3, USER);
        index = yield* ui.index;
        assert.deepStrictEqual(index.library, []);
        assert.deepStrictEqual(
          index.views.map((view) => view.id),
          ["original", "view-1"],
        );

        yield* ui.undo(1, USER);
        yield* applyCard(ui, "fresh", "one");
        assert.strictEqual(yield* errorCode(ui.redo(1, USER)), "E_INVALID");
        const history = yield* ui.history(3);
        assert.deepStrictEqual(
          history.entries.map((entry) => entry.label),
          ["Added Card fresh", "Undo: Deleted Card card", "Redo: Deleted Card card"],
        );
        assert.strictEqual(history.undo, "Added Card fresh");
        assert.isNull(history.redo);
      }),
    ),
  );

  it.effect("restores an earlier revision as an unsaved update", () =>
    withDynamicUi((ui) =>
      Effect.gen(function* () {
        yield* applyCard(ui, "card", "one");
        yield* ui.keep("card", USER);
        yield* applyCard(ui, "card", "two");
        yield* ui.keep("card", USER);
        yield* ui.restoreRevision("card", 1, USER);
        assert.deepStrictEqual(liveOf(yield* ui.index), ["card@1:pending-update"]);
        assert.strictEqual(yield* errorCode(ui.restoreRevision("card", 9, USER)), "E_NOT_FOUND");
      }),
    ),
  );
});

describe("DynamicUi apply", () => {
  it.effect("checks the base revision, applies edits and skips unchanged sources", () =>
    withDynamicUi((ui) =>
      Effect.gen(function* () {
        yield* applyCard(ui, "card", "one");
        const conflict = yield* ui
          .applyMod({
            id: "card",
            files: cardFiles("two"),
            baseRevision: 0,
            wait: false,
            actor: AGENT,
          })
          .pipe(Effect.flip);
        assert.strictEqual(conflict.code, "E_CONFLICT");
        assert.strictEqual(conflict.headRevision, 1);

        const missedEdit = yield* ui.applyMod({
          id: "card",
          edits: [{ file: "mod.tsx", find: 'className="crad"', replace: "" }],
          wait: false,
          actor: AGENT,
        });
        assert.isFalse(missedEdit.ok);
        assert.strictEqual(missedEdit.revision, 1);
        assert.strictEqual(missedEdit.compile.diagnostics[0]?.code, "E_EDIT_NOT_FOUND");
        assert.include(
          missedEdit.compile.diagnostics[0]?.hint ?? "",
          '2 | return <div className="card">one</div>;',
        );

        const edited = yield* ui.applyMod({
          id: "card",
          edits: [{ file: "mod.tsx", find: ">one<", replace: ">edited<" }],
          baseRevision: 1,
          wait: false,
          actor: AGENT,
        });
        assert.isTrue(edited.ok);
        assert.strictEqual(edited.revision, 2);
        const source = yield* ui.getSource("card", 2);
        assert.include(source.files["mod.tsx"] ?? "", ">edited<");
        assert.strictEqual(source.manifest.name, "Card card");

        const again = yield* ui.applyMod({
          id: "card",
          files: source.files,
          wait: false,
          actor: AGENT,
        });
        assert.isTrue(again.ok && again.unchanged);
        assert.strictEqual(again.revision, 2);

        const seq = (yield* ui.index).seq;
        const broken = yield* ui.applyMod({
          id: "card",
          files: { "mod.tsx": "export function Card( {" },
          wait: false,
          actor: AGENT,
        });
        assert.isFalse(broken.ok);
        assert.strictEqual(broken.revision, 2);
        assert.strictEqual((yield* ui.index).seq, seq);

        assert.strictEqual(
          yield* errorCode(ui.applyMod({ id: "nameless", files: cardFiles("x"), actor: AGENT })),
          "E_INVALID",
        );
      }),
    ),
  );

  it.effect("honors the agent switch and the mods kill switch", () =>
    withDynamicUi((ui) =>
      Effect.gen(function* () {
        yield* ui.setAgentsMayChangeUi(false, USER);
        assert.strictEqual(yield* errorCode(applyCard(ui, "card", "one")), "E_AGENTS_DISABLED");
        assert.strictEqual(
          yield* errorCode(ui.setAgentsMayChangeUi(true, AGENT)),
          "E_AGENTS_DISABLED",
        );
        assert.isTrue((yield* applyCard(ui, "card", "one", { actor: USER })).ok);
        assert.strictEqual((yield* ui.index).library[0]?.origin.kind, "user");

        yield* ui.setModsEnabled(false, USER);
        const index = yield* ui.index;
        assert.deepStrictEqual(liveOf(index), []);
        assert.deepStrictEqual(draftOf(index), ["add:card@1"]);
        yield* ui.setModsEnabled(true, USER);
        assert.deepStrictEqual(liveOf(yield* ui.index), ["card@1:pending-add"]);

        yield* ui.setPolicy({ capability: "network", decision: "block", modId: "card" }, USER);
        yield* ui.setPolicy({ capability: "thread.send", decision: "allow" }, USER);
        assert.deepStrictEqual((yield* ui.index).policies, {
          capabilities: { "thread.send": "allow" },
          mods: { card: { network: "block" } },
        });
        yield* ui.setPolicy({ capability: "network", decision: null, modId: "card" }, USER);
        assert.deepStrictEqual((yield* ui.index).policies.mods, {});
      }),
    ),
  );
});

describe("DynamicUi clients", () => {
  it.effect("quarantines a revision after repeated errors from a writer session", () =>
    withDynamicUi((ui) =>
      Effect.gen(function* () {
        const writer = yield* connect(ui, "client-writer", true);
        yield* connect(ui, "client-reader", false);
        yield* applyCard(ui, "card", "one");
        yield* takeOfType(writer, "index");
        const error = {
          phase: "render" as const,
          message: "boom",
          file: "mod.tsx",
          line: 2,
          count: 1,
        };

        // Readers mark the mod errored but cannot take it out of the live set.
        for (let attempt = 0; attempt < 3; attempt += 1) {
          yield* ui.recordReport({
            clientId: "client-reader",
            report: { _tag: "Errors", modId: "card", revision: 1, errors: [error] },
            canWrite: false,
          });
        }
        let index = yield* ui.index;
        assert.deepStrictEqual(
          index.live.map((mod) => mod.status),
          ["errored"],
        );

        yield* ui.recordReport({
          clientId: "client-writer",
          report: { _tag: "Errors", modId: "card", revision: 1, errors: [{ ...error, count: 3 }] },
          canWrite: true,
        });
        index = yield* ui.index;
        assert.deepStrictEqual(liveOf(index), []);
        assert.strictEqual(index.library[0]?.status, "quarantined");
        const status = yield* ui.status({ id: "card" });
        assert.include(status.mods[0]?.quarantine?.reason ?? "", "boom");
        assert.strictEqual(status.mods[0]?.errors[0]?.count, 6);

        yield* ui.unquarantine("card", USER);
        index = yield* ui.index;
        assert.deepStrictEqual(
          index.live.map((mod) => `${mod.id}:${mod.status}`),
          ["card:ok"],
        );
      }),
    ),
  );

  it.effect("waits for the focused client's mount report", () =>
    withDynamicUi((ui) =>
      Effect.gen(function* () {
        const nobody = yield* ui.awaitMount("card", 1);
        assert.strictEqual(nobody.status, "no_client");

        yield* connect(ui, "client-back", true);
        yield* connect(ui, "client-front", true);
        yield* ui.recordReport({
          clientId: "client-front",
          report: {
            _tag: "Presence",
            visible: true,
            focusedAt: "2026-12-11T10:00:00.000Z",
            route: "/settings/general",
          },
          canWrite: true,
        });

        const waiting = yield* ui.awaitMount("card", 1).pipe(Effect.forkChild);
        yield* ui.recordReport({
          clientId: "client-front",
          report: {
            _tag: "Mounted",
            modId: "card",
            revision: 1,
            contributions: [
              { key: "slot:chat.banner:Card", mounted: false, reason: "not-on-screen" },
            ],
            css: null,
            unstyledClasses: [],
          },
          canWrite: true,
        });
        yield* TestClock.adjust("750 millis");
        const report = yield* Fiber.join(waiting);
        assert.strictEqual(report.status, "partial");
        assert.strictEqual(report.client?.clientId, "client-front");
        assert.strictEqual(
          DynamicUi.nextStepFor(report, [{ kind: "slot", slot: "chat.banner", export: "Card" }]),
          "chat.banner only renders on a thread page; the user is on /settings/general.",
        );

        const silent = yield* ui.awaitMount("card", 2).pipe(Effect.forkChild);
        yield* TestClock.adjust("4 seconds");
        assert.strictEqual((yield* Fiber.join(silent)).status, "timeout");
      }),
    ),
  );

  it.effect("returns layout collisions on the mount report and on status", () =>
    withDynamicUi((ui) =>
      Effect.gen(function* () {
        const added = yield* applyCard(ui, "card", "one");
        assert.isTrue(added.ok);
        const revision = added.ok ? added.revision : 0;
        yield* connect(ui, "client-front", true);
        const collision = {
          kind: "overlap" as const,
          modId: "card" as const,
          target: "sidebar",
          overlap: { area: 1200, rect: { x: 0, y: 0, width: 40, height: 30 } },
          suggestion: "Put a widget that stays in sidebar.footer.",
        };
        const waiting = yield* ui.awaitMount("card", revision).pipe(Effect.forkChild);
        yield* ui.recordReport({
          clientId: "client-front",
          report: {
            _tag: "Mounted",
            modId: "card",
            revision,
            contributions: [{ key: "slot:app.overlay:Card", mounted: true }],
            css: null,
            unstyledClasses: [],
            layoutWarnings: [collision],
            collisions: [collision],
          },
          canWrite: true,
        });
        yield* TestClock.adjust("750 millis");
        const report = yield* Fiber.join(waiting);
        assert.strictEqual(report.status, "mounted");
        assert.strictEqual(report.collisions?.[0]?.target, "sidebar");
        assert.include(DynamicUi.nextStepFor(report, []), "overlaps sidebar");
        const status = yield* ui.status({ id: "card" });
        assert.strictEqual(status.mods[0]?.mounts[0]?.collisions?.[0]?.target, "sidebar");
        assert.strictEqual(status.mods[0]?.mounts[0]?.layoutWarnings?.[0]?.kind, "overlap");
      }),
    ),
  );

  it.effect("sends a probe to one client and returns its reply", () =>
    withDynamicUi((ui) =>
      Effect.gen(function* () {
        assert.strictEqual(yield* errorCode(ui.probe({})), "E_UNAVAILABLE");
        const events = yield* connect(ui, "client-probe", true);
        const pending = yield* ui
          .probe({ selector: "[data-chat-header]", maxNodes: 999 })
          .pipe(Effect.forkChild);
        const { probe } = yield* takeOfType(events, "probe");
        assert.strictEqual(probe.maxNodes, 200);
        const result = {
          kind: "inspect" as const,
          route: "/",
          appearance: "dark" as const,
          viewport: { width: 800, height: 600, devicePixelRatio: 2 },
          nodes: [],
          problems: [],
          truncated: false,
        };
        // A reply from another client is ignored.
        yield* ui.recordReport({
          clientId: "client-other",
          report: {
            _tag: "ProbeReply",
            probeId: probe.probeId,
            result: { kind: "error", message: "x" },
          },
          canWrite: true,
        });
        yield* ui.recordReport({
          clientId: "client-probe",
          report: { _tag: "ProbeReply", probeId: probe.probeId, result },
          canWrite: true,
        });
        assert.deepStrictEqual(yield* Fiber.join(pending), result);

        const unanswered = yield* ui.probe({}).pipe(Effect.flip, Effect.forkChild);
        yield* TestClock.adjust("4 seconds");
        assert.strictEqual((yield* Fiber.join(unanswered)).code, "E_UNAVAILABLE");
      }),
    ),
  );

  it.effect("stores mod state per mod, caps it, and pushes writes to clients", () =>
    withDynamicUi((ui) =>
      Effect.gen(function* () {
        assert.strictEqual(yield* errorCode(ui.storageGet("card")), "E_NOT_FOUND");
        yield* applyCard(ui, "card", "one");
        const events = yield* connect(ui, "client-storage", true);
        yield* ui.storageSet({ modId: "card", key: "count", value: 3 });
        yield* ui.storageSet({ modId: "card", key: "items", value: ["a"] });
        assert.deepStrictEqual(yield* takeOfType(events, "storage"), {
          type: "storage",
          modId: "card",
          key: "count",
          value: 3,
        });
        yield* ui.storageSet({ modId: "card", key: "items", value: null });
        assert.deepStrictEqual((yield* ui.storageGet("card")).values, { count: 3 });
        assert.strictEqual(
          yield* errorCode(ui.storageSet({ modId: "card", key: "big", value: "x".repeat(70_000) })),
          "E_LIMIT",
        );
      }),
    ),
  );
});

describe("DynamicUi persistence and packages", () => {
  it.effect("survives a restart with views, draft, history, bundles and storage", () =>
    withTempDir((baseDir) =>
      Effect.gen(function* () {
        const before = yield* onService(
          baseDir,
          Effect.gen(function* () {
            const ui = yield* DynamicUi.DynamicUi;
            yield* applyCard(ui, "card", "one");
            yield* ui.keep("card", USER);
            yield* applyCard(ui, "other", "one");
            yield* ui.storageSet({ modId: "card", key: "count", value: 1 });
            return yield* ui.index;
          }),
        );
        yield* onService(
          baseDir,
          Effect.gen(function* () {
            const ui = yield* DynamicUi.DynamicUi;
            const after = yield* ui.index;
            assert.deepStrictEqual(liveOf(after), ["card@1:kept", "other@1:pending-add"]);
            assert.deepStrictEqual(after.views, before.views);
            assert.strictEqual(after.seq, before.seq);
            const bundle = yield* ui.getBundle(after.live[0]?.bundleHash ?? "");
            assert.strictEqual(bundle.entry, "mod.tsx");
            assert.include(
              bundle.files["mod.tsx"] ?? "",
              "//# sourceURL=dynamic-mod://card/1/mod.tsx",
            );
            assert.deepStrictEqual((yield* ui.storageGet("card")).values, { count: 1 });
            yield* ui.undo(1, USER);
            assert.deepStrictEqual(liveOf(yield* ui.index), ["card@1:kept"]);
          }),
        );
      }),
    ),
  );

  it.effect("moves an unreadable state file aside and purges deleted mods past history", () =>
    withTempDir((baseDir) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const dir = yield* onService(
          baseDir,
          Effect.gen(function* () {
            const ui = yield* DynamicUi.DynamicUi;
            yield* applyCard(ui, "card", "one");
            yield* ui.deleteMod("card", USER);
            const { stateDir } = yield* ServerConfig.ServerConfig;
            return path.join(stateDir, "dynamic");
          }),
        );
        // While history can undo the delete, the mod stays on disk.
        assert.isTrue(yield* fs.exists(path.join(dir, "mods", "card", "rev-1", "compiled.json")));
        yield* onService(baseDir, Effect.void);
        assert.isTrue(yield* fs.exists(path.join(dir, "mods", "card")));

        yield* fs.writeFileString(path.join(dir, "history.jsonl"), "");
        yield* onService(baseDir, Effect.void);
        assert.isFalse(yield* fs.exists(path.join(dir, "mods", "card")));

        yield* fs.writeFileString(path.join(dir, "state.json"), "{ not json");
        const index = yield* onService(
          baseDir,
          Effect.gen(function* () {
            return yield* (yield* DynamicUi.DynamicUi).index;
          }),
        );
        assert.strictEqual(index.activeViewId, "original");
        const names = yield* fs.readDirectory(dir);
        assert.isTrue(names.some((name) => name.startsWith("state.json.corrupt-")));
      }),
    ),
  );

  it.effect("exports and imports mod and view packages with integrity checks", () =>
    withTempDir((baseDir) =>
      Effect.gen(function* () {
        const exported = yield* onService(
          baseDir,
          Effect.gen(function* () {
            const ui = yield* DynamicUi.DynamicUi;
            yield* applyCard(ui, "card", "one");
            yield* applyCard(ui, "other", "one");
            yield* ui.saveView("Focus", USER);
            const mod = yield* ui.exportPackage({ kind: "mod", modId: "card" });
            const view = yield* ui.exportPackage({ kind: "view", viewId: "focus" });
            return { mod: mod as DynamicModPackage, view: view as DynamicViewPackage };
          }),
        );
        assert.strictEqual(exported.mod.format, "dynamic.mod/1");
        assert.strictEqual(exported.view.mods.length, 2);

        const fs = yield* FileSystem.FileSystem;
        const otherDir = yield* fs.makeTempDirectoryScoped({ prefix: "t3code-dynamic-ui-import-" });
        yield* onService(
          otherDir,
          Effect.gen(function* () {
            const ui = yield* DynamicUi.DynamicUi;
            const tampered = { ...exported.mod, files: { "mod.tsx": "export function Card() {}" } };
            assert.strictEqual(yield* errorCode(ui.importPackage(tampered, USER)), "E_INTEGRITY");

            const imported = yield* ui.importPackage(exported.mod, USER);
            assert.deepStrictEqual(imported.importedModIds, ["card"]);
            let index = yield* ui.index;
            assert.deepStrictEqual(liveOf(index), ["card@1:pending-add"]);
            assert.strictEqual(index.library[0]?.origin.kind, "import");

            // A view package arrives as a view, with its theme, and leaves the draft alone.
            const theme = {
              name: "Dusk",
              appearance: "dark" as const,
              canvas: "#101014",
              accent: "#7aa2f7",
            };
            const unsigned = { ...exported.view, theme };
            const withTheme = { ...unsigned, integrity: viewPackageIntegrity(unsigned) };
            const view = yield* ui.importPackage(withTheme, USER);
            assert.strictEqual(view.viewId, "focus");
            index = yield* ui.index;
            assert.deepStrictEqual(draftOf(index), ["add:card@1"]);
            assert.strictEqual(
              index.views.find((candidate) => candidate.id === "focus")?.modCount,
              2,
            );

            yield* ui.switchView("focus", "discard", USER);
            assert.deepStrictEqual(liveOf(yield* ui.index), ["card@1:kept", "other@1:kept"]);
            const themes = yield* (yield* EnvironmentTheme.EnvironmentThemeService).read();
            assert.strictEqual(themes.current, "view-focus");
            assert.strictEqual(
              themes.themes.find((entry) => entry.id === "view-focus")?.name,
              "Dusk",
            );
          }),
        );
      }),
    ),
  );
});
