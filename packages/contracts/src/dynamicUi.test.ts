import * as Schema from "effect/Schema";
import { describe, expect, it } from "vite-plus/test";

import {
  DYNAMIC_EMPTY_POLICIES,
  DynamicModFilePath,
  DynamicModManifest,
  DynamicModPackage,
  DynamicUiCommand,
  DynamicUiReportInput,
  DynamicUiStreamEvent,
  resolveDynamicCapabilityDecision,
} from "./dynamicUi.ts";

const decodeManifest = Schema.decodeUnknownSync(DynamicModManifest);
const isPackage = Schema.is(DynamicModPackage);
const integrity = `sha256-${"A".repeat(43)}=`;

const roundTrip = <S extends Schema.Codec<unknown, unknown>>(schema: S, value: S["Type"]) => {
  const codec = Schema.toCodecJson(schema);
  const wire = JSON.parse(JSON.stringify(Schema.encodeSync(codec)(value)));
  return Schema.decodeUnknownSync(codec)(wire);
};

describe("DynamicModFilePath", () => {
  it("keeps mod files inside the mod's own directory", () => {
    const isPath = Schema.is(DynamicModFilePath);
    for (const path of ["mod.tsx", "lib/util.ts", "styles/mod.css", "preview.png"]) {
      expect(isPath(path)).toBe(true);
    }
    for (const path of [
      "../escape.tsx",
      "lib/../../escape.ts",
      "/etc/passwd.ts",
      ".hidden/mod.tsx",
      "lib/./mod.ts",
      "mod.js",
      "lib\\mod.ts",
    ]) {
      expect(isPath(path)).toBe(false);
    }
  });
});

describe("DynamicModManifest", () => {
  it("fills defaults and requires a unique contribution or a css file", () => {
    expect(
      decodeManifest({
        id: "pulse",
        name: "Pulse",
        contributes: [{ kind: "slot", slot: "sidebar.footer", export: "Pulse" }],
      }),
    ).toMatchObject({ version: "0.1.0", engine: "^1.0.0", entry: "mod.tsx", capabilities: [] });
    expect(decodeManifest({ id: "tint", name: "Tint", css: "mod.css", contributes: [] }).css).toBe(
      "mod.css",
    );

    expect(() => decodeManifest({ id: "empty", name: "Empty", contributes: [] })).toThrow();
    const slot = { kind: "slot", slot: "sidebar.footer", export: "Pulse" };
    expect(() =>
      decodeManifest({ id: "twice", name: "Twice", contributes: [slot, { ...slot, order: 2 }] }),
    ).toThrow(/unique/);
  });

  it("rejects a package whose manifest names a file it does not carry", () => {
    const manifest = decodeManifest({
      id: "pulse",
      name: "Pulse",
      css: "mod.css",
      contributes: [{ kind: "effect", export: "setup" }],
    });
    const files = { "mod.tsx": "export function setup() {}", "mod.css": "" };
    expect(isPackage({ format: "dynamic.mod/1", manifest, files, integrity })).toBe(true);
    const { "mod.css": _css, ...withoutCss } = files;
    expect(isPackage({ format: "dynamic.mod/1", manifest, files: withoutCss, integrity })).toBe(
      false,
    );
  });
});

describe("Dynamic UI wire", () => {
  it("round-trips the index, commands and reports through JSON", () => {
    const index: DynamicUiStreamEvent = {
      type: "index",
      index: {
        seq: 3,
        modsEnabled: true,
        agentsMayChangeUi: true,
        activeViewId: "original",
        views: [
          {
            id: "original",
            name: "Original",
            builtIn: "original",
            modCount: 0,
            updatedAt: "2026-12-11T00:00:00.000Z",
          },
        ],
        live: [
          {
            id: "pulse",
            name: "Pulse",
            revision: 2,
            bundleHash: "a".repeat(64),
            contributes: [
              { kind: "override", target: "chat.header", mode: "after", export: "Badge" },
              { kind: "anchor", selector: "[data-chat-canvas]", placement: "append", export: "X" },
            ],
            capabilities: ["threads.read"],
            state: "pending-update",
            status: "ok",
            origin: { kind: "agent", at: "2026-12-11T00:00:00.000Z" },
          },
        ],
        draft: [{ op: "update", modId: "pulse", name: "Pulse", revision: 2, at: "2026-12-11" }],
        library: [],
        policies: { capabilities: { network: "ask" }, mods: { pulse: { internal: "block" } } },
      },
    };
    expect(roundTrip(DynamicUiStreamEvent, index)).toEqual(index);

    const commands: ReadonlyArray<DynamicUiCommand> = [
      { _tag: "Keep", modId: "pulse" },
      { _tag: "SwitchView", viewId: "original", draft: "discard" },
      { _tag: "SetPolicy", capability: "network", decision: null, modId: "pulse" },
      { _tag: "ExportPackage", target: { kind: "view", viewId: "view-2" } },
    ];
    for (const command of commands) {
      expect(roundTrip(DynamicUiCommand, command)).toEqual(command);
    }

    const report: DynamicUiReportInput = {
      clientId: "client-0001",
      report: {
        _tag: "Errors",
        modId: "pulse",
        revision: 2,
        errors: [{ phase: "render", message: "boom", file: "mod.tsx", line: 7, count: 3 }],
      },
    };
    expect(roundTrip(DynamicUiReportInput, report)).toEqual(report);
  });
});

describe("resolveDynamicCapabilityDecision", () => {
  it("prefers the mod's choice, then the global one, then the origin default", () => {
    const input = { modId: "pulse", capability: "internal" } as const;
    expect(
      resolveDynamicCapabilityDecision(DYNAMIC_EMPTY_POLICIES, { ...input, originKind: "agent" }),
    ).toBe("allow");
    expect(
      resolveDynamicCapabilityDecision(DYNAMIC_EMPTY_POLICIES, { ...input, originKind: "import" }),
    ).toBe("ask");
    const policies = {
      capabilities: { internal: "block" },
      mods: { pulse: { internal: "allow" } },
    } as const;
    expect(resolveDynamicCapabilityDecision(policies, { ...input, originKind: "import" })).toBe(
      "allow",
    );
    expect(
      resolveDynamicCapabilityDecision(policies, {
        ...input,
        modId: "other",
        originKind: "agent",
      }),
    ).toBe("block");
  });
});
