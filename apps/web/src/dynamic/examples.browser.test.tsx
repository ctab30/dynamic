import type { DynamicCompileResult, DynamicModManifest } from "@t3tools/contracts";
import { DYNAMIC_GUIDE_EXAMPLES, type DynamicGuideExample } from "@t3tools/shared/dynamic/guide";
import { describe, expect, it } from "vite-plus/test";
import { commands, page } from "vite-plus/test/browser";

import { mountModForTest, type TestMod } from "./runtime/mountModForTest";

declare module "vite-plus/test/browser" {
  interface BrowserCommands {
    /** Defined in vite.config.ts. Runs apps/server's `compileMod` on the input. */
    compileDynamicMod: (input: {
      readonly manifest: unknown;
      readonly files: Readonly<Record<string, string>>;
      readonly revision: number;
    }) => Promise<DynamicCompileResult & { readonly manifest: DynamicModManifest | null }>;
  }
}

const example = (id: string): DynamicGuideExample => {
  const found = DYNAMIC_GUIDE_EXAMPLES.find((candidate) => candidate.apply.id === id);
  if (!found) throw new Error(`No guide example ${id}.`);
  return found;
};

/** Compiles a guide example as ui_mod_apply would and loads it like the client does. */
async function compiled({ apply }: DynamicGuideExample): Promise<TestMod> {
  const result = await commands.compileDynamicMod({
    manifest: {
      id: apply.id,
      name: apply.name,
      description: apply.description,
      contributes: apply.contributes,
      ...(apply.files["mod.css"] === undefined ? {} : { css: "mod.css" }),
    },
    files: apply.files,
    revision: 1,
  });
  expect(result.diagnostics).toEqual([]);
  if (!result.ok || !result.bundle || !result.manifest) throw new Error(`${apply.id} failed`);
  return {
    id: apply.id,
    name: apply.name,
    contributes: result.manifest.contributes,
    capabilities: result.capabilities,
    files: result.bundle.files,
    entry: result.bundle.entry,
    css: result.bundle.css,
    state: "pending-add",
  };
}

describe("ui_guide examples", () => {
  it("covers every example the guide teaches", () => {
    expect(DYNAMIC_GUIDE_EXAMPLES.map(({ apply }) => apply.id)).toEqual([
      "running-card",
      "pulse",
      "tidy-header",
    ]);
  });

  it("mounts the sidebar footer card with its own styles", async () => {
    await using harness = await mountModForTest(await compiled(example("running-card")));

    const report = await harness.mounted("running-card");
    expect(report.contributions).toEqual([
      expect.objectContaining({ key: "slot:sidebar.footer:RunningCard", mounted: true }),
    ]);
    expect(harness.errors("running-card")).toEqual([]);
    expect(report.unstyledClasses.filter((name) => name.startsWith("running-card"))).toEqual([]);

    const card = page.getByRole("button", { name: /Running/ });
    await expect.element(card).toBeVisible();
    await expect.element(card).toBeDisabled();
    expect(getComputedStyle(card.element()).paddingTop).toBe("6px");
  });

  it("mounts the right-panel dashboard and keeps its filter in mod state", async () => {
    await using harness = await mountModForTest(await compiled(example("pulse")));

    const report = await harness.mounted("pulse");
    expect(report.contributions).toEqual([
      expect.objectContaining({ key: "panel:pulse:PulsePanel", mounted: true }),
    ]);
    expect(harness.errors("pulse")).toEqual([]);
    await expect.element(page.getByText("Nothing needs you.")).toBeVisible();

    // Browser tests load no app CSS, so the switch has no size to click; a DOM click toggles it.
    (page.getByRole("switch").element() as HTMLElement).click();
    await expect.poll(() => harness.storage.get("pulse")?.get("waitingOnly")).toBe(true);
  });

  it("applies the props override's class and the CSS that styles it", async () => {
    await using harness = await mountModForTest(await compiled(example("tidy-header")));

    const report = await harness.mounted("tidy-header");
    expect(report.contributions).toEqual([
      expect.objectContaining({
        key: "override:workspace.pageHeader:withTidyClass",
        mounted: true,
      }),
    ]);
    expect(harness.errors("tidy-header")).toEqual([]);
    expect(report.css?.rules).toBe(1);

    const probe = document.createElement("header");
    probe.className = "tidy-header";
    // The app's theme defines --border; browser tests load no app CSS.
    probe.style.setProperty("--border", "rgb(1, 2, 3)");
    document.body.append(probe);
    try {
      expect(getComputedStyle(probe).borderBottomColor).toBe("rgb(1, 2, 3)");
    } finally {
      probe.remove();
    }
  });
});
