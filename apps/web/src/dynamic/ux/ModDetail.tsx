import { useAtomValue } from "@effect/atom-react";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type {
  DynamicCapability,
  DynamicLibraryMod,
  DynamicLiveMod,
  DynamicPolicyDecision,
  DynamicRuntimeError,
  DynamicUiGetSourceResult,
  DynamicUiIndex,
} from "@t3tools/contracts";
import { part, plural, T, useGT, useMessages, Var } from "gt-react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowLeftIcon } from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";

import { requestConfirmDialog } from "../../confirmDialog";
import { SettingsPageContainer, SettingsSection } from "../../components/settings/settingsLayout";
import { Button } from "../../components/ui/button";
import { DynamicStatusGlyph } from "../../components/ui/dynamic-status-glyph";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select";
import { useThreadShell } from "../../state/entities";
import { buildThreadRouteParams } from "../../threadRoutes";
import { localEnvironmentIdAtom } from "../../state/primaryEnvironment";
import { buildFixPrompt, useAskAgent } from "./askAgent";
import { CodeViewer } from "./CodeViewer";
import { CAPABILITY_LABELS, MOD_STATUS_LABELS, POLICY_LABELS } from "./copy";
import { DynamicSettingsRow } from "./DynamicSettingsRow";
import { DynamicModSettings } from "../slots/DynamicModPage";
import { liveIndexAtom, modStatusAtom, surfacesAtom } from "../store";
import {
  keyedByContent,
  libraryModStatus,
  orderSourceFiles,
  packageFileName,
  revisionsNewestFirst,
} from "./logic";
import { DYNAMIC_MODS_SETTINGS_PATH, useDynamicNavigate } from "./navigation";
import { downloadPackage, useDynamicActions } from "./useDynamicActions";

const MAX_SHOWN_ERRORS = 20;
const POLICY_CHOICES = ["default", "allow", "ask", "block"] as const;
type PolicyChoice = (typeof POLICY_CHOICES)[number];

type SourceState =
  | { readonly key: string; readonly status: "loading" }
  | { readonly key: string; readonly status: "ready"; readonly source: DynamicUiGetSourceResult }
  | { readonly key: string; readonly status: "error"; readonly message: string };

function useModSource(modId: string, revision: number | null): SourceState {
  const actions = useDynamicActions();
  const key = `${modId}@${revision ?? 0}`;
  const [state, setState] = useState<SourceState>({ key, status: "loading" });
  const fetchSource = useEffectEvent(async (requestKey: string): Promise<SourceState | null> => {
    if (revision === null) return null;
    const outcome = await actions.getSource(modId, revision);
    return outcome.ok
      ? { key: requestKey, status: "ready", source: outcome.value }
      : { key: requestKey, status: "error", message: outcome.failure.message };
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- fetches the shown revision's source from the server when it changes; a stale reply is dropped
  useEffect(() => {
    let current = true;
    void fetchSource(key).then((next) => {
      if (current && next !== null) setState(next);
    });
    return () => {
      current = false;
    };
  }, [key]);
  return state.key === key ? state : { key, status: "loading" };
}

function errorLocation(error: DynamicRuntimeError) {
  return error.file ? `${error.file}${error.line ? `:${error.line}` : ""}` : null;
}

function OriginLine({ mod }: { readonly mod: DynamicLibraryMod }) {
  const environmentId = useAtomValue(localEnvironmentIdAtom);
  const threadRef =
    mod.origin.threadId !== undefined && environmentId !== null
      ? scopeThreadRef(environmentId, mod.origin.threadId)
      : null;
  const thread = useThreadShell(threadRef);
  const navigate = useNavigate();
  if (mod.origin.kind === "import") return <T>Imported from a package</T>;
  if (mod.origin.kind === "user") return <T>Made by you</T>;
  if (thread === null || threadRef === null) return <T>Made by an agent</T>;
  return (
    <T>
      Made by an agent in{" "}
      <button
        type="button"
        className="text-foreground underline-offset-2 hover:underline"
        onClick={() =>
          void navigate({
            to: "/$environmentId/$threadId",
            params: buildThreadRouteParams(threadRef),
          })
        }
      >
        <Var>{thread.title}</Var>
      </button>
    </T>
  );
}

function PermissionsSection({
  live,
  index,
}: {
  readonly live: DynamicLiveMod;
  readonly index: DynamicUiIndex;
}) {
  const gt = useGT();
  const m = useMessages();
  const actions = useDynamicActions();
  const overrides = index.policies.mods[live.id] ?? {};
  const choiceLabel = (choice: PolicyChoice) =>
    choice === "default"
      ? gt({ context: "dynamic ui permission choice" })`Default`
      : m(POLICY_LABELS[choice]);
  if (live.capabilities.length === 0) return null;
  return (
    <SettingsSection id="permissions" title={gt`Permissions`}>
      {live.capabilities.map((capability: DynamicCapability) => {
        const value: PolicyChoice = overrides[capability] ?? "default";
        return (
          <DynamicSettingsRow
            key={capability}
            title={m(CAPABILITY_LABELS[capability])}
            control={
              <Select
                value={value}
                onValueChange={(next) => {
                  if (next === null) return;
                  const decision: DynamicPolicyDecision | null = next === "default" ? null : next;
                  void actions.setPolicy(capability, decision, live.id);
                }}
              >
                <SelectTrigger
                  size="sm"
                  className="w-full sm:w-32"
                  disabled={!actions.canWrite}
                  aria-label={m(CAPABILITY_LABELS[capability])}
                >
                  <SelectValue>{(choice: PolicyChoice) => choiceLabel(choice)}</SelectValue>
                </SelectTrigger>
                <SelectPopup align="end" alignItemWithTrigger={false}>
                  {POLICY_CHOICES.map((choice) => (
                    <SelectItem key={choice} hideIndicator value={choice}>
                      {choiceLabel(choice)}
                    </SelectItem>
                  ))}
                </SelectPopup>
              </Select>
            }
          />
        );
      })}
    </SettingsSection>
  );
}

/** One mod: its code, its revisions, its recent errors and its own settings (ENGINE_SPEC §11). */
export function ModDetail({ modId }: { readonly modId: string }) {
  const gt = useGT();
  const m = useMessages();
  const index = useAtomValue(liveIndexAtom);
  const clientStatus = useAtomValue(modStatusAtom(modId));
  const { settings } = useAtomValue(surfacesAtom);
  const actions = useDynamicActions();
  const navigate = useDynamicNavigate();
  const askAgent = useAskAgent();
  const mod = index?.library.find((entry) => entry.id === modId) ?? null;
  const live = index?.live.find((entry) => entry.id === modId) ?? null;
  const [chosenRevision, setChosenRevision] = useState<number | null>(null);
  const shownRevision = chosenRevision ?? live?.revision ?? mod?.headRevision ?? null;
  const source = useModSource(modId, shownRevision);

  const back = (
    <Button size="xs" variant="ghost" onClick={() => navigate(DYNAMIC_MODS_SETTINGS_PATH)}>
      <ArrowLeftIcon aria-hidden />
      <T>Mods</T>
    </Button>
  );

  if (index === null || mod === null) {
    return (
      <SettingsPageContainer>
        <div className="flex flex-col items-start gap-3">
          {back}
          <p className="text-sm text-muted-foreground">
            {index === null ? (
              <T>Mods load from this machine's own environment.</T>
            ) : (
              <T>This mod was deleted.</T>
            )}
          </p>
        </div>
      </SettingsPageContainer>
    );
  }

  const ref = { id: mod.id, name: mod.name };
  const status = libraryModStatus(mod, index);
  const errors = clientStatus.errors.slice(0, MAX_SHOWN_ERRORS);
  const disabled = !actions.canWrite;
  const settingsLoaded = settings.some((entry) => entry.modId === modId);
  const hasSettings =
    live?.contributes.some((contribution) => contribution.kind === "settings") ?? false;
  const viewNames = mod.inViews
    .map((viewId) => index.views.find((view) => view.id === viewId)?.name)
    .filter((name): name is string => name !== undefined);

  const exportMod = async () => {
    const result = await actions.exportMod(mod.id, shownRevision ?? undefined);
    if (result?.package) downloadPackage(packageFileName(result.package), result.package);
  };
  const deleteMod = async () => {
    const confirmed = await requestConfirmDialog(
      gt`Delete ${{ name: mod.name }}? It leaves every view. You can undo this from the history.`,
      { variant: "destructive" },
    );
    if (confirmed !== true) return;
    const result = await actions.deleteMod(ref);
    if (result !== null) navigate(DYNAMIC_MODS_SETTINGS_PATH);
  };

  return (
    <SettingsPageContainer>
      <div className="flex flex-col gap-3">
        <div>{back}</div>
        <div className="flex flex-wrap items-start gap-x-6 gap-y-3 px-3 sm:px-4">
          <div className="min-w-0 flex-1 space-y-1">
            <h2 className="truncate text-lg font-semibold">{mod.name}</h2>
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <DynamicStatusGlyph kind={status} label={m(MOD_STATUS_LABELS[status])} />
              <span>{m(MOD_STATUS_LABELS[status])}</span>
            </div>
            <p className="text-xs text-muted-foreground">
              <OriginLine mod={mod} />
            </p>
            {viewNames.length > 0 ? (
              <p className="text-xs text-muted-foreground">
                {gt({ context: "dynamic ui views" })`In ${{ views: viewNames.join(", ") }}`}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {mod.status === "quarantined" ? (
              <Button size="xs" disabled={disabled} onClick={() => void actions.unquarantine(ref)}>
                <T>Retry</T>
              </Button>
            ) : null}
            <Button size="xs" variant="outline" onClick={() => void exportMod()}>
              <T>Export</T>
            </Button>
            <Button
              size="xs"
              variant="outline"
              disabled={disabled}
              onClick={() => void actions.setDisabled(ref, !mod.disabled)}
            >
              {mod.disabled ? <T>Turn On</T> : <T>Turn Off</T>}
            </Button>
            <Button
              size="xs"
              variant="ghost-destructive"
              disabled={disabled}
              onClick={() => void deleteMod()}
            >
              <T>Delete…</T>
            </Button>
          </div>
        </div>
      </div>

      {errors.length > 0 || mod.status !== "ok" ? (
        <SettingsSection
          id="errors"
          title={gt`Errors`}
          headerAction={
            <Button
              size="xs"
              variant="ghost"
              onClick={() =>
                void askAgent({
                  ...(mod.origin.threadId === undefined ? {} : { threadId: mod.origin.threadId }),
                  prompt: buildFixPrompt({
                    modId: mod.id,
                    modName: mod.name,
                    revision: live?.revision ?? mod.headRevision,
                    errors: clientStatus.errors,
                  }),
                })
              }
            >
              <T>Ask Agent to Fix</T>
            </Button>
          }
        >
          {errors.length === 0 ? (
            <DynamicSettingsRow
              title={
                mod.status === "quarantined"
                  ? m(MOD_STATUS_LABELS.quarantined)
                  : m(MOD_STATUS_LABELS.errored)
              }
              description={
                mod.status === "quarantined" ? (
                  <T>
                    It failed three times in a minute, so every window stopped loading it. Retry
                    loads it again.
                  </T>
                ) : (
                  <T>Another window reported the errors. Open it there, or retry here.</T>
                )
              }
            />
          ) : (
            keyedByContent(
              errors,
              (error) =>
                `${error.phase}:${error.contributionKey ?? ""}:${error.file ?? ""}:${error.line ?? ""}:${error.message}`,
            ).map(({ key, item: error }) => (
              <DynamicSettingsRow
                key={key}
                title={<span className="font-normal">{error.message}</span>}
                description={
                  <>
                    {errorLocation(error) !== null ? (
                      <code className="font-mono">{errorLocation(error)}</code>
                    ) : null}
                    {error.sourceLine ? (
                      <code className="mt-1 block truncate font-mono">
                        {error.sourceLine.trim()}
                      </code>
                    ) : null}
                    {error.hint ? <span className="mt-1 block">{error.hint}</span> : null}
                  </>
                }
                control={
                  error.count > 1 ? (
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {gt({ context: "dynamic ui mod error repeat count" })`${plural(
                        { count: error.count },
                        {
                          one: part`${{ count: error.count }} time`,
                          other: part`${{ count: error.count }} times`,
                        },
                      )}`}
                    </span>
                  ) : null
                }
              />
            ))
          )}
        </SettingsSection>
      ) : null}

      {hasSettings ? (
        <SettingsSection id="settings" title={gt`Settings`}>
          {settingsLoaded ? (
            <div className="p-3 sm:p-4">
              <DynamicModSettings modId={mod.id} />
            </div>
          ) : (
            <DynamicSettingsRow
              title={gt`Settings appear while the mod is live`}
              description={<T>Apply a view that includes it, or turn it on.</T>}
            />
          )}
        </SettingsSection>
      ) : null}

      {live !== null && <PermissionsSection live={live} index={index} />}

      <SettingsSection
        id="code"
        title={gt`Code`}
        description={
          shownRevision === null ? undefined : gt`Revision ${{ revision: shownRevision }}`
        }
      >
        <div className="p-3 sm:p-4">
          {source.status === "loading" ? (
            <p className="text-sm text-muted-foreground">
              <T>Loading the source…</T>
            </p>
          ) : source.status === "error" ? (
            <p className="text-sm text-destructive-foreground">{source.message}</p>
          ) : (
            <CodeViewer
              files={source.source.files}
              order={orderSourceFiles(source.source.files, source.source.manifest)}
              highlight={
                errors[0]?.file !== undefined && errors[0].line !== undefined
                  ? { file: errors[0].file, line: errors[0].line }
                  : null
              }
            />
          )}
        </div>
      </SettingsSection>

      <SettingsSection id="history" title={gt`History`}>
        {revisionsNewestFirst(mod.headRevision).map((revision) => {
          const isLive = live?.revision === revision;
          return (
            <DynamicSettingsRow
              key={revision}
              title={gt`Revision ${{ revision }}`}
              description={
                isLive
                  ? gt({ context: "dynamic ui mod revision" })`Showing now`
                  : revision === mod.headRevision
                    ? gt({ context: "dynamic ui mod revision" })`Newest`
                    : undefined
              }
              control={
                <>
                  <Button
                    size="xs"
                    variant="ghost"
                    aria-pressed={revision === shownRevision}
                    onClick={() => setChosenRevision(revision)}
                  >
                    <T>View Code</T>
                  </Button>
                  {isLive ? null : (
                    <Button
                      size="xs"
                      variant="outline"
                      disabled={disabled}
                      onClick={() => void actions.restoreRevision(ref, revision)}
                    >
                      <T>Restore</T>
                    </Button>
                  )}
                </>
              }
            />
          );
        })}
      </SettingsSection>
    </SettingsPageContainer>
  );
}
