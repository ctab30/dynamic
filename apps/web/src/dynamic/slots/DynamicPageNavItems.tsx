import { useAtomValue } from "@effect/atom-react";
import { useNavigate } from "@tanstack/react-router";
import { PuzzleIcon } from "lucide-react";

import { SharedTooltipTrigger } from "../../components/ui/shared-tooltip";
import { SidebarMenuButton, SidebarMenuItem, useSidebarMobile } from "../../components/ui/sidebar";
import { surfacesAtom } from "../store";

/**
 * Sidebar entries for mod pages declared with `nav: "sidebar"` (docs/dynamic/ENGINE_SPEC.md §6.1),
 * placed beside the `sidebar.nav` slot. Renders nothing until a loaded mod declares one.
 */
export function DynamicPageNavItems() {
  const navigate = useNavigate();
  const { isMobile, setOpenMobile } = useSidebarMobile();
  const { pages } = useAtomValue(surfacesAtom);
  return pages
    .filter((page) => page.nav === "sidebar")
    .map((page) => {
      const Icon = page.Icon ?? PuzzleIcon;
      return (
        <SidebarMenuItem key={page.key} className="shrink-0" data-dynamic-page-nav={page.key}>
          <SharedTooltipTrigger
            label={page.title}
            render={
              <SidebarMenuButton
                aria-label={page.title}
                size="icon"
                onClick={() => {
                  if (isMobile) setOpenMobile(false);
                  void navigate({
                    to: "/m/$modId/$",
                    params: { modId: page.modId, _splat: page.pageId },
                  });
                }}
              >
                <Icon />
              </SidebarMenuButton>
            }
          />
        </SidebarMenuItem>
      );
    });
}
