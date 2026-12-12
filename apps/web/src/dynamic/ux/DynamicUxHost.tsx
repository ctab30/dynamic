import { DynamicWalkthrough } from "../walkthrough/Walkthrough";
import { PendingBar } from "./PendingBar";
import { SafeModeBanner } from "./SafeModeBanner";
import { ViewSwitchHost } from "./ViewPalette";

/**
 * The UX layer for `app.overlay`, beside WP-C's `<DynamicHost/>`: the pending bar on pages without
 * a composer (it yields to a composer-attached bar), the safe-mode banner, and the dialog a view
 * switch from the palette opens when changes are unsaved.
 */
export function DynamicUxOverlay() {
  return (
    <>
      <PendingBar placement="overlay" />
      <SafeModeBanner />
      <ViewSwitchHost />
      <DynamicWalkthrough />
    </>
  );
}

/** The pending bar for the `composer.above` slot, attached to the composer's top edge. */
export function DynamicComposerPendingBar() {
  return <PendingBar placement="composer" />;
}
