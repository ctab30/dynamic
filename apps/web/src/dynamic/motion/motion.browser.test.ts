import { describe, expect, it, vi } from "vite-plus/test";

import { emerge, melt } from "./motion";
import { type DynamicMotionSetting, writeDynamicMotionSetting } from "./preference";
import { DYNAMIC_DURATION } from "./tokens";

/** An item in the page with the motion setting applied; disposing removes both. */
function mountItem(setting: DynamicMotionSetting) {
  writeDynamicMotionSetting(setting);
  const element = document.createElement("div");
  element.style.width = "240px";
  element.style.height = "40px";
  element.textContent = "Pulse";
  document.body.append(element);
  const animate = vi.spyOn(element, "animate");
  return {
    element,
    animate,
    [Symbol.dispose]() {
      animate.mockRestore();
      element.remove();
      writeDynamicMotionSetting("on");
    },
  };
}

describe("item motion", () => {
  it("only fades for 150 ms when motion is reduced, and leaves the item as it found it", async () => {
    using item = mountItem("reduced");

    await emerge(item.element);

    expect(item.animate).toHaveBeenCalledTimes(1);
    const [keyframes, options] = item.animate.mock.calls[0]!;
    expect(keyframes).toEqual([{ opacity: 0 }, { opacity: 1 }]);
    expect(options).toMatchObject({ duration: DYNAMIC_DURATION.fade });
    expect(item.element.hasAttribute("data-dynamic-emerging")).toBe(false);
    expect(item.element.style.willChange).toBe("");
    expect(item.element.style.position).toBe("");
  });

  it("plays nothing when motion is off", async () => {
    using item = mountItem("off");

    await emerge(item.element);
    await melt(item.element);

    expect(item.animate).not.toHaveBeenCalled();
  });

  it("jumps a running emerge to its end when the user presses a key", async () => {
    using item = mountItem("on");

    const done = emerge(item.element);
    expect(item.element.getAttribute("data-dynamic-emerging")).toBe("glass");
    const glassTracks = item.animate.mock.calls.filter(
      ([, options]) => typeof options === "object" && "pseudoElement" in options,
    );
    expect(glassTracks).toHaveLength(1);
    const running = item.element.getAnimations({ subtree: true });
    expect(running.length).toBeGreaterThan(0);

    window.dispatchEvent(new KeyboardEvent("keydown", { key: "a" }));

    expect(running.every((animation) => animation.playState === "finished")).toBe(true);
    await done;
    expect(item.element.hasAttribute("data-dynamic-emerging")).toBe(false);
  });
});
