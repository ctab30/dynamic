import "~/index.css";

import { describe, expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { render } from "../../../test/render";
import {
  fixtureIndex,
  fixtureLiveMod,
  fixtureView,
  ORIGINAL_VIEW,
  setupDynamicUx,
} from "./testFixtures";
import { ViewsPage } from "./ViewsPage";

const focus = fixtureView("focus", "Focus", 2);

function viewRow(name: string) {
  return page.getByRole("listitem").filter({ hasText: name });
}

describe("views page", () => {
  it("lists Original first and lets it be applied or duplicated, never renamed or deleted", async () => {
    using fixture = setupDynamicUx(
      fixtureIndex({ views: [focus, ORIGINAL_VIEW], activeViewId: "focus" }),
    );
    await using _screen = await render(fixture.wrap(<ViewsPage />), { router: "/views" });

    const rows = page.getByRole("list", { name: "Views" }).getByRole("listitem");
    await expect.element(rows.first().getByText("Original", { exact: true })).toBeVisible();
    await expect.element(rows.first().getByText("Stock layout")).toBeVisible();
    await expect.element(viewRow("Focus")).toHaveAttribute("aria-current", "true");

    await userEvent.click(viewRow("Original").getByRole("button", { name: "More for Original" }));
    await expect.element(page.getByRole("menuitem", { name: "Duplicate…" })).toBeVisible();
    expect(page.getByRole("menuitem", { name: "Rename…" }).elements()).toHaveLength(0);
    expect(page.getByRole("menuitem", { name: "Delete" }).elements()).toHaveLength(0);
    await userEvent.keyboard("{Escape}");

    await userEvent.click(viewRow("Original").getByRole("button", { name: "Apply" }));
    await vi.waitFor(() =>
      expect(fixture.sent()).toEqual([{ _tag: "SwitchView", viewId: "original" }]),
    );
  });

  it("asks before switching away from unsaved changes and discards them on request", async () => {
    using fixture = setupDynamicUx(
      fixtureIndex({
        views: [ORIGINAL_VIEW, focus],
        activeViewId: "original",
        live: [fixtureLiveMod("pulse", "Pulse", "pending-add")],
      }),
    );
    await using _screen = await render(fixture.wrap(<ViewsPage />), { router: "/views" });

    await userEvent.click(viewRow("Focus").getByRole("button", { name: "Apply" }));
    const dialog = page.getByRole("dialog", { name: "Switch to Focus?" });
    await expect
      .element(dialog.getByText("You have 1 unsaved change.", { exact: false }))
      .toBeVisible();
    expect(fixture.sent()).toEqual([]);
    await userEvent.click(dialog.getByRole("button", { name: "Discard Changes" }));
    await vi.waitFor(() =>
      expect(fixture.sent()).toEqual([{ _tag: "SwitchView", viewId: "focus", draft: "discard" }]),
    );
  });

  it("refuses a name another view already has when renaming", async () => {
    const deep = fixtureView("deep", "Deep Work", 1);
    using fixture = setupDynamicUx(
      fixtureIndex({ views: [ORIGINAL_VIEW, focus, deep], activeViewId: "original" }),
    );
    await using _screen = await render(fixture.wrap(<ViewsPage />), { router: "/views" });

    await userEvent.click(viewRow("Deep Work").getByRole("button", { name: "More for Deep Work" }));
    await userEvent.click(page.getByRole("menuitem", { name: "Rename…" }));
    const dialog = page.getByRole("dialog", { name: "Rename View" });
    const input = dialog.getByRole("textbox", { name: "View name" });
    await userEvent.clear(input);
    await userEvent.type(input, "focus");
    await expect.element(dialog.getByText("A view with this name already exists.")).toBeVisible();
    await expect.element(dialog.getByRole("button", { name: "Rename" })).toBeDisabled();

    await userEvent.clear(input);
    await userEvent.type(input, "Deep Focus");
    await userEvent.click(dialog.getByRole("button", { name: "Rename" }));
    await vi.waitFor(() =>
      expect(fixture.sent()).toEqual([{ _tag: "RenameView", viewId: "deep", name: "Deep Focus" }]),
    );
  });
});
