import { useAtomValue } from "@effect/atom-react";
import { T, useGT } from "gt-react";
import { useId, useState } from "react";

import { Button } from "../../components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../../components/ui/dialog";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { liveIndexAtom } from "../store";
import { suggestViewName } from "./logic";
import { useDynamicActions } from "./useDynamicActions";

const VIEW_NAME_MAX_LENGTH = 60;

export type ViewNameDialogMode =
  | { readonly kind: "save" }
  | { readonly kind: "rename"; readonly viewId: string; readonly name: string }
  | { readonly kind: "duplicate"; readonly viewId: string; readonly name: string };

function ViewNameForm({
  mode,
  onDone,
}: {
  readonly mode: ViewNameDialogMode;
  readonly onDone: () => void;
}) {
  const gt = useGT();
  const actions = useDynamicActions();
  const index = useAtomValue(liveIndexAtom);
  const views = index?.views ?? [];
  const base = gt({
    context: "dynamic ui views, default name of a new view before its number",
  })`View`;
  const [name, setName] = useState(() =>
    mode.kind === "rename"
      ? mode.name
      : mode.kind === "duplicate"
        ? gt({ context: "dynamic ui views" })`${{ name: mode.name }} copy`
        : suggestViewName(views, base),
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const inputId = useId();
  const errorId = useId();
  const trimmed = name.trim();
  const taken = views.some(
    (view) =>
      view.name.trim().toLowerCase() === trimmed.toLowerCase() &&
      (mode.kind !== "rename" || view.id !== mode.viewId),
  );
  const nameError =
    trimmed.length === 0
      ? gt({ context: "dynamic ui views" })`Enter a name.`
      : taken
        ? gt({ context: "dynamic ui views" })`A view with this name already exists.`
        : null;
  const shownError = error ?? (name.length > 0 ? nameError : null);

  const submit = async () => {
    if (nameError !== null || saving) return;
    setSaving(true);
    setError(null);
    const onFailure = (failure: { readonly message: string }) => setError(failure.message);
    const result =
      mode.kind === "rename"
        ? await actions.renameView(mode.viewId, trimmed, { onFailure })
        : mode.kind === "duplicate"
          ? await actions.duplicateView(mode.viewId, trimmed)
          : await actions.saveView(trimmed, { onFailure });
    setSaving(false);
    if (result !== null) onDone();
  };

  return (
    <form
      className="flex min-h-0 flex-col"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <DialogHeader>
        <DialogTitle>
          {mode.kind === "rename"
            ? gt({ context: "dynamic ui views, dialog title" })`Rename View`
            : mode.kind === "duplicate"
              ? gt({ context: "dynamic ui views, dialog title" })`Duplicate View`
              : gt({ context: "dynamic ui views, dialog title" })`Save as View`}
        </DialogTitle>
        <DialogDescription>
          {mode.kind === "save" ? (
            <T>Your unsaved changes become a view you can switch back to any time.</T>
          ) : mode.kind === "duplicate" ? (
            <T>The copy keeps the same mods at the same revisions.</T>
          ) : (
            <T>Only the name changes.</T>
          )}
        </DialogDescription>
      </DialogHeader>
      <DialogPanel>
        <div className="flex flex-col gap-2">
          <Label htmlFor={inputId}>{gt({ context: "dynamic ui views" })`View name`}</Label>
          <Input
            id={inputId}
            autoFocus
            value={name}
            maxLength={VIEW_NAME_MAX_LENGTH}
            aria-invalid={shownError !== null}
            aria-describedby={shownError !== null ? errorId : undefined}
            onChange={(event) => {
              setName(event.target.value);
              setError(null);
            }}
          />
          {shownError !== null ? (
            <p id={errorId} className="text-sm text-destructive-foreground">
              {shownError}
            </p>
          ) : null}
        </div>
      </DialogPanel>
      <DialogFooter>
        <Button variant="outline" onClick={onDone}>
          <T>Cancel</T>
        </Button>
        <Button type="submit" disabled={nameError !== null || saving || !actions.canWrite}>
          {mode.kind === "rename"
            ? gt({ context: "dynamic ui views, button" })`Rename`
            : mode.kind === "duplicate"
              ? gt({ context: "dynamic ui views, button" })`Duplicate`
              : gt({ context: "dynamic ui views, button" })`Save`}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Names a view: saving the unsaved changes as a new one, renaming, or duplicating. */
export function SaveViewDialog({
  mode,
  onClose,
}: {
  readonly mode: ViewNameDialogMode | null;
  readonly onClose: () => void;
}) {
  return (
    <Dialog
      open={mode !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogPopup>
        {mode !== null ? <ViewNameForm mode={mode} onDone={onClose} /> : null}
      </DialogPopup>
    </Dialog>
  );
}
