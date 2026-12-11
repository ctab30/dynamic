import {
  hasUnseenCompletion,
  resolveThreadListRowStatus,
  type ThreadListStatus,
} from "@t3tools/client-runtime/state/thread-status";
import { msg, type Msg } from "gt-react";

import type { SidebarThreadSummary } from "../../types";
import { isLatestRunSettled } from "../../session-logic";

/**
 * One status language for the sidebar, the command palette and the chat header (design doctrine
 * §5). Each kind has its own glyph shape, so status never rests on color alone (R11).
 *
 * `idle` is "finished and seen": the absence of a glyph is the status.
 */
export type ThreadStatusKind =
  | "working"
  | "approval"
  | "input"
  | "plan"
  | "done"
  | "failed"
  | "waiting"
  | "connecting"
  | "offline"
  | "limited"
  | "request"
  | "woke"
  | "idle";

export interface ResolvedThreadStatus {
  readonly kind: ThreadStatusKind;
  /** A `msg()` string for the tooltip, header and accessible name; render it with `useMessages()`. */
  readonly words: string | Msg;
  /** The thread waits on the user: its glyph takes the accent and its title weight 600. */
  readonly needsYou: boolean;
  /** Something here is new for the user: its title takes weight 600. */
  readonly unseen: boolean;
}

export interface ThreadStatusFacts {
  /** The row status from `resolveThreadListRowStatus`. */
  readonly listStatus: ThreadListStatus;
  /** A finished run the user has not opened since. */
  readonly isUnread: boolean;
  /** A snooze ended and the user has not looked since. */
  readonly isWoke: boolean;
  /** A plan-mode turn settled with a proposed plan to act on. */
  readonly planReady: boolean;
  /** The run works toward an active goal. */
  readonly goalActive?: boolean | undefined;
}

export const THREAD_STATUS_WORDS = {
  working: msg({ context: "thread status" })`Working`,
  preparing: msg({ context: "thread status: the agent's environment is being set up" })`Setting up`,
  goal: msg({ context: "thread status: working toward a goal" })`Working on a goal`,
  approval: msg({ context: "thread status" })`Waiting for your approval`,
  input: msg({ context: "thread status" })`Waiting for your answer`,
  plan: msg({ context: "thread status" })`Plan ready for review`,
  done: msg({ context: "thread status: the run finished and is unseen" })`Finished`,
  failed: msg({ context: "thread status" })`Failed`,
  waiting: msg({ context: "thread status: waiting on another thread or background work" })`Waiting`,
  connecting: msg({ context: "thread status" })`Connecting`,
  reconnecting: msg({ context: "thread status" })`Reconnecting`,
  offline: msg({ context: "thread status" })`Offline`,
  limited: msg({
    context: "thread status: the provider's usage limit stopped the run",
  })`Usage limit reached`,
  request: msg({ context: "thread status: a guest sent a request" })`Guest request waiting`,
  woke: msg({ context: "thread status: a snoozed thread came back" })`Snooze ended`,
  idle: msg({ context: "thread status: finished and already seen" })`Finished`,
} as const;

function status(
  kind: ThreadStatusKind,
  words: string | Msg,
  flags: { needsYou?: boolean; unseen?: boolean } = {},
): ResolvedThreadStatus {
  const needsYou = flags.needsYou ?? false;
  return { kind, words, needsYou, unseen: flags.unseen ?? needsYou };
}

/** Maps the facts a row already knows to one status. Order is the doctrine's precedence. */
export function resolveThreadStatus(facts: ThreadStatusFacts): ResolvedThreadStatus {
  switch (facts.listStatus) {
    case "approval":
      return status("approval", THREAD_STATUS_WORDS.approval, { needsYou: true });
    case "input":
      return status("input", THREAD_STATUS_WORDS.input, { needsYou: true });
    case "request":
      return status("request", THREAD_STATUS_WORDS.request, { needsYou: true });
    case "connecting":
      return status("connecting", THREAD_STATUS_WORDS.connecting);
    case "reconnecting":
      return status("connecting", THREAD_STATUS_WORDS.reconnecting);
    case "offline":
      return status("offline", THREAD_STATUS_WORDS.offline);
    case "preparing":
      return status("working", THREAD_STATUS_WORDS.preparing);
    case "working":
      return status(
        "working",
        facts.goalActive ? THREAD_STATUS_WORDS.goal : THREAD_STATUS_WORDS.working,
      );
    case "waiting":
      return status("waiting", THREAD_STATUS_WORDS.waiting);
    case "limited":
      return status("limited", THREAD_STATUS_WORDS.limited, { unseen: true });
    case "failed":
      return status("failed", THREAD_STATUS_WORDS.failed, { unseen: true });
    case "ready":
      if (facts.planReady) return status("plan", THREAD_STATUS_WORDS.plan, { needsYou: true });
      if (facts.isWoke) return status("woke", THREAD_STATUS_WORDS.woke, { unseen: true });
      if (facts.isUnread) return status("done", THREAD_STATUS_WORDS.done, { unseen: true });
      return status("idle", THREAD_STATUS_WORDS.idle);
  }
}

export type ThreadStatusThread = Pick<
  SidebarThreadSummary,
  | "hasPendingApprovals"
  | "hasPendingUserInput"
  | "pendingSubagentRequest"
  | "pendingGuestMessageCount"
  | "runtime"
  | "blockedOnThreadWait"
  | "connectionPhase"
  | "remoteWorking"
  | "pendingBackgroundTasks"
  | "latestRun"
  | "interactionMode"
  | "hasActionableProposedPlan"
> & {
  readonly lastVisitedAt?: string | null | undefined;
  readonly goal?: SidebarThreadSummary["goal"] | undefined;
};

/** Whether a settled plan-mode turn left a plan to review. Mirrors the palette's old pill. */
export function hasPlanReadyPrompt(thread: ThreadStatusThread): boolean {
  return (
    !thread.hasPendingUserInput &&
    thread.interactionMode === "plan" &&
    isLatestRunSettled(thread.latestRun, thread.runtime) &&
    thread.hasActionableProposedPlan === true
  );
}

/** Resolves a thread shell's status. `lastVisitedAt` must already merge the local visit time. */
export function resolveThreadStatusOf(
  thread: ThreadStatusThread,
  options: { readonly isWoke?: boolean } = {},
): ResolvedThreadStatus {
  const listStatus = resolveThreadListRowStatus(thread);
  return resolveThreadStatus({
    listStatus,
    isUnread: hasUnseenCompletion(thread),
    isWoke: options.isWoke ?? false,
    planReady: listStatus === "ready" && hasPlanReadyPrompt(thread),
    goalActive: thread.goal?.status === "active",
  });
}

const STRENGTH: Record<ThreadStatusKind, number> = {
  approval: 9,
  input: 9,
  request: 9,
  plan: 8,
  failed: 7,
  limited: 6,
  working: 5,
  waiting: 4,
  connecting: 3,
  offline: 3,
  done: 2,
  woke: 1,
  idle: 0,
};

/**
 * A collapsed project shows its children's strongest status: needs you, then failed, then working
 * (doctrine §5). Returns null when nothing beats "idle".
 */
export function strongestThreadStatus(
  statuses: Iterable<ResolvedThreadStatus>,
): ResolvedThreadStatus | null {
  let strongest: ResolvedThreadStatus | null = null;
  for (const candidate of statuses) {
    if (STRENGTH[candidate.kind] === 0) continue;
    if (strongest === null || STRENGTH[candidate.kind] > STRENGTH[strongest.kind]) {
      strongest = candidate;
    }
  }
  return strongest;
}
