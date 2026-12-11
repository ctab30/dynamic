import type { ThreadListStatus } from "@t3tools/client-runtime/state/thread-status";
import { ProviderInstanceId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import type { Thread } from "../../types";
import { resolveThreadStatusPill } from "../Sidebar.logic";
import {
  resolveThreadStatus,
  resolveThreadStatusOf,
  strongestThreadStatus,
  THREAD_STATUS_WORDS,
  type ThreadStatusKind,
  type ThreadStatusThread,
} from "./resolveThreadStatus";

const latestRun = (
  status: NonNullable<Thread["latestRun"]>["status"] = "completed",
): NonNullable<Thread["latestRun"]> => ({
  runId: "turn-1" as never,
  status,
  assistantMessageId: null,
  requestedAt: "2026-03-09T10:00:00.000Z",
  startedAt: "2026-03-09T10:00:00.000Z",
  completedAt: "2026-03-09T10:05:00.000Z",
});

const runtime = (status: NonNullable<ThreadStatusThread["runtime"]>["status"]) =>
  ({
    status,
    providerName: "Codex",
    providerInstanceId: ProviderInstanceId.make("codex"),
    activeRunId: status === "running" ? ("turn-1" as never) : null,
    lastError: null,
    updatedAt: "2026-03-09T10:00:00.000Z",
  }) as NonNullable<ThreadStatusThread["runtime"]>;

const base: ThreadStatusThread = {
  hasActionableProposedPlan: false,
  hasPendingApprovals: false,
  hasPendingUserInput: false,
  pendingSubagentRequest: null,
  pendingGuestMessageCount: 0,
  interactionMode: "default",
  latestRun: null,
  runtime: null,
  blockedOnThreadWait: false,
  connectionPhase: "connected",
  remoteWorking: false,
  pendingBackgroundTasks: [],
  lastVisitedAt: undefined,
} as unknown as ThreadStatusThread;

const facts = (
  listStatus: ThreadListStatus,
  extra: Partial<Parameters<typeof resolveThreadStatus>[0]> = {},
) =>
  resolveThreadStatus({ listStatus, isUnread: false, isWoke: false, planReady: false, ...extra });

describe("resolveThreadStatus", () => {
  it.each([
    ["approval", "approval", true],
    ["input", "input", true],
    ["request", "request", true],
    ["connecting", "connecting", false],
    ["reconnecting", "connecting", false],
    ["offline", "offline", false],
    ["preparing", "working", false],
    ["working", "working", false],
    ["waiting", "waiting", false],
    ["failed", "failed", false],
    ["limited", "limited", false],
    ["ready", "idle", false],
  ] as const)("maps the row status %s to %s", (listStatus, kind, needsYou) => {
    const resolved = facts(listStatus);
    expect(resolved.kind).toBe(kind);
    expect(resolved.needsYou).toBe(needsYou);
  });

  it("orders a settled thread: plan, then woke, then unseen, then nothing", () => {
    expect(facts("ready", { planReady: true, isWoke: true, isUnread: true }).kind).toBe("plan");
    expect(facts("ready", { isWoke: true, isUnread: true }).kind).toBe("woke");
    expect(facts("ready", { isUnread: true }).kind).toBe("done");
    expect(facts("ready").kind).toBe("idle");
  });

  it("marks new things unseen so the title takes weight 600", () => {
    for (const kind of ["approval", "input", "request", "failed", "limited"] as const) {
      expect(facts(kind).unseen).toBe(true);
    }
    expect(facts("ready", { isUnread: true }).unseen).toBe(true);
    expect(facts("ready", { isWoke: true }).unseen).toBe(true);
    expect(facts("working").unseen).toBe(false);
    expect(facts("ready").unseen).toBe(false);
  });

  it("says what a working thread is doing", () => {
    expect(facts("preparing").words).toBe(THREAD_STATUS_WORDS.preparing);
    expect(facts("working", { goalActive: true }).words).toBe(THREAD_STATUS_WORDS.goal);
    expect(facts("working").words).toBe(THREAD_STATUS_WORDS.working);
  });
});

describe("resolveThreadStatusOf agrees with the palette's old pill", () => {
  // Every old pill label lands on one kind, so the sidebar, palette and header say the same thing.
  const pillKind: Record<string, ThreadStatusKind[]> = {
    "Pending Approval": ["approval"],
    "Awaiting Input": ["input"],
    "Guest Request": ["request"],
    Connecting: ["connecting", "working"],
    Reconnecting: ["connecting"],
    Offline: ["offline"],
    Working: ["working"],
    Waiting: ["waiting"],
    Failed: ["failed"],
    "Plan Ready": ["plan"],
    Completed: ["done"],
  };

  const cases: Array<[string, ThreadStatusThread]> = [
    ["approval", { ...base, runtime: runtime("running"), hasPendingApprovals: true }],
    ["input", { ...base, runtime: runtime("running"), hasPendingUserInput: true }],
    ["guest", { ...base, pendingGuestMessageCount: 2 }],
    ["connecting", { ...base, runtime: runtime("running"), connectionPhase: "connecting" }],
    ["reconnecting", { ...base, runtime: runtime("running"), connectionPhase: "reconnecting" }],
    ["offline", { ...base, runtime: runtime("running"), connectionPhase: "offline" }],
    ["working", { ...base, runtime: runtime("running") }],
    ["preparing", { ...base, runtime: runtime("preparing") }],
    ["blocked", { ...base, runtime: runtime("running"), blockedOnThreadWait: true }],
    [
      "failed",
      {
        ...base,
        latestRun: latestRun("failed"),
        lastVisitedAt: "2026-03-09T10:04:00.000Z",
        runtime: { ...runtime("failed"), lastError: "Provider turn failed." },
      },
    ],
    [
      "plan",
      {
        ...base,
        interactionMode: "plan",
        hasActionableProposedPlan: true,
        latestRun: latestRun(),
        runtime: runtime("completed"),
      },
    ],
    [
      "completed",
      {
        ...base,
        latestRun: latestRun(),
        lastVisitedAt: "2026-03-09T10:04:00.000Z",
        runtime: runtime("completed"),
      },
    ],
  ];

  it.each(cases)("%s", (_name, thread) => {
    const pill = resolveThreadStatusPill({ thread: thread as never });
    const resolved = resolveThreadStatusOf(thread);
    expect(pill).not.toBeNull();
    expect(pillKind[pill!.label]).toContain(resolved.kind);
  });

  it("shows nothing for a finished thread the user has seen", () => {
    const seen = {
      ...base,
      latestRun: latestRun(),
      lastVisitedAt: "2026-03-09T10:06:00.000Z",
      runtime: runtime("completed"),
    };
    expect(resolveThreadStatusPill({ thread: seen as never })).toBeNull();
    expect(resolveThreadStatusOf(seen).kind).toBe("idle");
  });
});

describe("strongestThreadStatus", () => {
  it("prefers needs you, then failed, then working, and skips idle", () => {
    const of = (...kinds: ThreadListStatus[]) => strongestThreadStatus(kinds.map((k) => facts(k)));
    expect(of("working", "failed", "approval")?.kind).toBe("approval");
    expect(of("working", "failed")?.kind).toBe("failed");
    expect(of("ready", "working")?.kind).toBe("working");
    expect(of("ready", "ready")).toBeNull();
  });
});
