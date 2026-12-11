import { useAtomValue } from "@effect/atom-react";
import { Plural, T, useGT, Var } from "gt-react";
import { useState } from "react";

import { Button } from "../../components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPopup,
  DialogTitle,
} from "../../components/ui/dialog";
import { liveIndexAtom } from "./engine";
import { summarizeDraft } from "./logic";
import { useDynamicActions } from "./useDynamicActions";

export interface SwitchViewTarget {
  readonly viewId: string;
  readonly name: string;
}

/**
 * Switching view needs an empty draft (ENGINE_SPEC §7.1), so with unsaved changes it asks once:
 * save them to the current view, discard them, or stay.
 */
export function SwitchViewDialog({
  target,
  onClose,
}: {
  readonly target: SwitchViewTarget | null;
  readonly onClose: () => void;
}) {
  const gt = useGT();
  const actions = useDynamicActions();
  const summary = summarizeDraft(useAtomValue(liveIndexAtom));
  const [busy, setBusy] = useState(false);
  const count = summary.count;

  const switchWith = async (draft: "save" | "discard") => {
    if (target === null) return;
    setBusy(true);
    const result = await actions.switchView(target.viewId, draft);
    setBusy(false);
    if (result !== null) onClose();
  };

  return (
    <Dialog
      open={target !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogPopup className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {gt({
              context: "dynamic ui views, dialog title",
            })`Switch to ${{ name: target?.name ?? "" }}?`}
          </DialogTitle>
          <DialogDescription>
            <T>
              You have{" "}
              <Plural n={count} one={<>1 unsaved change</>}>
                <Var>{count}</Var> unsaved changes
              </Plural>
              . Save them first or discard them.
            </T>
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={onClose}>
            <T>Cancel</T>
          </Button>
          <Button
            variant="ghost-destructive"
            disabled={busy || !actions.canWrite}
            onClick={() => void switchWith("discard")}
          >
            <T>Discard Changes</T>
          </Button>
          <Button disabled={busy || !actions.canWrite} onClick={() => void switchWith("save")}>
            {summary.activeIsOriginal || summary.activeView === null
              ? gt({ context: "dynamic ui views, button" })`Save as New View`
              : gt({
                  context: "dynamic ui views, button",
                })`Save to ${{ name: summary.activeView.name }}`}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
