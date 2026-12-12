import { useAtomValue } from "@effect/atom-react";
import { useGT } from "gt-react";
import { ListChecksIcon, PowerIcon, PowerOffIcon, PuzzleIcon } from "lucide-react";
import { createElement } from "react";

import {
  ITEM_ICON_CLASS,
  type CommandPaletteActionItem,
} from "../../components/CommandPalette.logic";
import { enterDynamicSafeMode, exitDynamicSafeMode } from "../startDynamicUi";
import { requestDynamicWalkthrough } from "../walkthrough/logic";
import { liveIndexAtom, safeModeAtom, surfacesAtom } from "../store";

/**
 * Palette rows for mod commands and the session safe-mode switch, spread into the palette's
 * action items (docs/dynamic/ENGINE_SPEC.md §6.1, §9.5).
 */
export function useDynamicPaletteItems(): ReadonlyArray<CommandPaletteActionItem> {
  const gt = useGT();
  const { commands } = useAtomValue(surfacesAtom);
  const safeMode = useAtomValue(safeModeAtom);
  const index = useAtomValue(liveIndexAtom);
  const items: CommandPaletteActionItem[] = [
    {
      kind: "action",
      value: "action:dynamic:walkthrough",
      searchTerms: ["dynamic", "walkthrough", "tour", "to-do", "todo"],
      title: gt`Start Dynamic Walkthrough`,
      icon: createElement(ListChecksIcon, { className: ITEM_ICON_CLASS }),
      run: async () => requestDynamicWalkthrough(),
    },
    ...commands.map((command): CommandPaletteActionItem => ({
      kind: "action",
      value: `action:dynamic:${command.key}`,
      searchTerms: [command.title, command.modName, ...command.keywords],
      title: command.title,
      description: command.modName,
      icon: createElement(PuzzleIcon, { className: ITEM_ICON_CLASS }),
      run: command.run,
    })),
  ];
  if (safeMode.active) {
    items.push({
      kind: "action",
      value: "action:dynamic:safe-mode-off",
      searchTerms: ["mods", "safe mode", "turn on", "dynamic"],
      title: gt`Turn mods back on`,
      icon: createElement(PowerIcon, { className: ITEM_ICON_CLASS }),
      run: async () => exitDynamicSafeMode(),
    });
  } else if ((index?.live.length ?? 0) > 0) {
    items.push({
      kind: "action",
      value: "action:dynamic:safe-mode-on",
      searchTerms: ["mods", "safe mode", "turn off", "disable", "dynamic"],
      title: gt`Turn off mods for this session`,
      icon: createElement(PowerOffIcon, { className: ITEM_ICON_CLASS }),
      run: async () => enterDynamicSafeMode("user"),
    });
  }
  return items;
}
