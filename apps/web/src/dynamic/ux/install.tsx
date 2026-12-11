import { flushSync } from "react-dom";

import { Emerge } from "../motion/Emerge";
import { emerge, melt, restyle, sceneChange, wave } from "../motion/motion";
import { DynamicUxOverlay } from "./DynamicUxHost";
import {
  type DynamicSwapTransition,
  registerDynamicHostLayer,
  registerDynamicMotion,
  registerItemDecorator,
  registerSwapTransition,
} from "./engine";
import { itemChromeDecorator } from "./ItemChrome";

/**
 * Registry writes that restyle the page run inside one crossfade: a view switch as a scene change,
 * everything else as a restyle. The browser snapshots right after the swap, so it flushes.
 */
const swapTransition: DynamicSwapTransition = (swap, kind) => {
  const flushed = () => flushSync(swap);
  return kind === "scene" ? sceneChange(flushed) : restyle(flushed);
};

/**
 * Plugs WP-E into WP-C's extension points: chrome and motion on every mod item, `@dynamic/host`'s
 * `motion` and `<Emerge>`, crossfaded restyles, and the pending bar and safe-mode banner over the
 * app. Call once at startup; returns the uninstaller.
 */
export function installDynamicUx(): () => void {
  const uninstall = [
    registerItemDecorator(itemChromeDecorator),
    registerDynamicMotion({ emerge, melt, wave, Emerge }),
    registerSwapTransition(swapTransition),
    registerDynamicHostLayer(DynamicUxOverlay),
  ];
  return () => {
    for (const stop of uninstall) stop();
  };
}
