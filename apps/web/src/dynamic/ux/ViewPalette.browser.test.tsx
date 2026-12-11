import "~/index.css";

import { describe, expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { render } from "../../../test/render";
import { SidebarProvider } from "../../components/ui/sidebar";
import { readDynamicHostLayers, readItemDecorators } from "./engine";
import { installDynamicUx } from "./install";
import { itemChromeDecorator } from "./ItemChrome";
import {
  fixtureIndex,
  fixtureLiveMod,
  fixtureView,
  ORIGINAL_VIEW,
  setupDynamicUx,
} from "./testFixtures";
import { useDynamicViewPaletteItems, ViewSwitchHost } from "./ViewPalette";
import { ViewsNavItem } from "./ViewsNavItem";

/** The palette's rows as plain buttons, with the submenu's rows flattened in. */
function PaletteRows() {
  const items = useDynamicViewPaletteItems();
  const rows = items.flatMap((item) =>
    item.kind === "submenu" ? item.groups.flatMap((group) => group.items) : [item],
  );
  return (
    <ul>
      {rows.map((row) => (
        <li key={row.value}>
          <button
            type="button"
            disabled={row.disabled}
            onClick={() => {
              if (row.kind === "action") void row.run();
            }}
          >
            {row.title}
          </button>
        </li>
      ))}
    </ul>
  );
}

function views(live: Parameters<typeof fixtureIndex>[0]["live"]) {
  return fixtureIndex({
    views: [ORIGINAL_VIEW, fixtureView("focus", "Focus", 2)],
    activeViewId: "original",
    live: live ?? [],
  });
}

describe("view palette", () => {
  it("switches directly when nothing is unsaved", async () => {
    using fixture = setupDynamicUx(views([]));
    await using screen = await render(fixture.wrap(<PaletteRows />));

    await expect.element(screen.getByRole("button", { name: "Original" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Focus" }));
    await vi.waitFor(() =>
      expect(fixture.sent()).toEqual([{ _tag: "SwitchView", viewId: "focus" }]),
    );
  });

  it("asks first when changes are unsaved, and Cancel leaves everything as it was", async () => {
    using fixture = setupDynamicUx(views([fixtureLiveMod("pulse", "Pulse", "pending-add")]));
    await using screen = await render(
      fixture.wrap(
        <>
          <PaletteRows />
          <ViewSwitchHost />
        </>,
      ),
    );

    await userEvent.click(screen.getByRole("button", { name: "Focus" }));
    const dialog = page.getByRole("dialog", { name: "Switch to Focus?" });
    await expect.element(dialog).toBeVisible();
    await userEvent.click(dialog.getByRole("button", { name: "Cancel" }));
    await expect.element(dialog).not.toBeInTheDocument();
    expect(fixture.sent()).toEqual([]);
  });

  it("opens the Views page from the sidebar item, which names the unsaved count", async () => {
    using fixture = setupDynamicUx(views([fixtureLiveMod("pulse", "Pulse", "pending-add")]));
    await using screen = await render(
      fixture.wrap(
        <SidebarProvider>
          <ul>
            <ViewsNavItem />
          </ul>
        </SidebarProvider>,
      ),
    );

    await userEvent.click(screen.getByRole("button", { name: "Views, 1 unsaved" }));
    await vi.waitFor(() => expect(screen.router?.state.location.pathname).toBe("/views"));
  });
});

describe("installDynamicUx", () => {
  it("plugs chrome and the overlay into the engine and takes them out again", () => {
    const uninstall = installDynamicUx();
    expect(readItemDecorators()).toContain(itemChromeDecorator);
    expect(readDynamicHostLayers()).toHaveLength(1);
    uninstall();
    expect(readItemDecorators()).toHaveLength(0);
    expect(readDynamicHostLayers()).toHaveLength(0);
  });
});
