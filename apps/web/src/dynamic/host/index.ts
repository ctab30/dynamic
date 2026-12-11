import * as AtomReact from "@effect/atom-react";
import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { runAtomCommand, squashAtomCommandFailure } from "@t3tools/client-runtime/state/runtime";
import type { DynamicCapability, EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts";
import { DYNAMIC_HOST_EVENT_CAPABILITIES } from "@t3tools/shared/dynamic/catalog";
import type {
  DynamicHostApi,
  HostActions,
  HostEvents,
  Json,
  ModContext,
  ThreadRef,
} from "@t3tools/shared/dynamic/hostApi";
import type { AnyRouter } from "@tanstack/react-router";
import { msg } from "gt-react";
import { createElement, useSyncExternalStore, type ReactNode } from "react";

import { toastManager } from "../../components/ui/toast";
import { requestConfirmDialog } from "../../confirmDialog";
import { createNewThreadHandler } from "../../hooks/useHandleNewThread";
import { useTheme as useAppTheme } from "../../hooks/useTheme";
import { m } from "../../i18n/messages";
import { newMessageId } from "../../lib/utils";
import { readLocalApi } from "../../localApi";
import { usePanelAnimationSettings } from "../../panelAnimations";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { environmentThreadShells, threadEnvironment } from "../../state/threads";
import { focusedClipboard } from "../../threadPopoutStore";
import { DEFAULT_INTERACTION_MODE } from "../../types";
import { dynamicMotionSettingAtom, getDynamicMotion, getDynamicPanelHost } from "../store";
import {
  readThreadSummaries,
  subscribeThreadSummaries,
  useCurrentProjectSummary,
  useCurrentThreadSummary,
  useLastAssistantMessageText,
  useProjectSummaries,
  useRoutePathname,
  useThreadSummary,
  useThreadSummaryList,
} from "./data";
import type { HostEventHub } from "./events";
import { assertCapability, type PermissionGate, type PermissionServices } from "./permissions";
import {
  deviceStateKey,
  readDeviceState,
  subscribeDeviceState,
  writeDeviceState,
  type ModStorage,
} from "./storage";

/**
 * The `@dynamic/host` module each mod gets (docs/dynamic/ENGINE_SPEC.md §5.1). It is built per
 * loaded revision, so capability checks, storage and `useMod()` know which mod is calling, and
 * everything it registers goes away when that revision unloads.
 */

export interface HostModHandle {
  readonly modId: string;
  readonly modName: string;
  readonly revision: number;
  readonly originKind: "agent" | "user" | "import";
  readonly context: ModContext;
  /** Registers cleanup for this revision; returns a function that runs and drops it early. */
  readonly track: (dispose: () => void) => () => void;
  readonly reportError: (error: unknown, phase: "event" | "async") => void;
}

export interface HostServices {
  readonly permissions: PermissionServices;
  readonly gate: PermissionGate;
  readonly storage: ModStorage;
  readonly events: HostEventHub;
  readonly router: AnyRouter | null;
  readonly runCommand: (callerModId: string, commandId: string) => void;
}

// Theme roles mods should style with, as CSS values that follow the active theme.
const THEME_TOKENS: Readonly<Record<string, string>> = Object.freeze({
  background: "var(--background)",
  foreground: "var(--foreground)",
  card: "var(--card)",
  cardForeground: "var(--card-foreground)",
  popover: "var(--popover)",
  popoverForeground: "var(--popover-foreground)",
  primary: "var(--primary)",
  secondary: "var(--secondary)",
  secondaryForeground: "var(--secondary-foreground)",
  muted: "var(--muted)",
  mutedForeground: "var(--muted-foreground)",
  accent: "var(--accent)",
  accentForeground: "var(--accent-foreground)",
  border: "var(--border)",
  input: "var(--input)",
  error: "var(--error)",
  errorForeground: "var(--error-foreground)",
  sidebar: "var(--sidebar)",
  sidebarForeground: "var(--sidebar-foreground)",
  glassBlur: "var(--glass-blur)",
});

function Emerge(props: { readonly children: ReactNode; readonly delayMs?: number }): ReactNode {
  return createElement(getDynamicMotion().Emerge, props);
}

const toScopedThreadRef = (ref: ThreadRef) =>
  scopeThreadRef(ref.environmentId as EnvironmentId, ref.threadId as ThreadId);

async function confirmMessage(message: string, destructive: boolean): Promise<boolean> {
  const variant = destructive ? "destructive" : "default";
  const themed = requestConfirmDialog(message, { variant });
  if (themed) return themed;
  return (await readLocalApi()?.dialogs.confirm(message, { variant })) ?? false;
}

export function createHostApi(handle: HostModHandle, services: HostServices) {
  const subject = { modId: handle.modId, modName: handle.modName, originKind: handle.originKind };
  const assert = (capability: DynamicCapability) =>
    assertCapability(services.permissions, subject, capability);
  const navigate = (to: string) => {
    assert("navigate");
    if (!services.router) throw new Error("Navigation is not available here.");
    void services.router.history.push(to);
  };
  const subscribeStorage = (listener: () => void) =>
    services.storage.subscribe(handle.modId, listener);

  const actions: HostActions = {
    openThread(ref) {
      navigate(`/${encodeURIComponent(ref.environmentId)}/${encodeURIComponent(ref.threadId)}`);
    },
    navigate,
    openPanel(panelId) {
      assert("navigate");
      const host = getDynamicPanelHost();
      if (!host) throw new Error("Panels open beside a thread; none is open here.");
      host.open(handle.modId, panelId);
    },
    openPage(pageId) {
      navigate(`/m/${encodeURIComponent(handle.modId)}/${encodeURIComponent(pageId)}`);
    },
    openSettings(path) {
      navigate(`/settings/${path ?? "mods"}`);
    },
    runCommand(commandId) {
      services.runCommand(handle.modId, commandId);
    },
    async sendMessage(ref, text) {
      const shell = appAtomRegistry.get(
        environmentThreadShells.threadShellAtom(toScopedThreadRef(ref)),
      );
      if (shell === null) throw new Error(`No thread ${ref.threadId} in ${ref.environmentId}.`);
      await services.gate.request(
        subject,
        "thread.send",
        m(msg`Allow ${{ mod: handle.modName }} to send a message in "${{ thread: shell.title }}"?`),
      );
      const result = await runAtomCommand(appAtomRegistry, threadEnvironment.startTurn, {
        environmentId: shell.environmentId,
        input: {
          threadId: shell.id,
          message: { messageId: newMessageId(), role: "user", text, attachments: [] },
          runtimeMode: shell.runtimeMode,
          interactionMode: DEFAULT_INTERACTION_MODE,
          dispatchMode: "queue",
        },
      });
      if (result._tag === "Failure") throw squashAtomCommandFailure(result);
    },
    async newThread(input) {
      if (!services.router) throw new Error("New threads are not available here.");
      await services.gate.request(
        subject,
        "thread.create",
        m(msg`Allow ${{ mod: handle.modName }} to start a new thread?`),
      );
      const created = await createNewThreadHandler(services.router)(
        scopeProjectRef(
          input.projectRef.environmentId as EnvironmentId,
          input.projectRef.projectId as ProjectId,
        ),
        input.message === undefined ? undefined : { prompt: input.message },
      );
      return created
        ? { environmentId: input.projectRef.environmentId, threadId: created.threadId }
        : null;
    },
    toast(input) {
      toastManager.add({
        type: input.tone ?? "info",
        title: input.title,
        ...(input.description === undefined ? {} : { description: input.description }),
      });
    },
    confirm(input) {
      const message =
        input.description === undefined ? input.title : `${input.title}\n\n${input.description}`;
      return confirmMessage(message, input.destructive === true);
    },
    async copy(text) {
      await focusedClipboard().writeText(text);
    },
  };

  const api = {
    ENGINE_VERSION: "1.0.0",
    useMod: () => handle.context,

    useProjects() {
      const projects = useProjectSummaries();
      assert("projects.read");
      return projects;
    },
    useThreadSummaries(options) {
      const threads = useThreadSummaryList(options);
      assert("threads.read");
      return threads;
    },
    useThread(ref) {
      const thread = useThreadSummary(ref);
      assert("threads.read");
      return thread;
    },
    useCurrentThread() {
      const thread = useCurrentThreadSummary();
      assert("threads.read");
      return thread;
    },
    useCurrentProject() {
      const project = useCurrentProjectSummary();
      assert("projects.read");
      return project;
    },
    useLastAssistantText(ref) {
      const text = useLastAssistantMessageText(ref);
      assert("threads.read");
      return text;
    },
    useRoute: useRoutePathname,
    readThreads() {
      assert("threads.read");
      return readThreadSummaries();
    },
    subscribeThreads(listener) {
      assert("threads.read");
      return handle.track(subscribeThreadSummaries(listener));
    },

    actions,

    useTheme() {
      const { theme, resolvedTheme } = useAppTheme();
      return {
        appearance: resolvedTheme,
        themeId: theme === "system" ? null : theme,
        tokens: THEME_TOKENS,
      };
    },
    useReducedMotion() {
      const { active } = usePanelAnimationSettings();
      const setting = AtomReact.useAtomValue(dynamicMotionSettingAtom);
      return !active || setting !== "on";
    },
    motion: {
      emerge: (el, options) => getDynamicMotion().emerge(el, options),
      melt: (el) => getDynamicMotion().melt(el),
      wave: (target) => getDynamicMotion().wave(target),
    },
    Emerge,

    useModState<T extends Json>(key: string, initial: T) {
      const stored = useSyncExternalStore(subscribeStorage, () =>
        services.storage.read(handle.modId, key),
      );
      assert("storage");
      const value = (stored === undefined ? initial : stored) as T;
      const set = (next: T | ((previous: T) => T)) => {
        const current = (services.storage.read(handle.modId, key) ?? initial) as T;
        const resolved = typeof next === "function" ? next(current) : next;
        services.storage.write(handle.modId, key, resolved);
      };
      return [value, set] as const;
    },
    useDeviceState<T extends Json>(key: string, initial: T) {
      const storageKey = deviceStateKey(handle.modId, key);
      const stored = useSyncExternalStore(subscribeDeviceState, () => readDeviceState(storageKey));
      const value = (stored === undefined ? initial : stored) as T;
      return [value, (next: T) => writeDeviceState(storageKey, next)] as const;
    },

    on<K extends keyof HostEvents>(event: K, listener: (payload: HostEvents[K]) => void) {
      assert(DYNAMIC_HOST_EVENT_CAPABILITIES[event]);
      const wrapped = (payload: HostEvents[K]) => {
        try {
          listener(payload);
        } catch (error) {
          handle.reportError(error, "event");
        }
      };
      return handle.track(services.events.on(event, wrapped));
    },
    listen(target, type, listener, options) {
      const wrapped: EventListener = (event) => {
        try {
          listener(event);
        } catch (error) {
          handle.reportError(error, "event");
        }
      };
      target.addEventListener(type, wrapped, options);
      return handle.track(() => target.removeEventListener(type, wrapped, options));
    },

    useAtomValue: AtomReact.useAtomValue,
    useAtomSet: AtomReact.useAtomSet,
  } satisfies DynamicHostApi;
  return api;
}

export type HostApi = ReturnType<typeof createHostApi>;
