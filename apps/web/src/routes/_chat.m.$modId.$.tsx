import { useAtomValue } from "@effect/atom-react";
import { createFileRoute } from "@tanstack/react-router";

import { SidebarInset } from "../components/ui/sidebar";
import { WorkspacePageHeader } from "../components/WorkspacePageHeader";
import { DynamicModPage } from "../dynamic/slots/DynamicModPage";
import { surfacesAtom } from "../dynamic/store";
import { isElectron } from "../env";
import { workspaceAreaProps } from "../lib/workspaceFocus";

/** A mod's page (docs/dynamic/ENGINE_SPEC.md §6.1): `/m/<modId>/<pageId>/<rest>`. */
function ModPageRouteView() {
  const { modId, _splat: path = "" } = Route.useParams();
  const pageId = path.split("/").find(Boolean) ?? "";
  const { pages } = useAtomValue(surfacesAtom);
  const title = pages.find((page) => page.modId === modId && page.pageId === pageId)?.title;
  return (
    <SidebarInset
      {...workspaceAreaProps("mod-page", 1, title)}
      className="h-dvh min-h-0 overflow-hidden overscroll-y-none"
    >
      <WorkspacePageHeader electron={isElectron} className="border-b">
        <h1 className="min-w-0 truncate text-sm font-medium">{title}</h1>
      </WorkspacePageHeader>
      <DynamicModPage modId={modId} path={path} />
    </SidebarInset>
  );
}

export const Route = createFileRoute("/_chat/m/$modId/$")({
  component: ModPageRouteView,
});
