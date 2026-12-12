import { describe, expect, it } from "vite-plus/test";

import { detectLayoutWarnings, readLayoutMap } from "./layout";

function mount(html: string) {
  const root = document.createElement("div");
  root.innerHTML = html;
  document.body.append(root);
  return {
    root,
    [Symbol.dispose]() {
      root.remove();
    },
  };
}

describe("live layout map", () => {
  it("measures a mounted slot and reports catalog slots that are absent", () => {
    using _page = mount(`
      <aside data-sidebar="sidebar" style="position:absolute;left:0;top:0;width:240px;height:640px;display:flex;flex-direction:column">
        <div data-dynamic-slot="sidebar.footer" style="display:flex;flex-direction:column;width:240px;height:96px">
          <div data-dynamic-mod="walkthrough-todos" data-dynamic-item="slot:sidebar.footer:TodoList" style="width:220px;height:80px">list</div>
        </div>
      </aside>
      <div data-dynamic-slot="app.overlay" style="display:contents"></div>
    `);

    const map = readLayoutMap(document, "/");
    const footer = map.regions.find((region) => region.id === "sidebar.footer");
    const overlay = map.regions.find((region) => region.id === "app.overlay");
    const sidebar = map.regions.find((region) => region.id === "sidebar");

    expect(map.route).toBe("/");
    expect(footer).toMatchObject({
      kind: "slot",
      mounted: true,
      visible: true,
      flow: "column",
    });
    expect(footer?.rect?.width).toBeGreaterThan(0);
    expect(footer?.rect?.height).toBeGreaterThan(0);
    expect(footer?.available?.width).toBeGreaterThan(0);
    expect(footer?.occupants.map((occupant) => occupant.modId)).toEqual(["walkthrough-todos"]);
    expect(overlay).toMatchObject({
      kind: "slot",
      mounted: true,
      visible: false,
      occupants: [],
    });
    expect(overlay?.rect).toBeUndefined();
    expect(sidebar).toMatchObject({ kind: "landmark", mounted: true, visible: true });

    const clean = detectLayoutWarnings(document, "walkthrough-todos");
    expect(clean.collisions).toEqual([]);
  });

  it("flags a fixed overlay that covers the sidebar and a flow mod that does not", () => {
    using _page = mount(`
      <aside data-sidebar="sidebar" style="position:absolute;left:0;top:0;width:240px;height:400px"></aside>
      <div data-dynamic-slot="app.overlay" style="display:contents">
        <div data-dynamic-mod="cover-all" data-dynamic-item="slot:app.overlay:Cover" style="display:contents">
          <div data-slot="dynamic-item" style="position:relative;overflow:clip;width:0;height:0">
            <div style="position:fixed;left:0;top:0;width:240px;height:200px">cover</div>
          </div>
        </div>
      </div>
      <div data-dynamic-slot="sidebar.footer" style="position:absolute;left:0;top:420px;display:flex;flex-direction:column;width:240px;height:80px">
        <div data-dynamic-mod="footer-card" style="position:relative;width:240px;height:72px">
          card
          <div data-slot="dynamic-item-overlay" style="position:fixed;left:0;top:0;width:220px;height:160px"></div>
        </div>
      </div>
    `);

    const overlap = detectLayoutWarnings(document, "cover-all");
    expect(
      overlap.collisions.some(
        (warning) => warning.target === "sidebar" && warning.kind === "overlap",
      ),
    ).toBe(true);
    expect(overlap.collisions[0]?.overlap?.area).toBeGreaterThan(64);
    expect(overlap.collisions[0]?.suggestion).toContain("sidebar.footer");
    expect(overlap.layoutWarnings.some((warning) => warning.kind === "clipped")).toBe(false);

    const flow = detectLayoutWarnings(document, "footer-card");
    expect(flow.collisions.filter((warning) => warning.target === "sidebar")).toEqual([]);
  });

  it("flags position fixed inside a flow slot and content clipped by its container", () => {
    using _page = mount(`
      <div data-dynamic-slot="chat.banner" style="position:absolute;left:0;top:0;display:flex;width:180px;height:40px;overflow:hidden">
        <div data-dynamic-mod="banner-fixed" style="position:fixed;left:0;top:0;width:180px;height:36px">fixed</div>
      </div>
      <div style="position:absolute;left:0;top:80px;width:100px;height:30px;overflow:hidden">
        <div data-dynamic-mod="too-tall" style="width:100px;height:160px">tall</div>
      </div>
    `);

    const fixed = detectLayoutWarnings(document, "banner-fixed");
    expect(fixed.layoutWarnings.some((warning) => warning.kind === "fixed-in-flow")).toBe(true);

    const clipped = detectLayoutWarnings(document, "too-tall");
    expect(clipped.layoutWarnings.some((warning) => warning.kind === "clipped")).toBe(true);
    expect(clipped.collisions).toEqual([]);
  });
});
