import { DEFAULT_UNIFIED_SETTINGS } from "@t3tools/contracts/settings";
import { useGT } from "gt-react";

import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { Switch } from "../ui/switch";
import { SettingResetButton, SettingsRow } from "./settingsLayout";
import { useSearchableSetting } from "./settingsSearch";
import { useScopedSettings, useUpdateScopedSettings } from "./useScopedSettings";

type SidebarStyle = "projects" | "inbox";

/** Projects groups threads under their project, as Finder does; Inbox is one list with a Working section. */
export function SidebarStyleRow() {
  const searchableSetting = useSearchableSetting();
  const settings = useScopedSettings();
  const updateSettings = useUpdateScopedSettings();
  const gt = useGT();
  const style: SidebarStyle = settings.boringSidebarEnabled ? "projects" : "inbox";
  const labels: Record<SidebarStyle, string> = {
    projects: gt({ context: "sidebar style: threads grouped by project" })`Projects`,
    inbox: gt({ context: "sidebar style: one list of threads" })`Inbox`,
  };
  return (
    <SettingsRow
      {...searchableSetting("boring-sidebar")}
      devicePreference
      description={gt`Projects groups threads under each project. Inbox lists every thread together, with a Working section.`}
      resetAction={
        settings.boringSidebarEnabled !== DEFAULT_UNIFIED_SETTINGS.boringSidebarEnabled ? (
          <SettingResetButton
            ariaLabel={gt`Reset sidebar style to default`}
            onClick={() =>
              updateSettings({
                boringSidebarEnabled: DEFAULT_UNIFIED_SETTINGS.boringSidebarEnabled,
              })
            }
          />
        ) : null
      }
      control={
        <Select
          value={style}
          onValueChange={(value) => updateSettings({ boringSidebarEnabled: value === "projects" })}
        >
          <SelectTrigger size="sm" className="w-full sm:w-44" aria-label={gt`Sidebar style`}>
            <SelectValue>{labels[style]}</SelectValue>
          </SelectTrigger>
          <SelectPopup align="end" alignItemWithTrigger={false}>
            {(["projects", "inbox"] as const).map((value) => (
              <SelectItem hideIndicator key={value} value={value}>
                {labels[value]}
              </SelectItem>
            ))}
          </SelectPopup>
        </Select>
      }
    >
      {settings.boringSidebarEnabled ? (
        <div className="mt-2 mb-2 ps-3">
          <SidebarTwoLineRowsRow />
        </div>
      ) : null}
    </SettingsRow>
  );
}

function SidebarTwoLineRowsRow() {
  const searchableSetting = useSearchableSetting();
  const settings = useScopedSettings();
  const updateSettings = useUpdateScopedSettings();
  const gt = useGT();
  return (
    <SettingsRow
      {...searchableSetting("boring-sidebar-multiline")}
      devicePreference
      className="px-0 py-2 sm:px-0"
      description={gt`Show project threads on two lines: the title, then the items you place on the sidebar thread card in Appearance.`}
      control={
        <Switch
          checked={settings.boringSidebarMultilineRows}
          onCheckedChange={(checked) =>
            updateSettings({ boringSidebarMultilineRows: Boolean(checked) })
          }
          aria-label={gt`Two-line project rows`}
        />
      }
    />
  );
}
