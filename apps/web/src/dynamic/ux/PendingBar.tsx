import { useAtomValue } from "@effect/atom-react";
import { Plural, T, useGT, Var } from "gt-react";
import { ChevronDownIcon } from "lucide-react";
import { Atom } from "effect/reactivity";
import { useState } from "react";

import { Button } from "../../components/ui/button";
import {
  DynamicPendingBar,
  type DynamicPendingBarPlacement,
} from "../../components/ui/dynamic-pending-bar";
import { Group, GroupSeparator } from "../../components/ui/group";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "../../components/ui/menu";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { liveIndexAtom, safeModeAtom } from "../store";
import { summarizeDraft } from "./logic";
import { dismissReceipt, receiptAtom } from "./receipt";
import { ReviewPopover } from "./ReviewPopover";
import { SaveViewDialog, type ViewNameDialogMode } from "./SaveViewDialog";
import { useDynamicActions } from "./useDynamicActions";

/** How many composer-attached bars are mounted; the floating one yields to them. */
const composerBarsAtom = Atom.make(0).pipe(Atom.keepAlive, Atom.withLabel("dynamic-composer-bars"));

function registerComposerBar(node: HTMLElement | null) {
  if (!node) return;
  appAtomRegistry.update(composerBarsAtom, (count) => count + 1);
  return () => appAtomRegistry.update(composerBarsAtom, (count) => Math.max(0, count - 1));
}

function SaveControls({ onSaveAs }: { readonly onSaveAs: () => void }) {
  const gt = useGT();
  const actions = useDynamicActions();
  const summary = summarizeDraft(useAtomValue(liveIndexAtom));
  const disabled = !actions.canWrite;
  if (summary.activeIsOriginal || summary.activeView === null) {
    return (
      <Button size="xs" disabled={disabled} data-dynamic-save-view="" onClick={onSaveAs}>
        {gt({ context: "dynamic ui views, button that asks for a name" })`Save as View…`}
      </Button>
    );
  }
  return (
    <Group aria-label={gt`Save changes`}>
      <Button
        size="xs"
        disabled={disabled}
        data-dynamic-save-view=""
        onClick={() => void actions.saveView(undefined)}
      >
        {gt({ context: "dynamic ui views, button" })`Save to ${{ name: summary.activeView.name }}`}
      </Button>
      <GroupSeparator />
      <Menu>
        <MenuTrigger
          render={<Button size="icon-xs" disabled={disabled} aria-label={gt`More ways to save`} />}
        >
          <ChevronDownIcon aria-hidden />
        </MenuTrigger>
        <MenuPopup align="end">
          <MenuItem onClick={onSaveAs}>
            {gt({ context: "dynamic ui views, menu item that asks for a name" })`Save as New View…`}
          </MenuItem>
        </MenuPopup>
      </Menu>
    </Group>
  );
}

/**
 * "3 changes  Discard  Save as View…" (design doctrine §8). The count opens the review list. After
 * an action the bar shows what happened with Undo for 8 seconds, even once nothing is unsaved.
 */
export function PendingBar({ placement }: { readonly placement: DynamicPendingBarPlacement }) {
  const gt = useGT();
  const index = useAtomValue(liveIndexAtom);
  const receipt = useAtomValue(receiptAtom);
  const safeMode = useAtomValue(safeModeAtom);
  const composerBars = useAtomValue(composerBarsAtom);
  const actions = useDynamicActions();
  const [nameDialog, setNameDialog] = useState<ViewNameDialogMode | null>(null);
  const summary = summarizeDraft(index);
  const count = summary.count;
  const yieldsToComposer = placement === "overlay" && composerBars > 0;
  const visible = index !== null && !safeMode.active && (count > 0 || receipt !== null);

  const renameTarget =
    receipt?.renameViewId === undefined
      ? null
      : (index?.views.find((view) => view.id === receipt.renameViewId) ?? null);

  return (
    <>
      {placement === "composer" ? <span hidden ref={registerComposerBar} /> : null}
      {visible && !yieldsToComposer ? (
        <DynamicPendingBar.Anchor placement={placement}>
          <DynamicPendingBar.Root placement={placement} aria-label={gt`Unsaved interface changes`}>
            {receipt !== null ? (
              <DynamicPendingBar.Count role="status">{receipt.message}</DynamicPendingBar.Count>
            ) : (
              <ReviewPopover
                trigger={
                  <Button size="xs" variant="ghost" aria-label={gt`Review unsaved changes`}>
                    <span className="text-muted-foreground tabular-nums">
                      <Plural n={count} one={<T>1 change</T>}>
                        <T>
                          <Var>{count}</Var> changes
                        </T>
                      </Plural>
                    </span>
                  </Button>
                }
              />
            )}
            <DynamicPendingBar.Actions>
              {receipt !== null && receipt.undoable ? (
                <Button
                  size="xs"
                  variant="ghost"
                  disabled={!actions.canWrite}
                  onClick={() => {
                    dismissReceipt(receipt.id);
                    void actions.undo();
                  }}
                >
                  <T>Undo</T>
                </Button>
              ) : null}
              {renameTarget !== null ? (
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() =>
                    setNameDialog({
                      kind: "rename",
                      viewId: renameTarget.id,
                      name: renameTarget.name,
                    })
                  }
                >
                  <T>Rename</T>
                </Button>
              ) : null}
              {count > 0 ? (
                <>
                  <Button
                    size="xs"
                    variant="ghost"
                    disabled={!actions.canWrite}
                    onClick={() => void actions.discard(count)}
                  >
                    <T>Discard</T>
                  </Button>
                  <SaveControls onSaveAs={() => setNameDialog({ kind: "save" })} />
                </>
              ) : null}
            </DynamicPendingBar.Actions>
          </DynamicPendingBar.Root>
        </DynamicPendingBar.Anchor>
      ) : null}
      <SaveViewDialog mode={nameDialog} onClose={() => setNameDialog(null)} />
    </>
  );
}
