import type { DynamicLibraryMod, DynamicUiIndex } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { libraryModStatus, packageNeedsCodeReview, parseDynamicPackage } from "./logic";

const integrity = `sha256-${"A".repeat(43)}=`;

function modPackage(id: string, capabilities: ReadonlyArray<string>) {
  return {
    format: "dynamic.mod/1",
    manifest: {
      id,
      name: id,
      capabilities,
      contributes: [{ kind: "slot", slot: "sidebar.footer", export: "Widget" }],
    },
    files: { "mod.tsx": "export function Widget() { return null; }" },
    integrity,
  };
}

function parsed(value: unknown) {
  const result = parseDynamicPackage(JSON.stringify(value));
  if (!result.ok) throw new Error(`expected a package, got ${result.reason}`);
  return result.package;
}

describe("parseDynamicPackage", () => {
  it("tells unreadable files from files that are not Dynamic packages", () => {
    expect(parseDynamicPackage("{not json")).toEqual({ ok: false, reason: "json" });
    expect(parseDynamicPackage(JSON.stringify({ format: "dynamic.mod/1" }))).toEqual({
      ok: false,
      reason: "format",
    });
    const missingEntry = { ...modPackage("pulse", []), files: {} };
    expect(parseDynamicPackage(JSON.stringify(missingEntry))).toEqual({
      ok: false,
      reason: "format",
    });
    expect(parsed(modPackage("pulse", [])).format).toBe("dynamic.mod/1");
  });
});

describe("packageNeedsCodeReview", () => {
  it("requires reading the code when any mod in the package claims internals or the network", () => {
    expect(packageNeedsCodeReview(parsed(modPackage("calm", ["storage", "navigate"])))).toBe(false);
    expect(packageNeedsCodeReview(parsed(modPackage("fetcher", ["network"])))).toBe(true);
    const view = {
      format: "dynamic.view/1",
      name: "Focus",
      mods: [modPackage("calm", ["storage"]), modPackage("deep", ["internal"])],
      integrity,
    };
    expect(packageNeedsCodeReview(parsed(view))).toBe(true);
  });
});

describe("libraryModStatus", () => {
  const mod = (overrides: Partial<DynamicLibraryMod>) => ({
    id: "pulse",
    status: "ok" as DynamicLibraryMod["status"],
    disabled: false,
    ...overrides,
  });
  const index = (pending: boolean): Pick<DynamicUiIndex, "live" | "draft"> => ({
    live: [],
    draft: pending
      ? [{ op: "add", modId: "pulse", name: "Pulse", at: "2026-12-11T00:00:00.000Z" }]
      : [],
  });

  it("shows the strongest problem before the draft state", () => {
    expect(libraryModStatus(mod({ status: "quarantined" }), index(true))).toBe("quarantined");
    expect(libraryModStatus(mod({ disabled: true }), index(true))).toBe("disabled");
    expect(libraryModStatus(mod({ status: "errored" }), index(true))).toBe("errored");
    expect(libraryModStatus(mod({}), index(true))).toBe("pending");
    expect(libraryModStatus(mod({}), index(false))).toBe("saved");
  });
});
