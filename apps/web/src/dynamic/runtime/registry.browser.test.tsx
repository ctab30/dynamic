import type { DynamicContribution } from "@t3tools/contracts";
import { describe, expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { DynamicHost } from "../slots/DynamicHost";
import { DynamicSuppress } from "../slots/DynamicSuppress";
import { overridable } from "../slots/overridable";
import {
  modRuntimeAtom,
  registerItemDecorator,
  slotAtom,
  subscribeItemLifecycle,
  surfacesAtom,
  type DynamicItem,
  type DynamicItemPhase,
} from "../store";
import { compiledModule, mountModForTest, type TestMod } from "./mountModForTest";

const mod = (
  id: string,
  contributes: ReadonlyArray<DynamicContribution>,
  body: string,
  extra: Partial<TestMod> = {},
): TestMod => {
  const revision = extra.revision ?? 1;
  return {
    id,
    contributes,
    files: {
      "mod.tsx": compiledModule(`const React = require("react");\n${body}`, {
        modId: id,
        revision,
        path: "mod.tsx",
      }),
    },
    ...extra,
  };
};

const BADGE = mod(
  "pulse",
  [{ kind: "slot", slot: "sidebar.top", export: "Badge" }],
  `exports.Badge = () => React.createElement("span", { className: "pulse-badge" }, "Pulse");`,
);

describe("mod registry", () => {
  it("keeps a broken mod's error to its own item and reports where it threw", async () => {
    const broken = mod(
      "broken",
      [{ kind: "slot", slot: "sidebar.top", export: "Bad" }],
      `exports.Bad = () => {\n  throw new Error("bad render");\n};`,
    );
    await using harness = await mountModForTest([BADGE, broken]);

    await expect.element(page.getByText("Pulse")).toBeVisible();
    const mounted = await harness.mounted("broken");
    expect(mounted.contributions).toEqual([
      { key: "slot:sidebar.top:Bad", mounted: false, reason: "error" },
    ]);
    expect(harness.errors("broken")[0]).toMatchObject({
      phase: "render",
      message: "bad render",
      file: "mod.tsx",
      line: 3,
      contributionKey: "slot:sidebar.top:Bad",
    });
    expect((await harness.mounted("pulse")).contributions[0]).toMatchObject({ mounted: true });
  });

  it("keeps the live revision when an update fails to link", async () => {
    await using harness = await mountModForTest(BADGE);
    await expect.element(page.getByText("Pulse")).toBeVisible();

    await harness.setMods([
      mod(
        "pulse",
        [{ kind: "slot", slot: "sidebar.top", export: "Renamed" }],
        `exports.Badge = () => null;`,
        { revision: 2 },
      ),
    ]);

    await expect.element(page.getByText("Pulse")).toBeVisible();
    expect(harness.registry.get(modRuntimeAtom("pulse"))).toMatchObject({
      load: "loaded",
      loadedRevision: 1,
    });
    expect(harness.errors("pulse")).toEqual([
      expect.objectContaining({
        phase: "link",
        message: '"Renamed" is not exported by the entry file.',
      }),
    ]);
  });

  it("never remounts the original for before, after and props overrides; a failing wrap falls back to it", async () => {
    const Field = overridable(
      "chat.composer",
      function FieldBase(props: { readonly label?: string }) {
        return <input aria-label={props.label ?? "Field"} />;
      },
    );
    await using harness = await mountModForTest([], {
      children: (
        <>
          <Field />
          <DynamicSuppress>
            <Field label="Stock" />
          </DynamicSuppress>
          <DynamicHost />
        </>
      ),
    });
    const field = page.getByRole("textbox", { name: "Field" });
    await userEvent.type(field, "draft");

    await harness.setMods([
      mod(
        "around",
        [
          { kind: "override", target: "chat.composer", mode: "before", export: "Above" },
          { kind: "override", target: "chat.composer", mode: "props", export: "relabel" },
        ],
        `exports.Above = () => React.createElement("p", null, "Above the field");
exports.relabel = (props) => ({ ...props, label: "Message" });`,
      ),
    ]);
    await expect.element(page.getByText("Above the field")).toBeVisible();
    const relabeled = page.getByRole("textbox", { name: "Message" });
    await expect.element(relabeled).toHaveValue("draft");
    await expect.element(relabeled).toHaveFocus();
    // Settings, Mods and Views render inside DynamicSuppress, where no mod can reach them.
    await expect.element(page.getByRole("textbox", { name: "Stock" })).toBeVisible();
    expect(page.getByText("Above the field").elements()).toHaveLength(1);

    await harness.setMods([
      mod(
        "wrapper",
        [{ kind: "override", target: "chat.composer", mode: "wrap", export: "Wrap" }],
        `exports.Wrap = () => {\n  throw new Error("wrap failed");\n};`,
      ),
    ]);
    await expect.element(page.getByRole("textbox", { name: "Field" })).toBeVisible();
    await expect.element(page.getByText("Above the field")).not.toBeInTheDocument();
    expect((await harness.mounted("wrapper")).contributions[0]).toMatchObject({
      mounted: false,
      reason: "error",
    });
  });

  it("reverts every kind of contribution when a mod is removed", async () => {
    const everything = mod(
      "everything",
      [
        { kind: "slot", slot: "sidebar.top", export: "Badge" },
        {
          kind: "anchor",
          selector: '[data-testid="slot:chat.banner"]',
          placement: "append",
          export: "Anchored",
        },
        { kind: "effect", export: "setup" },
      ],
      `setInterval(() => {}, 60000);
exports.Badge = () => React.createElement("span", { className: "everything-badge" }, "Everything");
exports.Anchored = () => React.createElement("em", null, "Anchored");
exports.setup = () => {
  document.body.dataset.everything = "on";
  return () => { delete document.body.dataset.everything; };
};`,
      { css: ".everything-badge { color: rgb(1, 2, 3); }" },
    );
    await using harness = await mountModForTest(everything);

    const badge = page.getByText("Everything");
    await expect.element(badge).toHaveStyle({ color: "rgb(1, 2, 3)" });
    await expect.element(page.getByTestId("slot:chat.banner").getByText("Anchored")).toBeVisible();
    const mounted = await harness.mounted("everything");
    expect(mounted.contributions.map((entry) => entry.mounted)).toEqual([true, true, true]);
    expect(mounted.css).toMatchObject({ rules: 1, unmatchedSelectors: [] });
    expect(document.body.dataset.everything).toBe("on");
    expect(harness.runtime.snapshot()).toMatchObject({ timers: 1, anchorMounts: 1, sheets: 1 });
    const sheetCount = document.adoptedStyleSheets.length;

    await harness.setMods([]);

    await expect.element(badge).not.toBeInTheDocument();
    await expect.element(page.getByText("Anchored")).not.toBeInTheDocument();
    expect(harness.runtime.snapshot()).toEqual({
      mods: [],
      timers: 0,
      anchorMounts: 0,
      sheets: 0,
    });
    expect(document.adoptedStyleSheets).toHaveLength(sheetCount - 1);
    expect(document.body.dataset.everything).toBeUndefined();
    expect(harness.registry.get(slotAtom("sidebar.top"))).toHaveLength(0);
  });

  it("runs sucrase output against the app's React, host, UI and icon modules", async () => {
    // `Counter` in mod.tsx, compiled by sucrase 3.35.1 with the server's CJS options.
    const cjs =
      '"use strict";var _jsxruntime = require("react/jsx-runtime");Object.defineProperty(exports, "__esModule", {value: true});var _host = require(\'@dynamic/host\');\nvar _button = require(\'@dynamic/ui/button\');\nvar _icons = require(\'@dynamic/icons\');\n\n function Counter() {\n  const mod = _host.useMod.call(void 0, );\n  const [count, setCount] = _host.useModState.call(void 0, "count", 0);\n  return (\n    _jsxruntime.jsxs.call(void 0, _button.Button, { onClick: () => setCount((value) => value + 1), children: [\n      _jsxruntime.jsx.call(void 0, _icons.Activity, { \'aria-hidden\': true,} )\n      , mod.id, " " , count\n    ]})\n  );\n} exports.Counter = Counter;\n';
    await using harness = await mountModForTest({
      id: "counter",
      contributes: [{ kind: "slot", slot: "sidebar.footer", export: "Counter" }],
      files: {
        "mod.tsx": compiledModule(cjs, { modId: "counter", revision: 1, path: "mod.tsx" }),
      },
    });

    const button = page.getByRole("button", { name: "counter 0" });
    await expect.element(button).toBeVisible();
    await userEvent.click(button);
    await expect.element(page.getByRole("button", { name: "counter 1" })).toBeVisible();
    expect(harness.storage.get("counter")?.get("count")).toBe(1);
    expect((await harness.mounted("counter")).contributions[0]).toMatchObject({ mounted: true });
  });

  it("lets decorators wrap items and holds a leaving item until its motion calls onLeft", async () => {
    const events: Array<[DynamicItemPhase, string]> = [];
    let latest: DynamicItem | null = null;
    using _lifecycle = {
      [Symbol.dispose]: subscribeItemLifecycle(({ type, item }) => {
        events.push([type, item.key]);
        latest = item;
      }),
    };
    using _decorator = {
      [Symbol.dispose]: registerItemDecorator({
        animatesLeaving: true,
        wrap: (item, children) => (
          <div data-testid="chrome" data-phase={item.phase}>
            {children}
          </div>
        ),
      }),
    };
    await using harness = await mountModForTest([]);

    await harness.setMods([BADGE]);
    const chrome = page.getByTestId("chrome");
    await expect.element(chrome).toHaveAttribute("data-phase", "entering");
    expect(events).toEqual([["entering", "pulse:slot:sidebar.top:Badge"]]);

    latest!.onSettled();
    await expect.element(chrome).toHaveAttribute("data-phase", "settled");

    await harness.setMods([]);
    await expect.element(chrome).toHaveAttribute("data-phase", "leaving");
    await expect.element(page.getByText("Pulse")).toBeVisible();
    expect(events.map(([type]) => type)).toEqual(["entering", "settled", "leaving"]);

    latest!.onLeft();
    await expect.element(page.getByText("Pulse")).not.toBeInTheDocument();
  });

  it("renders panels and palette commands, and a blocked capability fails only the call", async () => {
    await using harness = await mountModForTest(
      mod(
        "tools",
        [
          { kind: "panel", id: "board", title: "Board", export: "Board" },
          { kind: "command", id: "mark", title: "Mark the page", export: "mark" },
          { kind: "command", id: "leave", title: "Go home", export: "leave" },
        ],
        `exports.Board = () => React.createElement("p", null, "Board");
exports.mark = () => { document.body.dataset.marked = "yes"; };
exports.leave = (host) => host.actions.navigate("/");`,
      ),
      { policies: { capabilities: { navigate: "block" }, mods: {} } },
    );
    const mounted = await harness.mounted("tools");
    expect(mounted.contributions[0]).toMatchObject({ key: "panel:board:Board", mounted: true });
    await expect.element(page.getByTestId("panel:tools/board").getByText("Board")).toBeVisible();

    const palette = page.getByTestId("dynamic-test-palette");
    await userEvent.click(palette.getByRole("button", { name: "Mark the page" }));
    await vi.waitFor(() => expect(document.body.dataset.marked).toBe("yes"));
    delete document.body.dataset.marked;

    await userEvent.click(palette.getByRole("button", { name: "Go home" }));
    await vi.waitFor(() =>
      expect(harness.errors("tools")[0]).toMatchObject({
        phase: "event",
        message: "navigate is blocked for this mod in Settings, Dynamic, Permissions.",
        contributionKey: "command:leave:leave",
      }),
    );

    await harness.setMods([]);
    expect(harness.registry.get(surfacesAtom)).toMatchObject({ panels: [], commands: [] });
    await expect.element(palette.getByRole("button", { name: "Go home" })).not.toBeInTheDocument();
  });
});
