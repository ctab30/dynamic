import "~/index.css";

import { describe, expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { render } from "../../../test/render";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { DynamicSettingsPage } from "./DynamicSettingsPage";
import { DynamicUxOverlay } from "./DynamicUxHost";
import { exitDynamicSafeMode } from "../startDynamicUi";
import { safeModeAtom } from "../store";
import { fixtureIndex, fixtureLiveMod, setupDynamicUx } from "./testFixtures";

/** Safe mode is session state outside React; leave it off for the next test. */
function safeModeReset() {
  return {
    [Symbol.dispose]() {
      exitDynamicSafeMode();
    },
  };
}

describe("dynamic settings", () => {
  it("turns mods off for this window and back on from the banner", async () => {
    using _reset = safeModeReset();
    using fixture = setupDynamicUx(
      fixtureIndex({ live: [fixtureLiveMod("pulse", "Pulse", "kept")] }),
    );
    await using screen = await render(
      fixture.wrap(
        <>
          <DynamicSettingsPage />
          <DynamicUxOverlay />
        </>,
      ),
    );

    const windowSwitch = screen.getByRole("switch", { name: "Mods in this window" });
    await expect.element(windowSwitch).toBeChecked();
    await userEvent.click(windowSwitch);
    expect(appAtomRegistry.get(safeModeAtom)).toMatchObject({
      active: true,
      reason: "user",
      pausedModIds: ["pulse"],
    });
    const banner = page.getByRole("status", { name: "Mods are off" });
    await expect.element(banner).toHaveTextContent("Mods are off for this session.Turn Back On");

    await userEvent.click(banner.getByRole("button", { name: "Turn Back On" }));
    await expect.element(windowSwitch).toBeChecked();
    expect(page.getByRole("status", { name: "Mods are off" }).elements()).toHaveLength(0);
    expect(fixture.sent()).toEqual([]);
  });

  it("sends the server switches and a permission choice as engine commands", async () => {
    using fixture = setupDynamicUx(fixtureIndex({}));
    await using screen = await render(fixture.wrap(<DynamicSettingsPage />));

    await userEvent.click(screen.getByRole("switch", { name: "Run mods" }));
    await userEvent.click(
      screen.getByRole("switch", { name: "Allow agents to change the interface" }),
    );
    await userEvent.click(screen.getByRole("combobox", { name: "Use the network" }));
    await userEvent.click(page.getByRole("option", { name: "Block" }));

    await vi.waitFor(() =>
      expect(fixture.sent()).toEqual([
        { _tag: "SetModsEnabled", enabled: false },
        { _tag: "SetAgentsMayChangeUi", enabled: false },
        { _tag: "SetPolicy", capability: "network", decision: "block" },
      ]),
    );
  });
});
