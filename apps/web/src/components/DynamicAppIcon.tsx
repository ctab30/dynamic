// The app icon's small variant (docs/dynamic/design/native-mockup.html, appicon-*-s): a Mac
// window with one accent pane landing in it, drawn without the large icon's lensing and shadows.
import darkIconUrl from "../../../../assets/prod/dynamic-app-icon-small-dark.svg";
import lightIconUrl from "../../../../assets/prod/dynamic-app-icon-small-light.svg";
import { cn } from "~/lib/utils";

/** Dynamic's app icon at UI sizes, following the light or dark appearance. */
export function DynamicAppIcon(props: { readonly className?: string }) {
  return (
    <>
      <img src={lightIconUrl} alt="" className={cn("shrink-0 dark:hidden", props.className)} />
      <img
        src={darkIconUrl}
        alt=""
        className={cn("hidden shrink-0 dark:inline", props.className)}
      />
    </>
  );
}
