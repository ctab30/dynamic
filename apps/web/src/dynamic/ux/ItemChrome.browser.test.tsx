import type { DynamicLiveMod } from "@t3tools/contracts";
import { describe, expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { render } from "../../../test/render";
import { DynamicComposerPendingBar } from "./DynamicUxHost";
import type { DynamicItem } from "./engine";
import { DynamicItemFrame } from "./ItemChrome";
import { PendingBar } from "./PendingBar";
import { fixtureIndex, fixtureLiveMod, setupDynamicUx } from "./testFixtures";

function item(mod: DynamicLiveMod): DynamicItem {
  const contribution = mod.contributes[0]!;
  return {
    key: `${mod.id}:slot:sidebar.footer:Widget`,
    modId: mod.id,
    modName: mod.name,
    revision: mod.revision,
    contribution,
    contributionKey: "slot:sidebar.footer:Widget",
    state: mod.state,
    phase: "settled",
    animate: false,
    onSettled: () => {},
    onLeft: () => {},
  };
}

describe("item chrome", () => {
  it("keeps and removes an unsaved item from its pill, and offers Unkeep once kept", async () => {
    const pending = fixtureLiveMod("pulse", "Pulse", "pending-add");
    const kept = fixtureLiveMod("clock", "Clock", "kept");
    using fixture = setupDynamicUx(fixtureIndex({ live: [pending, kept] }));
    await using screen = await render(
      fixture.wrap(
        <>
          <DynamicItemFrame item={item(pending)}>
            <div>Pulse widget</div>
          </DynamicItemFrame>
          <DynamicItemFrame item={item(kept)}>
            <div>Clock widget</div>
          </DynamicItemFrame>
        </>,
      ),
    );

    await userEvent.click(screen.getByRole("button", { name: "Keep Change" }));
    await userEvent.click(screen.getByRole("button", { name: "Remove Change" }).first());
    await vi.waitFor(() =>
      expect(fixture.sent()).toEqual([
        { _tag: "Keep", modId: "pulse" },
        { _tag: "Remove", modId: "pulse" },
      ]),
    );
    await expect
      .element(screen.getByRole("button", { name: "Unkeep Change" }))
      .toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Keep Change" }).elements()).toHaveLength(1);
    expect(screen.container.querySelectorAll('[data-slot="dynamic-item-dot"]')).toHaveLength(1);
  });

  it("removes an unsaved item with Delete from its focused pill, but never a kept one", async () => {
    const pending = fixtureLiveMod("pulse", "Pulse", "pending-add");
    const kept = fixtureLiveMod("clock", "Clock", "kept");
    using fixture = setupDynamicUx(fixtureIndex({ live: [pending, kept] }));
    await using screen = await render(
      fixture.wrap(
        <>
          <DynamicItemFrame item={item(pending)}>
            <div>Pulse widget</div>
          </DynamicItemFrame>
          <DynamicItemFrame item={item(kept)}>
            <div>Clock widget</div>
          </DynamicItemFrame>
        </>,
      ),
    );

    (screen.getByRole("button", { name: "Unkeep Change" }).element() as HTMLElement).focus();
    await userEvent.keyboard("{Delete}");
    (screen.getByRole("button", { name: "Keep Change" }).element() as HTMLElement).focus();
    await userEvent.keyboard("{Delete}");
    await vi.waitFor(() => expect(fixture.sent()).toEqual([{ _tag: "Remove", modId: "pulse" }]));
  });
});

describe("pending bar", () => {
  it("discards the draft and offers Undo in its receipt", async () => {
    using fixture = setupDynamicUx(
      fixtureIndex({
        live: [
          fixtureLiveMod("pulse", "Pulse", "pending-add"),
          fixtureLiveMod("clock", "Clock", "pending-add"),
        ],
      }),
    );
    await using _screen = await render(fixture.wrap(<PendingBar placement="overlay" />));

    await expect
      .element(page.getByRole("button", { name: "Review unsaved changes" }))
      .toHaveTextContent("2 changes");
    await userEvent.click(page.getByRole("button", { name: "Discard" }));
    await expect.element(page.getByRole("status")).toHaveTextContent("Discarded 2 changes");
    await userEvent.click(page.getByRole("button", { name: "Undo" }));
    await vi.waitFor(() =>
      expect(fixture.sent()).toEqual([{ _tag: "DiscardDraft" }, { _tag: "Undo" }]),
    );
  });

  it("keeps a change from the review list with the check mark", async () => {
    using fixture = setupDynamicUx(
      fixtureIndex({ live: [fixtureLiveMod("pulse", "Pulse", "pending-add")] }),
    );
    await using _screen = await render(fixture.wrap(<PendingBar placement="overlay" />));

    await userEvent.click(page.getByRole("button", { name: "Review unsaved changes" }));
    const row = page.getByRole("listitem").filter({ hasText: "Pulse" });
    await userEvent.click(row.getByRole("button", { name: "Keep Change" }));
    await vi.waitFor(() => expect(fixture.sent()).toEqual([{ _tag: "Keep", modId: "pulse" }]));
    expect(row.element().querySelector("svg.lucide-check")).not.toBeNull();
    expect(row.element().querySelector("svg.lucide-star")).toBeNull();
  });

  it("yields the floating bar to the one on the composer", async () => {
    using fixture = setupDynamicUx(
      fixtureIndex({ live: [fixtureLiveMod("pulse", "Pulse", "pending-add")] }),
    );
    await using _screen = await render(
      fixture.wrap(
        <>
          <PendingBar placement="overlay" />
          <DynamicComposerPendingBar />
        </>,
      ),
    );
    await expect
      .element(page.getByRole("region", { name: "Unsaved interface changes" }))
      .toHaveAttribute("data-placement", "composer");
    expect(page.getByRole("region", { name: "Unsaved interface changes" }).elements()).toHaveLength(
      1,
    );
  });
});
