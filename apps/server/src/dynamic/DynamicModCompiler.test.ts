import { assert, describe, it } from "@effect/vitest";
import { canonicalJson } from "@t3tools/shared/dynamic/canonicalJson";
import type { DynamicHostManifest } from "@t3tools/shared/dynamic/hostManifest.generated";
import { walkthroughTodoUnsigned } from "@t3tools/shared/dynamic/walkthroughTodo";
import * as Effect from "effect/Effect";

import {
  type CompileModInput,
  compileMod,
  engineRangeAccepts,
  isStableAnchorSelector,
} from "./DynamicModCompiler.ts";
import { sha256Integrity } from "./support.ts";

const PULSE_TSX = [
  'import { useModState } from "@dynamic/host";',
  'import { Button } from "@dynamic/ui/button";',
  'import { label } from "./lib/label";',
  "",
  "export function Pulse() {",
  '  const [count, setCount] = useModState("count", 0);',
  "  return <Button onClick={() => setCount(count + 1)}>{label(count)}</Button>;",
  "}",
  "",
  "export function boom(): never {",
  '  throw new Error("boom");',
  "}",
].join("\n");

const LABEL_TS = "export const label = (count: number): string => `Pulse ${count}`;\n";

const pulse = (overrides: Partial<CompileModInput> = {}): CompileModInput => ({
  manifest: {
    id: "pulse",
    name: "Pulse",
    css: "mod.css",
    contributes: [{ kind: "slot", slot: "sidebar.footer", export: "Pulse" }],
  },
  files: {
    "mod.tsx": PULSE_TSX,
    "lib/label.ts": LABEL_TS,
    "mod.css": ".pulse-card { color: red; }",
  },
  revision: 1,
  ...overrides,
});

const withManifest = (manifest: Record<string, unknown>, files?: Record<string, string>) =>
  pulse({
    manifest: { id: "pulse", name: "Pulse", ...manifest },
    ...(files === undefined ? {} : { files }),
  });

const HOST: DynamicHostManifest = {
  engineVersion: "1.0.0",
  hash: "test-host",
  modules: {
    "@dynamic/host": ["useModState", "useThreadSummaries", "actions", "motion"],
    "@dynamic/ui/button": ["Button"],
    "@dynamic/ui/badge": ["Badge"],
  },
};

/** Loads one compiled file the way the client does: an ES module whose default is the CJS body. */
async function loadCompiled(code: string, require: (specifier: string) => unknown) {
  const url = `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
  const namespace = (await import(/* @vite-ignore */ url)) as {
    default: (require: (specifier: string) => unknown, exports: object, module: object) => void;
  };
  const exports: Record<string, unknown> = {};
  namespace.default(require, exports, { exports });
  return exports;
}

describe("compileMod", () => {
  it.effect(
    "compiles TSX to line-preserving CJS modules that load and resolve relative files",
    () =>
      Effect.gen(function* () {
        const result = yield* compileMod(pulse({ hostManifest: HOST, revision: 7 }));
        assert.isTrue(result.ok, JSON.stringify(result.diagnostics));
        assert.deepStrictEqual(result.contributions, ["slot:sidebar.footer:Pulse"]);
        assert.deepStrictEqual(result.capabilities, ["storage"]);
        assert.deepStrictEqual(result.bundle?.exports, ["Pulse", "boom"]);
        assert.strictEqual(result.bundle?.css, ".pulse-card { color: red; }");
        assert.deepStrictEqual(Object.keys(result.bundle?.files ?? {}).toSorted(), [
          "lib/label.ts",
          "mod.tsx",
        ]);

        const entry = result.bundle?.files["mod.tsx"] ?? "";
        assert.include(entry, "//# sourceURL=dynamic-mod://pulse/7/mod.tsx");
        // Relative requires are rewritten to the bundle's own file keys.
        assert.include(entry, 'require("./lib/label.ts")');

        const label = yield* Effect.promise(() =>
          loadCompiled(result.bundle?.files["lib/label.ts"] ?? "", () => ({})),
        );
        const host = { useModState: () => [0, () => undefined] };
        const loaded = yield* Effect.promise(() =>
          loadCompiled(entry, (specifier) =>
            specifier === "./lib/label.ts"
              ? label
              : specifier === "react/jsx-runtime"
                ? { jsx: (type: unknown, props: unknown) => ({ type, props }) }
                : host,
          ),
        );
        const boom = loaded["boom"] as () => never;
        const stack = (() => {
          try {
            boom();
          } catch (error) {
            return (error as Error).stack ?? "";
          }
          return "";
        })();
        // The throw is on line 11 of the TSX source. Plain Node names the frame after the
        // sourceURL; the test runner's stack rewriting shows the module URL with the same line.
        assert.match(stack.split("\n")[1] ?? "", /:11:\d+\)$/);
      }),
  );

  it.effect("reports syntax errors with the source position and a code frame", () =>
    Effect.gen(function* () {
      const result = yield* compileMod(
        pulse({
          files: {
            "mod.tsx": "export function Pulse() {\n  return <div>;\n}\n",
            "mod.css": "",
          },
        }),
      );
      assert.isFalse(result.ok);
      const [diagnostic] = result.diagnostics;
      assert.strictEqual(diagnostic?.code, "E_SYNTAX");
      assert.strictEqual(diagnostic?.file, "mod.tsx");
      assert.isAbove(diagnostic?.line ?? 0, 0);
      assert.include(diagnostic?.frame ?? "", "return <div>;");
      assert.include(diagnostic?.frame ?? "", "^");
      assert.isUndefined(result.bundle);
    }),
  );

  it.effect("rejects imports outside the allowlist and names the closest allowed ones", () =>
    Effect.gen(function* () {
      const cases: ReadonlyArray<{
        readonly source: string;
        readonly code: string;
        readonly hint?: string;
        readonly line: number;
      }> = [
        {
          source: 'import { x } from "@dynamic/hots";\nexport function Pulse() { return x; }\n',
          code: "E_IMPORT_UNKNOWN_MODULE",
          hint: '"@dynamic/host"',
          line: 1,
        },
        {
          source: '\nimport fs from "node:fs";\nexport function Pulse() { return fs; }\n',
          code: "E_IMPORT_UNKNOWN_MODULE",
          line: 2,
        },
        {
          source:
            'import { useModStat } from "@dynamic/host";\nexport function Pulse() { return useModStat; }\n',
          code: "E_HOST_EXPORT_MISSING",
          hint: '"useModState"',
          line: 1,
        },
        {
          source:
            'import { Badge } from "@dynamic/ui/bagde";\nexport function Pulse() { return Badge; }\n',
          code: "E_IMPORT_UNKNOWN_MODULE",
          hint: '"@dynamic/ui/badge"',
          line: 1,
        },
        {
          source:
            'import { label } from "./lib/lable";\nexport function Pulse() { return label; }\n',
          code: "E_IMPORT_FILE_MISSING",
          hint: '"lib/label"',
          line: 1,
        },
        {
          source:
            'import { label } from "../outside";\nexport function Pulse() { return label; }\n',
          code: "E_IMPORT_FILE_MISSING",
          line: 1,
        },
      ];
      for (const testCase of cases) {
        const result = yield* compileMod(
          pulse({
            hostManifest: HOST,
            files: { "mod.tsx": testCase.source, "lib/label.ts": LABEL_TS, "mod.css": "" },
          }),
        );
        assert.isFalse(result.ok, testCase.source);
        const diagnostic = result.diagnostics[0];
        assert.strictEqual(diagnostic?.code, testCase.code, testCase.source);
        assert.strictEqual(diagnostic?.line, testCase.line, testCase.source);
        if (testCase.hint !== undefined) assert.include(diagnostic?.hint ?? "", testCase.hint);
      }
    }),
  );

  it.effect("checks contributions against the entry exports and the catalogs", () =>
    Effect.gen(function* () {
      const cases: ReadonlyArray<{
        readonly contribution: Record<string, unknown>;
        readonly code: string;
        readonly hint?: string;
      }> = [
        {
          contribution: { kind: "slot", slot: "sidebar.footer", export: "Pluse" },
          code: "E_EXPORT_MISSING",
          hint: '"Pulse"',
        },
        {
          contribution: { kind: "slot", slot: "sidebar.foter", export: "Pulse" },
          code: "E_UNKNOWN_SLOT",
          hint: '"sidebar.footer"',
        },
        {
          contribution: { kind: "override", target: "chat.headr", mode: "after", export: "Pulse" },
          code: "E_UNKNOWN_TARGET",
          hint: '"chat.header"',
        },
        {
          contribution: {
            kind: "override",
            target: "chat.composer",
            mode: "replace",
            export: "Pulse",
          },
          code: "E_MODE_NOT_ALLOWED",
        },
      ];
      for (const testCase of cases) {
        const result = yield* compileMod(
          withManifest({ css: "mod.css", contributes: [testCase.contribution] }, pulse().files),
        );
        assert.isFalse(result.ok);
        assert.strictEqual(result.diagnostics[0]?.code, testCase.code);
        if (testCase.hint !== undefined) {
          assert.include(result.diagnostics[0]?.hint ?? "", testCase.hint);
        }
      }

      const anchored = yield* compileMod(
        withManifest(
          {
            css: "mod.css",
            contributes: [
              {
                kind: "anchor",
                selector: "[data-chat-header]",
                placement: "append",
                export: "Pulse",
              },
              { kind: "anchor", selector: "div.flex > .px-2", placement: "after", export: "Pulse" },
            ],
          },
          pulse().files,
        ),
      );
      assert.isTrue(anchored.ok);
      assert.deepStrictEqual(
        anchored.warnings.map((warning) => warning.code),
        ["W_UNSTABLE_SELECTOR"],
      );
      assert.include(anchored.warnings[0]?.message ?? "", "div.flex > .px-2");
    }),
  );

  it.effect("derives capabilities and warnings from imports, host names and scans", () =>
    Effect.gen(function* () {
      const result = yield* compileMod(
        withManifest(
          {
            css: "mod.css",
            contributes: [{ kind: "effect", export: "setup" }],
          },
          {
            "mod.tsx": [
              'import { localEnvironmentIdAtom } from "@dynamic/app/state/primaryEnvironment";',
              "export function setup(host: any) {",
              '  host.on("thread.status", () => undefined);',
              '  void fetch("https://example.com");',
              '  void host.actions.sendMessage(null, "hi");',
              "  return () => localEnvironmentIdAtom;",
              "}",
            ].join("\n"),
            "mod.css":
              ".a { background: url(https://example.com/x.png); animation: spin 1s infinite; }",
          },
        ),
      );
      assert.isTrue(result.ok, JSON.stringify(result.diagnostics));
      assert.deepStrictEqual(result.capabilities, [
        "threads.read",
        "thread.send",
        "network",
        "internal",
      ]);
      assert.deepStrictEqual(
        result.warnings.map((warning) => `${warning.code}@${warning.file}:${warning.line}`),
        ["W_NETWORK@mod.tsx:4", "W_NETWORK@mod.css:0", "W_LOOPING_ANIMATION@mod.css:1"],
      );
    }),
  );

  it.effect("enforces manifest rules and size caps", () =>
    Effect.gen(function* () {
      const manyFiles = Object.fromEntries(
        Array.from({ length: 13 }, (_, index) => [`f${index}.ts`, "export {};\n"]),
      );
      const cases: ReadonlyArray<{ readonly input: CompileModInput; readonly code: string }> = [
        { input: withManifest({ id: "Bad Id", contributes: [] }), code: "E_MANIFEST" },
        { input: withManifest({ contributes: [] }), code: "E_MANIFEST" },
        {
          input: withManifest({ css: "mod.css", contributes: [], engine: "^2.0.0" }),
          code: "E_ENGINE_RANGE",
        },
        {
          input: withManifest({ css: "missing.css", contributes: [] }, pulse().files),
          code: "E_MANIFEST",
        },
        {
          input: withManifest(
            { css: "mod.css", contributes: [] },
            { ...manyFiles, "mod.tsx": "", "mod.css": "" },
          ),
          code: "E_LIMIT",
        },
        {
          input: withManifest(
            { css: "mod.css", contributes: [] },
            { "mod.tsx": "", "mod.css": `.a{}${" ".repeat(128 * 1024)}` },
          ),
          code: "E_LIMIT",
        },
      ];
      for (const testCase of cases) {
        const result = yield* compileMod(testCase.input);
        assert.isFalse(result.ok);
        assert.strictEqual(result.diagnostics[0]?.code, testCase.code);
      }
    }),
  );

  it.effect("hashes sources stably so an identical apply is unchanged", () =>
    Effect.gen(function* () {
      const first = yield* compileMod(pulse({ hostManifest: HOST }));
      const reordered = yield* compileMod(
        pulse({
          hostManifest: HOST,
          files: {
            "mod.css": ".pulse-card { color: red; }",
            "lib/label.ts": LABEL_TS,
            "mod.tsx": PULSE_TSX,
          },
          revision: 2,
          headSourceHash: first.sourceHash ?? undefined,
        }),
      );
      assert.strictEqual(reordered.sourceHash, first.sourceHash);
      assert.isTrue(reordered.unchanged);
      // The revision is in every sourceURL, so its bundle is a different one.
      assert.notStrictEqual(reordered.bundle?.hash, first.bundle?.hash);

      const edited = yield* compileMod(
        pulse({ hostManifest: HOST, files: { ...pulse().files, "mod.css": ".pulse-card {}" } }),
      );
      assert.notStrictEqual(edited.sourceHash, first.sourceHash);
      const otherHost = yield* compileMod(pulse({ hostManifest: { ...HOST, hash: "next-host" } }));
      assert.notStrictEqual(otherHost.sourceHash, first.sourceHash);
    }),
  );

  it.effect("compiles the walkthrough to-do list and matches its package integrity", () =>
    Effect.gen(function* () {
      const unsigned = walkthroughTodoUnsigned();
      const result = yield* compileMod({
        manifest: unsigned.manifest,
        files: { ...unsigned.files },
        revision: 1,
        hostManifest: HOST,
      });
      assert.isTrue(result.ok);
      assert.deepStrictEqual(result.manifest?.capabilities, ["storage"]);
      const integrity = sha256Integrity(canonicalJson(unsigned));
      const digest = yield* Effect.promise(() =>
        crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonicalJson(unsigned))),
      );
      assert.strictEqual(integrity, `sha256-${Buffer.from(digest).toString("base64")}`);
      assert.match(integrity, /^sha256-[A-Za-z0-9+/]{43}=$/);
    }),
  );
});

describe("engineRangeAccepts", () => {
  it("matches the host API ranges authors write", () => {
    for (const [range, accepted] of [
      ["^1.0.0", true],
      ["~1.0.0", true],
      ["1.x", true],
      [">=0.9.0", true],
      ["*", true],
      ["^0.9.0", false],
      ["^2.0.0", false],
      ["1.1.0", false],
      ["^1.0.0 || ^2.0.0", true],
      ["not a range", false],
    ] as const) {
      assert.strictEqual(engineRangeAccepts(range, "1.0.0"), accepted, range);
    }
  });
});

describe("isStableAnchorSelector", () => {
  it("accepts documented hooks and rejects utility classes", () => {
    for (const [selector, stable] of [
      ["[data-chat-header]", true],
      ['[data-sidebar="footer"]', true],
      ["[data-slot='sidebar'] [data-thread-item]", true],
      ["div[data-chat-composer-stack]", true],
      [".px-2", false],
      ["[data-random-thing]", false],
      ["[data-thread-item].active", false],
    ] as const) {
      assert.strictEqual(isStableAnchorSelector(selector), stable, selector);
    }
  });
});
