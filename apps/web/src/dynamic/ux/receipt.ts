import { Atom } from "effect/reactivity";

import { appAtomRegistry } from "../../rpc/atomRegistry";

/**
 * A short line the pending bar shows after an action, with Undo, for 8 seconds (design doctrine §8:
 * no success toasts, and Discard never asks first). "Removed Pulse", "Kept in View 2".
 */
export interface DynamicReceipt {
  readonly id: number;
  readonly message: string;
  readonly undoable: boolean;
  /** A view the action created, offered for renaming. */
  readonly renameViewId?: string;
}

const DYNAMIC_RECEIPT_MS = 8_000;

export const receiptAtom = Atom.make<DynamicReceipt | null>(null).pipe(
  Atom.keepAlive,
  Atom.withLabel("dynamic-receipt"),
);

let nextId = 1;
let timer: ReturnType<typeof setTimeout> | undefined;

export function showReceipt(receipt: Omit<DynamicReceipt, "id">): void {
  const id = nextId++;
  clearTimeout(timer);
  appAtomRegistry.set(receiptAtom, { ...receipt, id });
  timer = setTimeout(() => dismissReceipt(id), DYNAMIC_RECEIPT_MS);
}

export function dismissReceipt(id?: number): void {
  const current = appAtomRegistry.get(receiptAtom);
  if (current === null || (id !== undefined && current.id !== id)) return;
  clearTimeout(timer);
  appAtomRegistry.set(receiptAtom, null);
}
