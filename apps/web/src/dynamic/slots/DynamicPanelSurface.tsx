import { useAtomValue } from "@effect/atom-react";
import { T } from "gt-react";
import { PuzzleIcon } from "lucide-react";

import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "../../components/ui/empty";
import { ModItem } from "../runtime/ModItem";
import {
  liveIndexAtom,
  modRuntimeAtom,
  safeModeAtom,
  surfacesAtom,
  type DynamicPanelEntry,
} from "../store";

function usePanelEntry(modId: string, panelId: string): DynamicPanelEntry | null {
  const { panels } = useAtomValue(surfacesAtom);
  return panels.find((entry) => entry.modId === modId && entry.panelId === panelId) ?? null;
}

/**
 * The content of a right-panel surface of kind `dynamic` (docs/dynamic/ENGINE_SPEC.md §6.1). A
 * persisted surface whose mod is gone shows an empty state instead of failing.
 */
export function DynamicPanelSurface({
  modId,
  panelId,
}: {
  readonly modId: string;
  readonly panelId: string;
}) {
  const entry = usePanelEntry(modId, panelId);
  const safeMode = useAtomValue(safeModeAtom);
  const index = useAtomValue(liveIndexAtom);
  const runtime = useAtomValue(modRuntimeAtom(modId));
  if (entry === null && safeMode.active) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>
            <T>Mods are off for this session</T>
          </EmptyTitle>
        </EmptyHeader>
      </Empty>
    );
  }
  // Declared by a live mod that is still loading: wait instead of calling it removed.
  const declared =
    index?.modsEnabled === true &&
    runtime.load !== "failed" &&
    runtime.load !== "blocked" &&
    index.live.some(
      (mod) =>
        mod.id === modId &&
        mod.status !== "quarantined" &&
        mod.contributes.some((c) => c.kind === "panel" && c.id === panelId),
    );
  if (entry === null && declared) return null;
  if (entry === null) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>
            <T>This panel's mod was removed</T>
          </EmptyTitle>
          <EmptyDescription>
            <T>Close this tab, or add the mod again from the Mods page.</T>
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  return (
    <div
      className="flex min-h-0 min-w-0 flex-1 flex-col overflow-auto"
      data-dynamic-panel={entry.key}
      data-dynamic-panel-id={panelId}
    >
      <ModItem entry={entry} props={{ panelId }} />
    </div>
  );
}

/**
 * The panel's title for its tab (WP-D); null while the mod is not loaded.
 * @public
 */
export function useDynamicPanelTitle(modId: string, panelId: string): string | null {
  return usePanelEntry(modId, panelId)?.title ?? null;
}

/**
 * The panel's icon for its tab (WP-D): the mod's lucide icon, or a puzzle piece.
 * @public
 */
export function DynamicPanelIcon({
  modId,
  panelId,
  className,
}: {
  readonly modId: string;
  readonly panelId: string;
  readonly className?: string;
}) {
  const Icon = usePanelEntry(modId, panelId)?.Icon ?? PuzzleIcon;
  return <Icon {...(className === undefined ? {} : { className })} />;
}
