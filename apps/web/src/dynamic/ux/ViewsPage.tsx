import { useAtomValue } from "@effect/atom-react";
import type { DynamicIndexView, DynamicUiIndex } from "@t3tools/contracts";
import { part, plural, T, useGT } from "gt-react";
import { CheckIcon, EllipsisIcon } from "lucide-react";
import { useState } from "react";

import { AppRouteModal, AppRouteModalClose } from "../../components/AppRouteModal";
import { Button } from "../../components/ui/button";
import { DynamicViewSchematic } from "../../components/ui/dynamic-view-schematic";
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "../../components/ui/menu";
import { ScrollArea } from "../../components/ui/scroll-area";
import { WorkspacePageContainer } from "../../components/WorkspacePageContainer";
import { requestDynamicWalkthrough } from "../walkthrough/logic";
import { DESCRIBE_VIEW_PROMPT, useAskAgent } from "./askAgent";
import { DynamicSuppress } from "../slots/DynamicSuppress";
import { liveIndexAtom } from "../store";
import { ImportButton } from "./ImportButton";
import {
  isOriginalView,
  orderViews,
  packageFileName,
  schematicRegions,
  summarizeDraft,
} from "./logic";
import { SaveViewDialog, type ViewNameDialogMode } from "./SaveViewDialog";
import { SwitchViewDialog, type SwitchViewTarget } from "./SwitchViewDialog";
import { downloadPackage, useDynamicActions } from "./useDynamicActions";

const SAVED_DATE_FORMAT = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });

/** What a view's mods touch, from the live mods we know the contributions of. */
function viewRegions(view: DynamicIndexView, index: DynamicUiIndex) {
  const modIds = new Set(
    index.library.filter((mod) => mod.inViews.includes(view.id)).map((mod) => mod.id),
  );
  return schematicRegions(
    index.live.filter((mod) => modIds.has(mod.id)).flatMap((mod) => mod.contributes),
  );
}

function ViewRow({
  view,
  index,
  onApply,
  onName,
}: {
  readonly view: DynamicIndexView;
  readonly index: DynamicUiIndex;
  readonly onApply: (view: DynamicIndexView) => void;
  readonly onName: (mode: ViewNameDialogMode) => void;
}) {
  const gt = useGT();
  const actions = useDynamicActions();
  const original = isOriginalView(view);
  const active = view.id === index.activeViewId;
  const disabled = !actions.canWrite;
  const date = SAVED_DATE_FORMAT.format(new Date(view.updatedAt));
  const count = view.modCount;
  const meta = original
    ? gt({ context: "dynamic ui views, the built-in view" })`Stock layout`
    : gt({ context: "dynamic ui views" })`${plural(
        { count },
        {
          one: part`${{ count }} change, saved ${{ date }}`,
          other: part`${{ count }} changes, saved ${{ date }}`,
        },
      )}`;

  const exportView = async () => {
    const result = await actions.exportView(view.id);
    if (result?.package) downloadPackage(packageFileName(result.package), result.package);
  };

  return (
    <li
      data-dynamic-view={view.id}
      aria-current={active ? "true" : undefined}
      className="flex min-h-14 items-center gap-4 rounded-lg px-2 py-2 hover:bg-accent/40"
    >
      <DynamicViewSchematic regions={original ? new Set() : viewRegions(view, index)} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-sm font-semibold">{view.name}</span>
          {active ? (
            <CheckIcon
              role="img"
              aria-label={gt({ context: "dynamic ui views" })`Active`}
              className="size-4 shrink-0 text-primary"
            />
          ) : null}
        </div>
        <div className="truncate text-xs text-muted-foreground">{meta}</div>
      </div>
      {active ? null : (
        <Button size="xs" variant="outline" disabled={disabled} onClick={() => onApply(view)}>
          {gt({ context: "dynamic ui views, button that switches to this view" })`Apply`}
        </Button>
      )}
      <Menu>
        <MenuTrigger
          render={
            <Button
              size="icon-xs"
              variant="ghost-muted"
              aria-label={gt({ context: "dynamic ui views" })`More for ${{ name: view.name }}`}
            />
          }
        >
          <EllipsisIcon aria-hidden />
        </MenuTrigger>
        <MenuPopup align="end">
          {original ? null : (
            <MenuItem
              disabled={disabled}
              onClick={() => onName({ kind: "rename", viewId: view.id, name: view.name })}
            >
              {gt({ context: "dynamic ui views, menu item" })`Rename…`}
            </MenuItem>
          )}
          <MenuItem
            disabled={disabled}
            onClick={() => onName({ kind: "duplicate", viewId: view.id, name: view.name })}
          >
            {gt({ context: "dynamic ui views, menu item" })`Duplicate…`}
          </MenuItem>
          {original ? null : (
            <>
              <MenuItem onClick={() => void exportView()}>
                {gt({ context: "dynamic ui views, menu item" })`Export`}
              </MenuItem>
              <MenuSeparator />
              <MenuItem
                variant="destructive"
                disabled={disabled || active}
                onClick={() => void actions.deleteView(view.id, view.name)}
              >
                {gt({ context: "dynamic ui views, menu item" })`Delete`}
              </MenuItem>
            </>
          )}
        </MenuPopup>
      </Menu>
    </li>
  );
}

/**
 * The library of saved views (ENGINE_SPEC §11). Original comes first and never changes. It renders
 * stock, so a broken mod cannot hide the way back to Original.
 */
export function ViewsPage() {
  const gt = useGT();
  const index = useAtomValue(liveIndexAtom);
  const actions = useDynamicActions();
  const askAgent = useAskAgent();
  const [nameDialog, setNameDialog] = useState<ViewNameDialogMode | null>(null);
  const [switchTarget, setSwitchTarget] = useState<SwitchViewTarget | null>(null);
  const summary = summarizeDraft(index);
  const views = index === null ? [] : orderViews(index.views);
  const userViews = views.filter((view) => !isOriginalView(view));

  const apply = (view: DynamicIndexView) => {
    if (summary.count > 0) {
      setSwitchTarget({ viewId: view.id, name: view.name });
      return;
    }
    void actions.switchView(view.id);
  };

  return (
    <AppRouteModal label={gt({ context: "dynamic ui views, page title" })`Views`}>
      <DynamicSuppress>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <header className="flex min-h-12 shrink-0 items-center gap-2 border-b ps-5 pe-2">
            <h1 className="min-w-0 flex-1 truncate text-sm font-semibold">
              {gt({ context: "dynamic ui views, page title" })`Views`}
            </h1>
            <Button size="xs" variant="ghost" onClick={() => requestDynamicWalkthrough()}>
              {gt({ context: "dynamic ui views, starts the walkthrough" })`Start Walkthrough`}
            </Button>
            <Button
              size="xs"
              variant="ghost"
              onClick={() => void askAgent({ prompt: DESCRIBE_VIEW_PROMPT })}
            >
              {gt({ context: "dynamic ui views, opens a new chat" })`Describe a View…`}
            </Button>
            <ImportButton disabled={!actions.canWrite} />
            <AppRouteModalClose />
          </header>
          <ScrollArea className="min-h-0 flex-1" observeContent>
            <WorkspacePageContainer>
              {index === null ? (
                <p className="text-sm text-muted-foreground">
                  <T>Views load from this machine's own environment. Connect to it to see them.</T>
                </p>
              ) : (
                <>
                  <ul
                    className="flex flex-col gap-1"
                    aria-label={gt({ context: "dynamic ui views" })`Views`}
                  >
                    {views.map((view) => (
                      <ViewRow
                        key={view.id}
                        view={view}
                        index={index}
                        onApply={apply}
                        onName={setNameDialog}
                      />
                    ))}
                  </ul>
                  {userViews.length === 0 ? (
                    <p className="px-2 text-sm text-muted-foreground">
                      <T>No saved views yet. Keep changes from any chat to save one.</T>
                    </p>
                  ) : null}
                </>
              )}
            </WorkspacePageContainer>
          </ScrollArea>
        </div>
        <SaveViewDialog mode={nameDialog} onClose={() => setNameDialog(null)} />
        <SwitchViewDialog target={switchTarget} onClose={() => setSwitchTarget(null)} />
      </DynamicSuppress>
    </AppRouteModal>
  );
}
