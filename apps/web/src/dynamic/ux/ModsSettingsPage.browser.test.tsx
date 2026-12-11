import "~/index.css";

import type { DynamicUiGetSourceResult } from "@t3tools/contracts";
import { describe, expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { render } from "../../../test/render";
import { ModsSettingsPage } from "./ModsSettingsPage";
import {
  fixtureIndex,
  fixtureLibraryMod,
  fixtureLiveMod,
  fixtureView,
  ORIGINAL_VIEW,
  setupDynamicUx,
} from "./testFixtures";

const pulseSource = (revision: number): DynamicUiGetSourceResult =>
  ({
    manifest: {
      id: "pulse",
      name: "Pulse",
      version: "0.1.0",
      engine: "^1.0.0",
      entry: "mod.tsx",
      css: "mod.css",
      capabilities: [],
      contributes: [{ kind: "slot", slot: "sidebar.footer", export: "Widget" }],
    },
    files: {
      "mod.css": ".pulse { gap: 4px; }",
      "mod.tsx": `export function Widget() {\n  return <div className="pulse">r${revision}</div>;\n}\n`,
    },
  }) as DynamicUiGetSourceResult;

function index() {
  return fixtureIndex({
    views: [ORIGINAL_VIEW, fixtureView("focus", "Focus", 1)],
    activeViewId: "focus",
    live: [fixtureLiveMod("pulse", "Pulse", "kept")],
    library: [
      fixtureLibraryMod("pulse", "Pulse", { headRevision: 2, inViews: ["focus"] }),
      fixtureLibraryMod("deploy", "Deploy button", { status: "quarantined" }),
    ],
  });
}

describe("mods settings", () => {
  it("lists paused mods first and retries one from its detail page", async () => {
    using fixture = setupDynamicUx(index());
    await using screen = await render(fixture.wrap(<ModsSettingsPage />), {
      router: "/settings/mods",
    });

    const rows = screen.container.querySelectorAll("[data-dynamic-mod-row]");
    expect([...rows].map((row) => row.getAttribute("data-dynamic-mod-row"))).toEqual([
      "deploy",
      "pulse",
    ]);
    await expect.element(screen.getByText("Kept, in Focus")).toBeVisible();

    await userEvent.click(screen.getByRole("button", { name: /Deploy button/ }));
    await expect.element(screen.getByRole("heading", { name: "Deploy button" })).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    await userEvent.click(screen.getByRole("button", { name: "Turn Off" }));
    await vi.waitFor(() =>
      expect(fixture.sent()).toEqual([
        { _tag: "Unquarantine", modId: "deploy" },
        { _tag: "SetDisabled", modId: "deploy", disabled: true },
      ]),
    );

    await userEvent.click(screen.getByRole("button", { name: "Mods" }));
    await expect.element(screen.getByRole("heading", { name: "Mods" })).toBeVisible();
  });

  it("shows the live revision's code and restores an older revision as an unsaved change", async () => {
    const getSource = vi.fn(async (_modId: string, revision: number) => ({
      ok: true as const,
      value: pulseSource(revision),
    }));
    using fixture = setupDynamicUx(index(), { getSource });
    await using screen = await render(fixture.wrap(<ModsSettingsPage />), {
      router: "/settings/mods?mod=pulse",
    });

    const code = screen.getByRole("tabpanel", { name: "mod.tsx" });
    await vi.waitFor(() => expect(code.element().textContent).toContain(">r1<"));
    expect(
      screen
        .getByRole("tab")
        .elements()
        .map((tab) => tab.textContent),
    ).toEqual(["mod.tsx", "mod.css"]);

    await userEvent.click(screen.getByRole("button", { name: "View Code" }).first());
    await vi.waitFor(() => expect(code.element().textContent).toContain(">r2<"));
    expect(getSource.mock.calls.map(([, revision]) => revision)).toEqual([1, 2]);

    await userEvent.click(screen.getByRole("button", { name: "Restore" }));
    await vi.waitFor(() =>
      expect(fixture.sent()).toEqual([{ _tag: "RestoreRevision", modId: "pulse", revision: 2 }]),
    );
    expect(page.getByRole("button", { name: "Restore" }).elements()).toHaveLength(1);
  });
});
