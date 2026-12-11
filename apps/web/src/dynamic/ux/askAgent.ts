import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { DynamicRuntimeError, ThreadId } from "@t3tools/contracts";
import { useRouter } from "@tanstack/react-router";

import { composerDraftHasUserContent, useComposerDraftStore } from "../../composerDraftStore";
import { getClientSettings } from "../../hooks/useSettings";
import {
  createNewThreadHandler,
  readLastUsedProjectKey,
  resolveDefaultProjectRef,
} from "../../hooks/useHandleNewThread";
import { selectProjectGroupingSettings } from "@t3tools/client-runtime/state/project-grouping";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { readProjects, readThreadShell } from "../../state/entities";
import { localEnvironmentIdAtom } from "../../state/primaryEnvironment";
import { defaultProjectFallbackReadyAtom } from "../../state/projects";
import { buildThreadRouteParams } from "../../threadRoutes";
import { useUiStateStore } from "../../uiStateStore";

/**
 * Agent prompts stay English (docs/internals/14_i18n.md): they go to a model, not to the user.
 * The mod id lets the agent find the mod with `ui_mod_status`.
 */
export function buildFixPrompt(input: {
  readonly modId: string;
  readonly modName: string;
  readonly revision: number;
  /** Newest first, as the runtime records them; the prompt carries the newest three. */
  readonly errors: ReadonlyArray<DynamicRuntimeError>;
}): string {
  const errors = input.errors.slice(0, 3).map((error) => {
    const where = error.file ? ` (${error.file}${error.line ? `:${error.line}` : ""})` : "";
    const source = error.sourceLine ? `\n    ${error.sourceLine.trim()}` : "";
    return `- ${error.phase}: ${error.message}${where}${source}`;
  });
  return [
    `The Dynamic mod "${input.modName}" (id ${input.modId}, revision ${input.revision}) is failing.`,
    errors.length > 0 ? `Recent errors:\n${errors.join("\n")}` : "",
    "Read it with ui_mod_status, then fix it with ui_mod_apply using edits.",
  ]
    .filter((part) => part.length > 0)
    .join("\n\n");
}

export function buildChangePrompt(input: {
  readonly modId: string;
  readonly modName: string;
}): string {
  // oxlint-disable-next-line t3code/no-untranslated-copy -- agent prompt, sent to the model
  return `Change the Dynamic mod "${input.modName}" (id ${input.modId}): `;
}

export const DESCRIBE_VIEW_PROMPT =
  "Change Dynamic's interface into a new view: read ui_guide first, then ";

/**
 * Opens the thread that made the mod with `prompt` in its composer, or a new draft thread when
 * that thread is gone. The user reads it and sends it; nothing runs on a click.
 */
export function useAskAgent() {
  const router = useRouter();
  return async (input: { readonly threadId?: ThreadId; readonly prompt: string }) => {
    const environmentId = appAtomRegistry.get(localEnvironmentIdAtom);
    if (input.threadId !== undefined && environmentId !== null) {
      const ref = scopeThreadRef(environmentId, input.threadId);
      if (readThreadShell(ref) !== null) {
        const drafts = useComposerDraftStore.getState();
        if (!composerDraftHasUserContent(drafts.getComposerDraft(ref))) {
          drafts.setPrompt(ref, input.prompt);
        }
        await router.navigate({
          to: "/$environmentId/$threadId",
          params: buildThreadRouteParams(ref),
        });
        return true;
      }
    }
    const lastUsedProjectKey = readLastUsedProjectKey();
    const projectRef = resolveDefaultProjectRef(
      readProjects(),
      useUiStateStore.getState().projectOrder,
      lastUsedProjectKey,
      appAtomRegistry.get(defaultProjectFallbackReadyAtom(lastUsedProjectKey)),
      selectProjectGroupingSettings(getClientSettings()),
    );
    if (projectRef === null) return false;
    const created = await createNewThreadHandler(router)(projectRef, { prompt: input.prompt });
    return created !== null;
  };
}
