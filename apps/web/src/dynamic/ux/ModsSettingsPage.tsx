import { useAtomValue } from "@effect/atom-react";
import type { DynamicLibraryMod, DynamicUiIndex } from "@t3tools/contracts";
import { useLocation } from "@tanstack/react-router";
import { T, useGT, useMessages } from "gt-react";
import { ChevronRightIcon } from "lucide-react";

import { SettingsPageContainer, SettingsSection } from "../../components/settings/settingsLayout";
import { DynamicStatusGlyph } from "../../components/ui/dynamic-status-glyph";
import { MOD_STATUS_LABELS } from "./copy";
import { DynamicSuppress } from "../slots/DynamicSuppress";
import { liveIndexAtom } from "../store";
import { ImportButton } from "./ImportButton";
import { type LibraryModStatus, libraryModStatus } from "./logic";
import { ModDetail } from "./ModDetail";
import { modDetailHref, readSelectedModId, useDynamicNavigate } from "./navigation";
import { useDynamicActions } from "./useDynamicActions";

const STATUS_ORDER: ReadonlyArray<LibraryModStatus> = [
  "errored",
  "quarantined",
  "pending",
  "kept",
  "live",
  "saved",
  "disabled",
];

function sortMods(mods: ReadonlyArray<DynamicLibraryMod>, index: DynamicUiIndex) {
  return mods
    .map((mod) => ({ mod, status: libraryModStatus(mod, index) }))
    .sort(
      (a, b) =>
        STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) ||
        a.mod.name.localeCompare(b.mod.name),
    );
}

function ModRow({
  mod,
  status,
  index,
}: {
  readonly mod: DynamicLibraryMod;
  readonly status: LibraryModStatus;
  readonly index: DynamicUiIndex;
}) {
  const gt = useGT();
  const m = useMessages();
  const navigate = useDynamicNavigate();
  const viewNames = mod.inViews
    .map((viewId) => index.views.find((view) => view.id === viewId)?.name)
    .filter((name): name is string => name !== undefined);
  const statusLabel = m(MOD_STATUS_LABELS[status]);
  return (
    <button
      type="button"
      data-dynamic-mod-row={mod.id}
      onClick={() => navigate(modDetailHref(mod.id))}
      className="flex w-full items-center gap-3 px-3 py-3 text-left hover:bg-accent/40 focus-visible:bg-accent/40 focus-visible:outline-none sm:px-4"
    >
      <DynamicStatusGlyph kind={status} label={statusLabel} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm">{mod.name}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {viewNames.length > 0
            ? gt({
                context: "dynamic ui mods list, status then the views a mod is in",
              })`${{ status: statusLabel }}, in ${{ views: viewNames.join(", ") }}`
            : statusLabel}
        </span>
      </span>
      <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
    </button>
  );
}

/**
 * Settings, Mods: every mod in the library and its state; `?mod=<id>` opens its detail. The
 * manager renders stock (ENGINE_SPEC §9.8), so a broken mod cannot hide the way out.
 */
export function ModsSettingsPage() {
  return (
    <DynamicSuppress>
      <ModsSettingsContent />
    </DynamicSuppress>
  );
}

function ModsSettingsContent() {
  const gt = useGT();
  const searchStr = useLocation({ select: (location) => location.searchStr });
  const index = useAtomValue(liveIndexAtom);
  const actions = useDynamicActions();
  const selected = readSelectedModId(searchStr);
  if (selected !== null) return <ModDetail key={selected} modId={selected} />;
  const mods = index === null ? [] : sortMods(index.library, index);
  return (
    <SettingsPageContainer>
      <SettingsSection
        id="mods"
        title={gt`Mods`}
        description={gt`Each mod is one change to Dynamic's interface. Mods run with full access; these settings prevent accidents, they are not a sandbox.`}
        headerAction={<ImportButton disabled={!actions.canWrite} />}
      >
        {index === null ? (
          <p className="px-3 py-3 text-sm text-muted-foreground sm:px-4">
            <T>Mods load from this machine's own environment. Connect to it to manage them.</T>
          </p>
        ) : mods.length === 0 ? (
          <p className="px-3 py-3 text-sm text-muted-foreground sm:px-4">
            <T>No mods yet. Ask an agent in any chat to change the interface.</T>
          </p>
        ) : (
          mods.map(({ mod, status }) => (
            <ModRow key={mod.id} mod={mod} status={status} index={index} />
          ))
        )}
      </SettingsSection>
    </SettingsPageContainer>
  );
}
