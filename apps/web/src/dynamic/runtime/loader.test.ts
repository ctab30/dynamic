import type { DynamicContribution } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import {
  createModTimers,
  evaluateMod,
  linkContributions,
  resolveModPath,
  type DynamicModuleFactory,
  type ModTimers,
} from "./loader";

// A stand-in for `window` that records what is scheduled, so tests see what dispose clears.
function fakeWindow() {
  let next = 1;
  const pending = new Map<number, () => void>();
  const schedule = (callback: () => void) => {
    const id = next++;
    pending.set(id, callback);
    return id;
  };
  const cancel = (id: number | undefined) => {
    if (id !== undefined) pending.delete(id);
  };
  const target = {
    setTimeout: (callback: () => void) => schedule(callback),
    setInterval: (callback: () => void) => schedule(callback),
    requestAnimationFrame: (callback: (time: number) => void) => schedule(() => callback(0)),
    clearTimeout: cancel,
    clearInterval: cancel,
    cancelAnimationFrame: cancel,
  } as unknown as Window;
  return { target, pending };
}

const noTimers = (): ModTimers => createModTimers(fakeWindow().target, () => {});

const factory = (
  body: (require: (specifier: string) => unknown, exports: Record<string, unknown>) => void,
) => ((require, exports) => body(require, exports)) as DynamicModuleFactory;

describe("evaluateMod", () => {
  it("links relative files, cycles and host modules like CommonJS", () => {
    const host = { version: "host" };
    const exports = evaluateMod({
      entry: "mod.tsx",
      timers: noTimers(),
      resolveExternal: (specifier) => (specifier === "@dynamic/host" ? { value: host } : null),
      factories: {
        "mod.tsx": factory((require, exports) => {
          exports.early = "entry";
          const a = require("./lib/a") as Record<string, unknown>;
          exports.fromA = a.value;
          exports.host = require("@dynamic/host");
          exports.css = require("./mod.css");
        }),
        "lib/a.ts": factory((require, exports) => {
          // The cycle sees the entry's exports as far as they are filled.
          exports.value = `a sees ${String((require("../mod") as Record<string, unknown>).early)}`;
        }),
      },
    });
    expect(exports).toEqual({ early: "entry", fromA: "a sees entry", host, css: {} });
  });

  it("names the module a mod asked for when it is not available", () => {
    const run = (specifier: string) =>
      evaluateMod({
        entry: "mod.tsx",
        timers: noTimers(),
        resolveExternal: () => null,
        factories: { "mod.tsx": factory((require) => void require(specifier)) },
      });
    expect(() => run("@dynamic/nope")).toThrow('No module named "@dynamic/nope"');
    expect(() => run("./missing")).toThrow('Cannot find "./missing" from mod.tsx');
  });
});

describe("resolveModPath", () => {
  it.each([
    ["mod.tsx", "./view", "view.tsx"],
    ["lib/a.ts", "../mod", "mod.tsx"],
    ["mod.tsx", "./lib", "lib/index.ts"],
    ["mod.tsx", "../outside", null],
  ])("resolves %s → %s", (from, specifier, expected) => {
    const paths = new Set(["mod.tsx", "view.tsx", "lib/a.ts", "lib/index.ts"]);
    expect(resolveModPath(from, specifier, paths)).toBe(expected);
  });
});

describe("linkContributions", () => {
  it("reports every contribution whose export is missing or the wrong kind", () => {
    const contributes: DynamicContribution[] = [
      { kind: "slot", slot: "sidebar.top", export: "Badge" },
      { kind: "override", target: "chat.header", mode: "props", export: "mapHeader" },
      { kind: "command", id: "go", title: "Go", export: "go" },
    ];
    expect(() => linkContributions({ mapHeader: "nope" }, contributes)).toThrow(
      '"Badge" is not exported by the entry file. "mapHeader" must be a function, got string. "go" is not exported by the entry file.',
    );
    const Badge = () => null;
    const linked = linkContributions({ Badge, mapHeader: () => ({}), go: () => {} }, contributes);
    expect(linked.map((entry) => entry.key)).toEqual([
      "slot:sidebar.top:Badge",
      "override:chat.header:mapHeader",
      "command:go:go",
    ]);
  });
});

describe("createModTimers", () => {
  it("clears every pending timer and frame on dispose and refuses new ones", () => {
    const { target, pending } = fakeWindow();
    const errors: unknown[] = [];
    const timers = createModTimers(target, (error) => errors.push(error));
    timers.setTimeout(() => {}, 10);
    timers.setInterval(() => {}, 10);
    timers.requestAnimationFrame(() => {
      throw new Error("frame failed");
    });
    expect(timers.active()).toBe(3);

    // A throwing callback is reported, not thrown into the app.
    const frame = [...pending.entries()].at(-1)!;
    pending.delete(frame[0]);
    frame[1]();
    expect(errors).toEqual([new Error("frame failed")]);
    expect(timers.active()).toBe(2);

    timers.dispose();
    expect(timers.active()).toBe(0);
    expect(pending.size).toBe(0);
    expect(timers.setTimeout(() => {}, 10)).toBe(0);
    expect(pending.size).toBe(0);
  });
});
