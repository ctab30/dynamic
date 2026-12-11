import { useAtomValue } from "@effect/atom-react";
import type {
  EnvironmentProject,
  EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/shell";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import type {
  ProjectSummary,
  ThreadRef,
  ThreadStatus,
  ThreadSummary,
  ThreadSummaryOptions,
} from "@t3tools/shared/dynamic/hostApi";
import { useLocation, useParams } from "@tanstack/react-router";
import { Atom } from "effect/reactivity";
import { msg } from "gt-react";

import { resolveThreadStatusPill } from "../../components/Sidebar.logic";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { environmentProjects } from "../../state/projects";
import { environmentThreadDetails, environmentThreadShells } from "../../state/threads";
import { resolveThreadRouteTarget } from "../../threadRoutes";

/**
 * Stable DTOs over the app's thread and project state (docs/dynamic/ENGINE_SPEC.md §5.1). Mods see
 * these instead of `EnvironmentThreadShell`, so an upstream rename touches only this adapter.
 */

// The sidebar's status pill decides a thread's status; its labels are plain `msg()` strings.
const STATUS_BY_PILL_LABEL = new Map<string, ThreadStatus>([
  [msg("Pending Approval"), "pending_approval"],
  [msg("Awaiting Input"), "awaiting_input"],
  [msg("Guest Request"), "awaiting_input"],
  [msg("Working"), "working"],
  [msg("Connecting"), "working"],
  [msg("Waiting"), "working"],
  [msg("Failed"), "error"],
  [msg("Plan Ready"), "plan_ready"],
  [msg("Completed"), "completed"],
]);

function threadStatusOf(shell: EnvironmentThreadShell): ThreadStatus {
  const pill = resolveThreadStatusPill({ thread: shell });
  if (pill === null || typeof pill.label !== "string") return "idle";
  return STATUS_BY_PILL_LABEL.get(pill.label) ?? "idle";
}

const projectKey = (environmentId: string, projectId: string) =>
  `${environmentId}\u0000${projectId}`;

function toProjectSummary(project: EnvironmentProject): ProjectSummary {
  return {
    ref: { environmentId: project.environmentId, projectId: project.id },
    name: project.title,
    path: project.isScratch ? null : project.workspaceRoot,
  };
}

function toThreadSummary(
  shell: EnvironmentThreadShell,
  projects: ReadonlyMap<string, ProjectSummary>,
): ThreadSummary {
  const project = projects.get(projectKey(shell.environmentId, shell.projectId)) ?? null;
  return {
    ref: { environmentId: shell.environmentId, threadId: shell.id },
    title: shell.title,
    status: threadStatusOf(shell),
    projectRef: project?.ref ?? null,
    projectName: project?.name ?? null,
    createdAt: shell.createdAt,
    updatedAt: shell.updatedAt,
    archived: shell.archivedAt !== null,
  };
}

const projectSummariesAtom = Atom.make((get): ReadonlyArray<ProjectSummary> =>
  get(environmentProjects.projectsAtom).map(toProjectSummary),
).pipe(Atom.withLabel("dynamic-host:projects"));

const projectsByKeyAtom = Atom.make(
  (get): ReadonlyMap<string, ProjectSummary> =>
    new Map(
      get(projectSummariesAtom).map((project) => [
        projectKey(project.ref.environmentId, project.ref.projectId),
        project,
      ]),
    ),
).pipe(Atom.withLabel("dynamic-host:projects-by-key"));

export const threadSummariesAtom = Atom.family((scope: "visible" | "all") =>
  Atom.make((get): ReadonlyArray<ThreadSummary> => {
    const shells = get(
      scope === "all"
        ? environmentThreadShells.threadShellsAtom
        : environmentThreadShells.visibleThreadShellsAtom,
    );
    const projects = get(projectsByKeyAtom);
    return shells.map((shell) => toThreadSummary(shell, projects));
  }).pipe(Atom.withLabel(`dynamic-host:threads:${scope}`)),
);

const toScopedThreadRef = (ref: ThreadRef) =>
  scopeThreadRef(ref.environmentId as EnvironmentId, ref.threadId as ThreadId);

const NO_THREAD_ATOM = Atom.make<ThreadSummary | null>(null).pipe(
  Atom.withLabel("dynamic-host:thread:none"),
);

const threadSummaryAtom = Atom.family((key: string) => {
  const [environmentId, threadId] = key.split("\u0000") as [string, string];
  const ref = toScopedThreadRef({ environmentId, threadId });
  return Atom.make((get): ThreadSummary | null => {
    const shell = get(environmentThreadShells.threadShellAtom(ref));
    return shell === null ? null : toThreadSummary(shell, get(projectsByKeyAtom));
  }).pipe(Atom.withLabel(`dynamic-host:thread:${key}`));
});

const threadAtomFor = (ref: ThreadRef | null) =>
  ref === null ? NO_THREAD_ATOM : threadSummaryAtom(`${ref.environmentId}\u0000${ref.threadId}`);

const NO_TEXT_ATOM = Atom.make<string | null>(null).pipe(Atom.withLabel("dynamic-host:text:none"));

const lastAssistantTextAtom = Atom.family((key: string) => {
  const [environmentId, threadId] = key.split("\u0000") as [string, string];
  const ref = toScopedThreadRef({ environmentId, threadId });
  return Atom.make((get): string | null => {
    const thread = get(environmentThreadDetails.threadAtom(ref));
    const items = thread?.projection.turnItems ?? [];
    for (let index = items.length - 1; index >= 0; index--) {
      const item = items[index]!;
      if (item.type === "assistant_message") return item.text;
    }
    return null;
  }).pipe(Atom.withLabel(`dynamic-host:last-assistant-text:${key}`));
});

export function useProjectSummaries(): ReadonlyArray<ProjectSummary> {
  return useAtomValue(projectSummariesAtom);
}

export function useThreadSummaryList(options?: ThreadSummaryOptions): ReadonlyArray<ThreadSummary> {
  const threads = useAtomValue(
    threadSummariesAtom(
      options?.scope === "visible" || options?.scope === undefined ? "visible" : "all",
    ),
  );
  const projectRef = options?.projectRef;
  if (options?.scope !== "running" && projectRef === undefined) return threads;
  return threads.filter(
    (thread) =>
      (options?.scope !== "running" || thread.status === "working") &&
      (projectRef === undefined ||
        (thread.projectRef?.environmentId === projectRef.environmentId &&
          thread.projectRef.projectId === projectRef.projectId)),
  );
}

export function useThreadSummary(ref: ThreadRef | null): ThreadSummary | null {
  return useAtomValue(threadAtomFor(ref));
}

function useRouteThreadRef(): ThreadRef | null {
  const params = useParams({ strict: false });
  const target = resolveThreadRouteTarget(params);
  return target?.kind === "server" ? target.threadRef : null;
}

export function useCurrentThreadSummary(): ThreadSummary | null {
  return useThreadSummary(useRouteThreadRef());
}

export function useCurrentProjectSummary(): ProjectSummary | null {
  const thread = useCurrentThreadSummary();
  const projects = useAtomValue(projectsByKeyAtom);
  const ref = thread?.projectRef;
  return ref ? (projects.get(projectKey(ref.environmentId, ref.projectId)) ?? null) : null;
}

export function useLastAssistantMessageText(ref: ThreadRef | null): string | null {
  return useAtomValue(
    ref === null
      ? NO_TEXT_ATOM
      : lastAssistantTextAtom(`${ref.environmentId}\u0000${ref.threadId}`),
  );
}

export function useRoutePathname(): { readonly pathname: string } {
  const pathname = useLocation({ select: (location) => location.pathname });
  return { pathname };
}

export function readThreadSummaries(): ReadonlyArray<ThreadSummary> {
  return appAtomRegistry.get(threadSummariesAtom("visible"));
}

export function subscribeThreadSummaries(listener: () => void): () => void {
  return appAtomRegistry.subscribe(threadSummariesAtom("visible"), listener);
}
