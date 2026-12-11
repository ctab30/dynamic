import { useAtomValue } from "@effect/atom-react";
import { useGT } from "gt-react";
import { Atom } from "effect/reactivity";
import { LayersIcon } from "lucide-react";

import {
  ADDON_ICON_CLASS,
  type CommandPaletteActionItem,
  type CommandPaletteSubmenuItem,
  ITEM_ICON_CLASS,
} from "../../components/CommandPalette.logic";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { liveIndexAtom } from "../store";
import { orderViews, summarizeDraft } from "./logic";
import { DYNAMIC_VIEWS_PATH, useDynamicNavigate } from "./navigation";
import { SwitchViewDialog, type SwitchViewTarget } from "./SwitchViewDialog";
import { useDynamicActions } from "./useDynamicActions";

/** A switch the palette asked for while changes were unsaved; the overlay asks what to do. */
const viewSwitchRequestAtom = Atom.make<SwitchViewTarget | null>(null).pipe(
  Atom.keepAlive,
  Atom.withLabel("dynamic-view-switch-request"),
);

/** Mounted in the overlay, so a switch started outside the Views page can still ask first. */
export function ViewSwitchHost() {
  const target = useAtomValue(viewSwitchRequestAtom);
  return (
    <SwitchViewDialog
      target={target}
      onClose={() => appAtomRegistry.set(viewSwitchRequestAtom, null)}
    />
  );
}

/**
 * Palette rows for views (ENGINE_SPEC §11): "Open views", and "Switch view..." with one row per
 * view. With unsaved changes a switch asks to save or discard them first.
 */
export function useDynamicViewPaletteItems(): ReadonlyArray<
  CommandPaletteActionItem | CommandPaletteSubmenuItem
> {
  const gt = useGT();
  const index = useAtomValue(liveIndexAtom);
  const actions = useDynamicActions();
  const navigate = useDynamicNavigate();
  if (index === null) return [];
  const { count } = summarizeDraft(index);
  const openViews: CommandPaletteActionItem = {
    kind: "action",
    value: "action:dynamic:open-views",
    searchTerms: ["views", "layouts", "mods", "dynamic", "original"],
    title: gt({ context: "dynamic ui views, command palette" })`Open views`,
    icon: <LayersIcon className={ITEM_ICON_CLASS} />,
    run: async () => navigate(DYNAMIC_VIEWS_PATH),
  };
  const viewItems = orderViews(index.views).map((view): CommandPaletteActionItem => ({
    kind: "action",
    value: `action:dynamic:switch-view:${view.id}`,
    searchTerms: [view.name],
    title: view.name,
    ...(view.id === index.activeViewId
      ? {
          description: gt({ context: "dynamic ui views, the view in use" })`Active`,
          disabled: true,
        }
      : {}),
    icon: <LayersIcon className={ITEM_ICON_CLASS} />,
    run: async () => {
      if (count > 0) {
        appAtomRegistry.set(viewSwitchRequestAtom, { viewId: view.id, name: view.name });
        return;
      }
      await actions.switchView(view.id);
    },
  }));
  const switchView: CommandPaletteSubmenuItem = {
    kind: "submenu",
    value: "action:dynamic:switch-view",
    searchTerms: ["switch view", "views", "layout", "apply view", "original"],
    title: gt({ context: "dynamic ui views, command palette submenu" })`Switch view...`,
    icon: <LayersIcon className={ITEM_ICON_CLASS} />,
    addonIcon: <LayersIcon className={ADDON_ICON_CLASS} />,
    groups: [
      {
        value: "dynamic-views",
        label: gt({ context: "dynamic ui views, command palette group" })`Views`,
        items: viewItems,
      },
    ],
  };
  return actions.canWrite ? [openViews, switchView] : [openViews];
}
