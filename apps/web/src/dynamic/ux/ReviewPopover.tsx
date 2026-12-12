import { useAtomValue } from "@effect/atom-react";
import type { DynamicDraftEntry, DynamicUiIndex } from "@t3tools/contracts";
import { T, useGT, useMessages } from "gt-react";
import { CheckIcon, Redo2Icon, Undo2Icon, XIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";

import { Button } from "../../components/ui/button";
import { DynamicStatusGlyph } from "../../components/ui/dynamic-status-glyph";
import { Popover, PopoverPopup, PopoverTitle, PopoverTrigger } from "../../components/ui/popover";
import { SharedTooltipTrigger } from "../../components/ui/shared-tooltip";
import { BOXLESS_LABELS, DRAFT_OP_LABELS } from "./copy";
import { liveIndexAtom } from "../store";
import { boxlessContributions, summarizeDraft } from "./logic";
import { useDynamicActions } from "./useDynamicActions";

function entryParts(entry: DynamicDraftEntry, index: DynamicUiIndex) {
  const live = index.live.find((mod) => mod.id === entry.modId);
  return live ? boxlessContributions(live.contributes, false) : [];
}

function ReviewRow({
  entry,
  index,
}: {
  readonly entry: DynamicDraftEntry;
  readonly index: DynamicUiIndex;
}) {
  const gt = useGT();
  const m = useMessages();
  const actions = useDynamicActions();
  const { activeIsOriginal } = summarizeDraft(index);
  const mod = { id: entry.modId, name: entry.name };
  const parts = entryParts(entry, index);
  const disabled = !actions.canWrite;

  const iconButton = (label: string, icon: ReactNode, onClick: () => void) => (
    <SharedTooltipTrigger
      label={label}
      render={
        <Button
          size="icon-xs"
          variant="ghost-muted"
          aria-label={label}
          disabled={disabled}
          onClick={onClick}
        >
          {icon}
        </Button>
      }
    />
  );

  return (
    <li className="flex min-h-8 items-center gap-2" data-dynamic-review-row={entry.modId}>
      <DynamicStatusGlyph kind="pending" label={m(DRAFT_OP_LABELS[entry.op])} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm">{entry.name}</div>
        <div className="truncate text-xs text-muted-foreground">
          {parts.length > 0
            ? gt`${{ change: m(DRAFT_OP_LABELS[entry.op]) }}, ${{ parts: parts.map((part) => m(BOXLESS_LABELS[part])).join(", ") }}`
            : m(DRAFT_OP_LABELS[entry.op])}
        </div>
      </div>
      <div className="flex shrink-0 items-center">
        {entry.op === "remove"
          ? iconButton(gt`Restore`, <Undo2Icon aria-hidden />, () => void actions.revert(mod))
          : entry.op === "update"
            ? iconButton(
                gt`Revert Update`,
                <Undo2Icon aria-hidden />,
                () => void actions.revert(mod),
              )
            : iconButton(gt`Remove Change`, <XIcon aria-hidden />, () => void actions.remove(mod))}
        {iconButton(
          entry.op === "remove"
            ? gt`Keep Removal`
            : entry.op === "update"
              ? gt`Keep Update`
              : gt`Keep Change`,
          <CheckIcon aria-hidden />,
          () => void actions.keep(mod, activeIsOriginal),
        )}
      </div>
    </li>
  );
}

/** One row per unsaved change with its own Keep and Remove, plus Undo and Redo for the history. */
export function ReviewPopover({ trigger }: { readonly trigger: ReactElement }) {
  const gt = useGT();
  const index = useAtomValue(liveIndexAtom);
  const actions = useDynamicActions();
  if (index === null) return null;
  return (
    <Popover>
      <PopoverTrigger render={trigger} />
      <PopoverPopup
        side="top"
        align="start"
        width="md"
        padding="compact"
        aria-label={gt`Unsaved changes`}
      >
        <div className="flex flex-col gap-2">
          <PopoverTitle>
            <T>Unsaved changes</T>
          </PopoverTitle>
          {index.draft.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              <T>Nothing is unsaved.</T>
            </p>
          ) : (
            <ul className="flex flex-col gap-1">
              {index.draft.map((entry) => (
                <ReviewRow key={`${entry.op}:${entry.modId}`} entry={entry} index={index} />
              ))}
            </ul>
          )}
          <div className="flex items-center gap-1 pt-1">
            <Button
              size="xs"
              variant="ghost"
              disabled={!actions.canWrite}
              data-dynamic-undo=""
              onClick={() => void actions.undo()}
            >
              <Undo2Icon aria-hidden />
              <T>Undo</T>
            </Button>
            <Button
              size="xs"
              variant="ghost"
              disabled={!actions.canWrite}
              onClick={() => void actions.redo()}
            >
              <Redo2Icon aria-hidden />
              <T>Redo</T>
            </Button>
          </div>
        </div>
      </PopoverPopup>
    </Popover>
  );
}
