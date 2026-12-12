import { useAtomValue } from "@effect/atom-react";
import { Navigate } from "@tanstack/react-router";
import { T } from "gt-react";

import { Empty, EmptyHeader, EmptyTitle } from "../../components/ui/empty";
import { ModItem } from "../runtime/ModItem";
import { liveIndexAtom, modRuntimeAtom, safeModeAtom, surfacesAtom } from "../store";

/**
 * A mod page at `/m/<modId>/<pageId>/<rest>` (docs/dynamic/ENGINE_SPEC.md §6.1). Navigates home
 * when the mod or page is gone; renders nothing while the mod is still loading.
 */
export function DynamicModPage({ modId, path }: { readonly modId: string; readonly path: string }) {
  const index = useAtomValue(liveIndexAtom);
  const safeMode = useAtomValue(safeModeAtom);
  const { pages } = useAtomValue(surfacesAtom);
  const runtime = useAtomValue(modRuntimeAtom(modId));
  const [pageId = "", ...rest] = path.split("/").filter(Boolean);
  const entry = pages.find((page) => page.modId === modId && page.pageId === pageId) ?? null;
  if (entry !== null) {
    return (
      <div
        className="flex min-h-0 min-w-0 flex-1 flex-col overflow-auto"
        data-dynamic-page={entry.key}
        data-dynamic-page-id={pageId}
      >
        <ModItem entry={entry} props={{ pageId, path: rest.join("/") }} />
      </div>
    );
  }
  if (safeMode.active) {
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
  if (index === null) return null;
  const loadable = runtime.load !== "failed" && runtime.load !== "blocked";
  const declared =
    index.modsEnabled && loadable
      ? index.live.some(
          (mod) =>
            mod.id === modId &&
            mod.status !== "quarantined" &&
            mod.contributes.some((c) => c.kind === "page" && c.id === pageId),
        )
      : false;
  // Declared but not loaded yet: wait for the registry instead of bouncing home.
  if (declared) return null;
  return <Navigate to="/" replace />;
}

/** The `settings` contributions of one mod, for its detail page. */
export function DynamicModSettings({ modId }: { readonly modId: string }) {
  const { settings } = useAtomValue(surfacesAtom);
  const entries = settings.filter((entry) => entry.modId === modId);
  if (entries.length === 0) return null;
  return entries.map((entry) => <ModItem key={entry.key} entry={entry} props={{ modId }} />);
}
