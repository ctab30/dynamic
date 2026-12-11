import type {
  DynamicCapability,
  DynamicPackage,
  DynamicPolicyDecision,
  DynamicUiCommand,
  DynamicUiCommandResult,
} from "@t3tools/contracts";
import { part, plural, useGT } from "gt-react";

import { toastManager } from "../../components/ui/toast";
import { type DynamicCommandFailure, useDynamicUxEngine } from "./engine";
import { showReceipt } from "./receipt";

interface ModRef {
  readonly id: string;
  readonly name: string;
}

export interface DynamicActionOptions {
  /** Called instead of the error toast, for forms that show the failure in place. */
  readonly onFailure?: (failure: DynamicCommandFailure) => void;
}

/** The engine's commands with the UX around them: receipts with Undo, and failures that say why. */
export function useDynamicActions() {
  const engine = useDynamicUxEngine();
  const gt = useGT();

  const run = async (
    command: DynamicUiCommand,
    failureTitle: string,
    options?: DynamicActionOptions,
  ): Promise<DynamicUiCommandResult | null> => {
    const outcome = await engine.command(command);
    if (outcome.ok) return outcome.value;
    if (options?.onFailure) {
      options.onFailure(outcome.failure);
    } else {
      toastManager.add({
        type: "error",
        title: failureTitle,
        description: outcome.failure.message,
      });
    }
    return null;
  };

  return {
    canWrite: engine.canWrite,
    getSource: engine.getSource,

    keep: async (mod: ModRef, activeIsOriginal: boolean) => {
      const result = await run(
        { _tag: "Keep", modId: mod.id },
        gt`Could not keep ${{ name: mod.name }}`,
      );
      if (result && activeIsOriginal && result.viewId !== undefined) {
        showReceipt({
          message: gt`Kept ${{ name: mod.name }} in a new view`,
          undoable: true,
          renameViewId: result.viewId,
        });
      }
      return result;
    },
    unkeep: (mod: ModRef) =>
      run({ _tag: "Unkeep", modId: mod.id }, gt`Could not unkeep ${{ name: mod.name }}`),
    remove: async (mod: ModRef) => {
      const result = await run(
        { _tag: "Remove", modId: mod.id },
        gt`Could not remove ${{ name: mod.name }}`,
      );
      if (result) showReceipt({ message: gt`Removed ${{ name: mod.name }}`, undoable: true });
      return result;
    },
    revert: async (mod: ModRef) => {
      const result = await run(
        { _tag: "RevertPending", modId: mod.id },
        gt`Could not revert ${{ name: mod.name }}`,
      );
      if (result) showReceipt({ message: gt`Reverted ${{ name: mod.name }}`, undoable: true });
      return result;
    },
    setDisabled: (mod: ModRef, disabled: boolean) =>
      run(
        { _tag: "SetDisabled", modId: mod.id, disabled },
        disabled
          ? gt`Could not turn off ${{ name: mod.name }}`
          : gt`Could not turn on ${{ name: mod.name }}`,
      ),
    deleteMod: async (mod: ModRef) => {
      const result = await run(
        { _tag: "DeleteMod", modId: mod.id },
        gt`Could not delete ${{ name: mod.name }}`,
      );
      if (result) showReceipt({ message: gt`Deleted ${{ name: mod.name }}`, undoable: true });
      return result;
    },
    restoreRevision: (mod: ModRef, revision: number) =>
      run(
        { _tag: "RestoreRevision", modId: mod.id, revision },
        gt`Could not restore revision ${{ revision }} of ${{ name: mod.name }}`,
      ),
    unquarantine: (mod: ModRef) =>
      run({ _tag: "Unquarantine", modId: mod.id }, gt`Could not retry ${{ name: mod.name }}`),

    discard: async (count: number) => {
      const result = await run({ _tag: "DiscardDraft" }, gt`Could not discard the changes`);
      if (result) {
        showReceipt({
          message: gt`Discarded ${plural({ count }, { one: part`${{ count }} change`, other: part`${{ count }} changes` })}`,
          undoable: true,
        });
      }
      return result;
    },
    saveView: (name: string | undefined, options?: DynamicActionOptions) =>
      run(
        name === undefined ? { _tag: "SaveView" } : { _tag: "SaveView", name },
        gt`Could not save the view`,
        options,
      ),
    switchView: (viewId: string, draft?: "save" | "discard") =>
      run(
        draft === undefined
          ? { _tag: "SwitchView", viewId }
          : { _tag: "SwitchView", viewId, draft },
        gt`Could not switch views`,
      ),
    renameView: (viewId: string, name: string, options?: DynamicActionOptions) =>
      run({ _tag: "RenameView", viewId, name }, gt`Could not rename the view`, options),
    duplicateView: (viewId: string, name?: string) =>
      run(
        name === undefined
          ? { _tag: "DuplicateView", viewId }
          : { _tag: "DuplicateView", viewId, name },
        gt`Could not duplicate the view`,
      ),
    deleteView: async (viewId: string, name: string) => {
      const result = await run({ _tag: "DeleteView", viewId }, gt`Could not delete ${{ name }}`);
      if (result) showReceipt({ message: gt`Deleted ${{ name }}`, undoable: true });
      return result;
    },

    undo: () => run({ _tag: "Undo" }, gt`Could not undo`),
    redo: () => run({ _tag: "Redo" }, gt`Could not redo`),

    setModsEnabled: (enabled: boolean) =>
      run({ _tag: "SetModsEnabled", enabled }, gt`Could not change whether mods run`),
    setAgentsMayChangeUi: (enabled: boolean) =>
      run(
        { _tag: "SetAgentsMayChangeUi", enabled },
        gt`Could not change whether agents may change the interface`,
      ),
    setPolicy: (
      capability: DynamicCapability,
      decision: DynamicPolicyDecision | null,
      modId?: string,
    ) =>
      run(
        modId === undefined
          ? { _tag: "SetPolicy", capability, decision }
          : { _tag: "SetPolicy", capability, decision, modId },
        gt`Could not change the permission`,
      ),

    importPackage: (pkg: DynamicPackage, options?: DynamicActionOptions) =>
      run({ _tag: "ImportPackage", package: pkg }, gt`Could not import the package`, options),
    exportMod: (modId: string, revision?: number) =>
      run(
        {
          _tag: "ExportPackage",
          target:
            revision === undefined ? { kind: "mod", modId } : { kind: "mod", modId, revision },
        },
        gt`Could not export the mod`,
      ),
    exportView: (viewId: string) =>
      run(
        { _tag: "ExportPackage", target: { kind: "view", viewId } },
        gt`Could not export the view`,
      ),
  };
}

export type DynamicActions = ReturnType<typeof useDynamicActions>;

export function downloadPackage(fileName: string, pkg: DynamicPackage): void {
  const blob = new Blob([`${JSON.stringify(pkg, null, 2)}\n`], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  // Revoke later so the browser can open the download stream first.
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
