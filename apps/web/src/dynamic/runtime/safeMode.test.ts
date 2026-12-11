import { describe, expect, it } from "vite-plus/test";

import {
  decideInitialSafeMode,
  isPanicKey,
  markBootHealthy,
  persistSafeMode,
  readSafeModeInputs,
  readSafeModeParam,
  recordBootActivation,
  type SafeModeStorage,
} from "./safeMode";

function memoryStorage(): SafeModeStorage {
  const make = () => {
    const values = new Map<string, string>();
    return {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => void values.set(key, value),
      removeItem: (key: string) => void values.delete(key),
    };
  };
  return { session: make(), local: make() };
}

const NOW = new Date("2026-12-11T12:00:00.000Z");

describe("safe mode", () => {
  it("enters safe mode after two boots in a row that never became healthy", () => {
    const storage = memoryStorage();
    const decide = () =>
      decideInitialSafeMode({ urlRequested: false, ...readSafeModeInputs(storage) });

    recordBootActivation(storage, ["pulse"], NOW);
    expect(decide().active).toBe(false);
    recordBootActivation(storage, ["pulse"], NOW);
    expect(decide()).toEqual({ active: true, reason: "crash-loop", pausedModIds: ["pulse"] });

    // A healthy boot in between starts the count over.
    markBootHealthy(storage);
    recordBootActivation(storage, ["pulse"], NOW);
    expect(decide().active).toBe(false);
  });

  it("prefers the URL, then this session's choice, and turning mods on clears both", () => {
    const storage = memoryStorage();
    recordBootActivation(storage, ["pulse"], NOW);
    recordBootActivation(storage, ["pulse"], NOW);
    expect(
      decideInitialSafeMode({ urlRequested: true, ...readSafeModeInputs(storage) }).reason,
    ).toBe("url");

    persistSafeMode(storage, { active: true, reason: "panic", pausedModIds: ["pulse"] });
    expect(
      decideInitialSafeMode({ urlRequested: false, ...readSafeModeInputs(storage) }).reason,
    ).toBe("panic");

    persistSafeMode(storage, { active: false, reason: null, pausedModIds: [] });
    expect(
      decideInitialSafeMode({ urlRequested: false, ...readSafeModeInputs(storage) }).active,
    ).toBe(false);
  });

  it("reads and strips the URL parameter", () => {
    expect(readSafeModeParam("http://localhost/chat?dynamic-safe-mode=1&x=2#/t")).toEqual({
      requested: true,
      strippedHref: "http://localhost/chat?x=2#/t",
    });
    expect(readSafeModeParam("http://localhost/chat")).toEqual({
      requested: false,
      strippedHref: null,
    });
  });

  it.each([
    ["MacIntel", { metaKey: true }, true],
    ["MacIntel", { ctrlKey: true }, false],
    ["Win32", { ctrlKey: true }, true],
  ])("panic key on %s with %o: %s", (platform, modifier, expected) => {
    const event = {
      altKey: true,
      shiftKey: true,
      metaKey: false,
      ctrlKey: false,
      repeat: false,
      code: "Period",
      ...modifier,
    } as KeyboardEvent;
    expect(isPanicKey(event, platform)).toBe(expected);
  });
});
