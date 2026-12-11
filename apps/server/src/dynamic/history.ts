import { DynamicActor, NonNegativeInt } from "@t3tools/contracts";
import * as Schema from "effect/Schema";

import { DynamicCoreState } from "./state.ts";

/**
 * One line of `history.jsonl`. Undo and redo are entries too, so the log alone rebuilds both
 * stacks (docs/dynamic/ENGINE_SPEC.md §7.1).
 */
export const DynamicHistoryEntry = Schema.Struct({
  seq: NonNegativeInt,
  at: Schema.String,
  actor: DynamicActor,
  label: Schema.String,
  kind: Schema.Literals(["change", "undo", "redo"]),
  /** For undo and redo: the `seq` of the change entry they act on. */
  target: Schema.optionalKey(NonNegativeInt),
  before: DynamicCoreState,
  after: DynamicCoreState,
});
export type DynamicHistoryEntry = typeof DynamicHistoryEntry.Type;

const DYNAMIC_HISTORY_CAP = 500;
/** Trimming drops this many past the cap at once, so the file is not rewritten on every change. */
const HISTORY_TRIM_SLACK = 50;

export interface DynamicHistoryStacks {
  /** Change entries that can be undone, most recent last. */
  readonly undo: ReadonlyArray<DynamicHistoryEntry>;
  /** Change entries that were undone and can be redone, most recently undone last. */
  readonly redo: ReadonlyArray<DynamicHistoryEntry>;
}

/** Replays the log: a change clears redo, an undo moves its target to redo, a redo moves it back. */
export function historyStacks(entries: ReadonlyArray<DynamicHistoryEntry>): DynamicHistoryStacks {
  const undo: Array<DynamicHistoryEntry> = [];
  let redo: Array<DynamicHistoryEntry> = [];
  for (const entry of entries) {
    if (entry.kind === "change") {
      undo.push(entry);
      redo = [];
      continue;
    }
    const [from, to] = entry.kind === "undo" ? [undo, redo] : [redo, undo];
    const top = from.at(-1);
    // A trimmed or out-of-order target leaves both stacks as they were.
    if (top === undefined || top.seq !== entry.target) continue;
    from.pop();
    to.push(top);
  }
  return { undo, redo };
}

/** Keeps the newest entries once the log is `HISTORY_TRIM_SLACK` past the cap. */
export function trimHistory(
  entries: ReadonlyArray<DynamicHistoryEntry>,
): ReadonlyArray<DynamicHistoryEntry> | null {
  if (entries.length <= DYNAMIC_HISTORY_CAP + HISTORY_TRIM_SLACK) return null;
  return entries.slice(-DYNAMIC_HISTORY_CAP);
}
