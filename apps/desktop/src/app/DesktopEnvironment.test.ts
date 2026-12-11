import * as NodePath from "@effect/platform-node/NodePath";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, describe, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as HostProcess from "@t3tools/shared/HostProcess";

import * as DesktopEnvironment from "./DesktopEnvironment.ts";
import * as DesktopConfig from "./DesktopConfig.ts";

const defaultInput = {
  dirname: "/repo/apps/desktop/dist-electron",
  homeDirectory: "/Users/alice",
  platform: "darwin",
  processArch: "arm64",
  appVersion: "0.0.22",
  appPath: "/Applications/T3 Code.app/Contents/Resources/app.asar",
  isPackaged: false,
  resourcesPath: "/Applications/T3 Code.app/Contents/Resources",
  runningUnderArm64Translation: false,
} satisfies DesktopEnvironment.MakeDesktopEnvironmentInput;

const layerEnvironment = (
  overrides: Partial<DesktopEnvironment.MakeDesktopEnvironmentInput> = {},
  env: Record<string, string | undefined> = {},
) =>
  DesktopEnvironment.layer({
    ...defaultInput,
    ...overrides,
  }).pipe(
    Layer.provide(
      Layer.mergeAll(NodeServices.layer, NodePath.layerPosix, DesktopConfig.layerTest(env)),
    ),
  );

const makeEnvironment = (
  overrides: Partial<DesktopEnvironment.MakeDesktopEnvironmentInput> = {},
  env: Record<string, string | undefined> = {},
) => DesktopEnvironment.DesktopEnvironment.pipe(Effect.provide(layerEnvironment(overrides, env)));

describe("DesktopEnvironment", () => {
  it.effect("uses the packaged Windows server sidecar as the backend root", () =>
    Effect.gen(function* () {
      const environment = yield* makeEnvironment({
        platform: "win32",
        isPackaged: true,
        appPath: "/install/resources/app.asar",
        resourcesPath: "/install/resources",
      });

      assert.equal(environment.appRoot, "/install/resources/app.asar");
      assert.equal(environment.serverRoot, "/install/resources/server.asar");
      assert.equal(
        environment.backendEntryPath,
        "/install/resources/server.asar/apps/server/dist/bin.mjs",
      );
      assert.equal(
        environment.clientAssetsDir,
        "/install/resources/server.asar/apps/server/dist/client",
      );
    }),
  );

  it.effect("keeps implicit development state separate from production state", () =>
    Effect.gen(function* () {
      const development = yield* makeEnvironment(
        {},
        { VITE_DEV_SERVER_URL: "http://localhost:5173" },
      );
      const production = yield* makeEnvironment();

      assert.equal(development.stateDir, "/Users/alice/.dynamic/dev");
      assert.equal(production.stateDir, "/Users/alice/.dynamic/userdata");
    }),
  );

  it.effect("starts in Dynamic safe mode from --safe-mode or DYNAMIC_SAFE_MODE", () =>
    Effect.gen(function* () {
      const plain = yield* makeEnvironment();
      const fromEnv = yield* makeEnvironment({}, { DYNAMIC_SAFE_MODE: "1" });
      const fromArgument = yield* makeEnvironment().pipe(
        Effect.provideService(HostProcess.Arguments, ["/Applications/Dynamic.app", "--safe-mode"]),
      );

      assert.isFalse(plain.startInDynamicSafeMode);
      assert.isTrue(fromEnv.startInDynamicSafeMode);
      assert.isTrue(fromArgument.startInDynamicSafeMode);
    }),
  );

  it.effect("prefers DYNAMIC_HOME to an inherited T3CODE_HOME", () =>
    Effect.gen(function* () {
      const environment = yield* makeEnvironment(
        {},
        { DYNAMIC_HOME: "/Users/alice/dynamic-home", T3CODE_HOME: "/Users/alice/.t3" },
      );
      const t3HomeOnly = yield* makeEnvironment({}, { T3CODE_HOME: "/Users/alice/other-home" });

      assert.equal(environment.baseDir, "/Users/alice/dynamic-home");
      assert.equal(t3HomeOnly.baseDir, "/Users/alice/other-home");
    }),
  );
});
