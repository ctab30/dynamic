import { useAtomValue } from "@effect/atom-react";
import { useGT } from "gt-react";
import { LayersIcon } from "lucide-react";

import { SharedTooltipTrigger } from "../../components/ui/shared-tooltip";
import { SidebarMenuButton, SidebarMenuItem, useSidebarMobile } from "../../components/ui/sidebar";
import { liveIndexAtom } from "../store";
import { summarizeDraft } from "./logic";
import { DYNAMIC_VIEWS_PATH, useDynamicNavigate } from "./navigation";

/**
 * The sidebar's Views entry, placed by the `sidebar.nav` slot. Unsaved changes add the accent
 * dot; the count is in its name and tooltip, since the sidebar shows no numbers.
 */
export function ViewsNavItem() {
  const gt = useGT();
  const navigate = useDynamicNavigate();
  const { isMobile, setOpenMobile } = useSidebarMobile();
  const { count } = summarizeDraft(useAtomValue(liveIndexAtom));
  const label =
    count > 0
      ? gt({
          context: "dynamic ui views, sidebar item with unsaved changes",
        })`Views, ${{ count }} unsaved`
      : gt({ context: "dynamic ui views, sidebar item" })`Views`;
  return (
    <SidebarMenuItem className="shrink-0">
      <SharedTooltipTrigger
        label={label}
        render={
          <SidebarMenuButton
            aria-label={label}
            size="icon"
            className="relative"
            data-dynamic-views-nav=""
            onClick={() => {
              if (isMobile) setOpenMobile(false);
              navigate(DYNAMIC_VIEWS_PATH);
            }}
          >
            <LayersIcon />
            {count > 0 ? (
              <span
                aria-hidden
                data-slot="dynamic-views-unsaved-dot"
                className="pointer-events-none absolute top-1 right-1 size-1.5 rounded-full bg-primary"
              />
            ) : null}
          </SidebarMenuButton>
        }
      />
    </SidebarMenuItem>
  );
}
