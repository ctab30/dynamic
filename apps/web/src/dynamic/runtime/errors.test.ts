import { describe, expect, it } from "vite-plus/test";

import { findDynamicSource, mergeRuntimeError, toRuntimeError } from "./errors";

describe("mod error attribution", () => {
  it("locates an error in the mod's TSX through its dynamic-mod:// frame", () => {
    const error = new TypeError("thread.title is not a function");
    error.stack = [
      "TypeError: thread.title is not a function",
      "    at Badge (dynamic-mod://pulse/3/components/Badge.tsx:14:22)",
      "    at renderWithHooks (http://localhost/assets/react-dom.js:1:100)",
    ].join("\n");
    expect(toRuntimeError(error, "render", { contributionKey: "slot:sidebar.top:Badge" })).toEqual({
      phase: "render",
      message: "thread.title is not a function",
      file: "components/Badge.tsx",
      line: 14,
      column: 22,
      contributionKey: "slot:sidebar.top:Badge",
      count: 1,
      hint: "Check the import's name against ui_guide topic api; names are case-sensitive.",
    });
    expect(findDynamicSource("    at http://localhost/assets/index.js:1:1")).toBeNull();
  });

  it("counts a repeated error once, newest first", () => {
    const first = toRuntimeError(new Error("boom"), "event");
    const other = toRuntimeError(new Error("other"), "event");
    const merged = mergeRuntimeError(mergeRuntimeError(mergeRuntimeError([], first), other), first);
    expect(merged.map((error) => [error.message, error.count])).toEqual([
      ["boom", 2],
      ["other", 1],
    ]);
  });
});
