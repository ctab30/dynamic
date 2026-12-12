import {
  type DynamicClientSurface,
  type DynamicContributionMount,
  type DynamicCssMount,
  DYNAMIC_MOD_LIMITS,
  type DynamicMountClient,
  type DynamicLayoutWarning,
  type DynamicMountReport,
  type DynamicProbe,
  type DynamicProbeResult,
  type DynamicRuntimeError,
  DynamicUiError,
} from "@t3tools/contracts";
import * as Clock from "effect/Clock";
import * as Deferred from "effect/Deferred";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Queue from "effect/Queue";
import * as Ref from "effect/Ref";
import type * as Scope from "effect/Scope";

/**
 * Connected Dynamic clients, their mount and error reports, and probes addressed to one of them
 * (docs/dynamic/ENGINE_SPEC.md §7.2). Everything here is in memory: a restart forgets clients,
 * and they report again when they reconnect.
 */

export const DYNAMIC_MOUNT_WAIT_MS = 4_000;
/** After the first report, effect and async errors still have this long to arrive. */
const DYNAMIC_MOUNT_SETTLE_MS = 750;
const DYNAMIC_PROBE_WAIT_MS = 4_000;
const QUARANTINE_ERRORS = 3;
const QUARANTINE_WINDOW_MS = 60_000;
const REPORTS_PER_WINDOW = 60;
const REPORT_WINDOW_MS = 10_000;
const MAX_STORED_REPORTS = 500;

export interface DynamicClientInfo extends DynamicMountClient {
  readonly focusedAt: string | null;
  readonly connectedAt: number;
  /** The session holds AuthSettingsWriteScope, so its errors count toward quarantine. */
  readonly canWrite: boolean;
}

interface ClientEntry {
  info: DynamicClientInfo;
  /** One queue per open subscription; probes go to the newest. */
  readonly queues: Array<Queue.Queue<DynamicProbe>>;
  reportTimes: Array<number>;
}

interface StoredReport {
  mounted: {
    readonly contributions: ReadonlyArray<DynamicContributionMount>;
    readonly css: DynamicCssMount | null;
    readonly unstyledClasses: ReadonlyArray<string>;
    readonly layoutWarnings: DynamicMountReport["layoutWarnings"];
    readonly collisions: DynamicMountReport["collisions"];
  } | null;
  errors: Array<DynamicRuntimeError>;
}

interface MountWaiter {
  readonly clientId: string;
  readonly modId: string;
  readonly revision: number;
  readonly first: Deferred.Deferred<void>;
}

export interface ErrorsOutcome {
  /** The first errors seen for this revision: the mod's status turns to errored. */
  readonly newlyErrored: boolean;
  /** Set when this report crossed the quarantine threshold. */
  readonly quarantineReason: string | null;
}

const reportKey = (clientId: string, modId: string, revision: number) =>
  `${clientId}|${modId}|${revision}`;
const revisionKey = (modId: string, revision: number) => `${modId}@${revision}`;

/** Folds repeats of one error into its `count`, keeping the newest `limit` distinct errors. */
function mergeRuntimeErrors(
  existing: ReadonlyArray<DynamicRuntimeError>,
  incoming: ReadonlyArray<DynamicRuntimeError>,
  limit: number = DYNAMIC_MOD_LIMITS.reportErrors,
): Array<DynamicRuntimeError> {
  const merged = [...existing];
  for (const error of incoming) {
    const index = merged.findIndex(
      (candidate) =>
        candidate.phase === error.phase &&
        candidate.message === error.message &&
        candidate.file === error.file &&
        candidate.line === error.line,
    );
    const previous = index >= 0 ? merged[index] : undefined;
    if (previous === undefined) {
      merged.push(error);
      continue;
    }
    merged.splice(index, 1);
    merged.push({ ...previous, ...error, count: previous.count + error.count });
  }
  return merged.slice(-limit);
}

function summarize(
  stored: StoredReport | undefined,
): Omit<DynamicMountReport, "status" | "client"> {
  return {
    contributions: stored?.mounted?.contributions ?? [],
    errors: stored?.errors ?? [],
    ...(stored?.mounted?.css ? { css: stored.mounted.css } : {}),
    unstyledClasses: stored?.mounted?.unstyledClasses ?? [],
    layoutWarnings: stored?.mounted?.layoutWarnings ?? [],
    collisions: stored?.mounted?.collisions ?? [],
  };
}

function mountStatus(
  report: Omit<DynamicMountReport, "status" | "client">,
): DynamicMountReport["status"] {
  if (report.errors.length > 0 || report.contributions.some((entry) => entry.reason === "error")) {
    return "errors";
  }
  return report.contributions.every((entry) => entry.mounted) ? "mounted" : "partial";
}

export const makeProbeBroker = Effect.gen(function* () {
  const clients = new Map<string, ClientEntry>();
  const reports = new Map<string, StoredReport>();
  /** Errors by mod and revision across clients, for status and `ui_mod_status`. */
  const revisionErrors = new Map<string, Array<DynamicRuntimeError>>();
  const quarantineTimes = new Map<string, Array<number>>();
  const waiters = new Set<MountWaiter>();
  const probes = new Map<
    string,
    { clientId: string; reply: Deferred.Deferred<DynamicProbeResult> }
  >();
  const probeCounter = yield* Ref.make(0);

  const releaseWaiters = (clientId: string, modId: string, revision: number) =>
    Effect.forEach(
      [...waiters].filter(
        (waiter) =>
          waiter.clientId === clientId && waiter.modId === modId && waiter.revision === revision,
      ),
      (waiter) => Deferred.succeed(waiter.first, undefined),
      { discard: true },
    );

  const storedFor = (clientId: string, modId: string, revision: number): StoredReport => {
    const key = reportKey(clientId, modId, revision);
    const existing = reports.get(key);
    if (existing !== undefined) {
      // Refresh insertion order so eviction drops the stalest.
      reports.delete(key);
      reports.set(key, existing);
      return existing;
    }
    const created: StoredReport = { mounted: null, errors: [] };
    reports.set(key, created);
    if (reports.size > MAX_STORED_REPORTS) {
      const oldest = reports.keys().next().value;
      if (oldest !== undefined) reports.delete(oldest);
    }
    return created;
  };

  /** The most recently focused visible client, else the most recently connected one. */
  const pickClient = (clientId?: string): DynamicClientInfo | null => {
    if (clientId !== undefined) return clients.get(clientId)?.info ?? null;
    const all = [...clients.values()].map((entry) => entry.info);
    const visible = all
      .filter((info) => info.visible)
      .toSorted(
        (a, b) =>
          (b.focusedAt ?? "").localeCompare(a.focusedAt ?? "") || b.connectedAt - a.connectedAt,
      );
    return visible[0] ?? all.toSorted((a, b) => b.connectedAt - a.connectedAt)[0] ?? null;
  };

  const toMountClient = (info: DynamicClientInfo): DynamicMountClient => ({
    clientId: info.clientId,
    surface: info.surface,
    route: info.route,
    visible: info.visible,
  });

  /** Registers a subscription for the scope's lifetime; probes for the client arrive on the queue. */
  const connect = Effect.fnUntraced(function* (input: {
    readonly clientId: string;
    readonly surface: DynamicClientSurface;
    readonly visible: boolean;
    readonly canWrite: boolean;
  }): Effect.fn.Return<Queue.Queue<DynamicProbe>, never, Scope.Scope> {
    const queue = yield* Queue.unbounded<DynamicProbe>();
    const now = yield* Clock.currentTimeMillis;
    yield* Effect.acquireRelease(
      Effect.sync(() => {
        const existing = clients.get(input.clientId);
        if (existing !== undefined) {
          existing.queues.push(queue);
          existing.info = {
            ...existing.info,
            surface: input.surface,
            visible: input.visible,
            canWrite: input.canWrite,
            connectedAt: now,
          };
          return;
        }
        clients.set(input.clientId, {
          info: {
            clientId: input.clientId,
            surface: input.surface,
            visible: input.visible,
            route: "/",
            focusedAt: null,
            connectedAt: now,
            canWrite: input.canWrite,
          },
          queues: [queue],
          reportTimes: [],
        });
      }),
      () =>
        Effect.sync(() => {
          const entry = clients.get(input.clientId);
          if (entry === undefined) return;
          const index = entry.queues.indexOf(queue);
          if (index >= 0) entry.queues.splice(index, 1);
          if (entry.queues.length === 0) clients.delete(input.clientId);
        }),
    );
    return queue;
  });

  /** False when the client sent more reports than the window allows; the report is dropped. */
  const admit = Effect.fnUntraced(function* (clientId: string) {
    const entry = clients.get(clientId);
    if (entry === undefined) return true;
    const now = yield* Clock.currentTimeMillis;
    entry.reportTimes = entry.reportTimes.filter((at) => now - at < REPORT_WINDOW_MS);
    if (entry.reportTimes.length >= REPORTS_PER_WINDOW) return false;
    entry.reportTimes.push(now);
    return true;
  });

  const presence = (
    clientId: string,
    input: { readonly visible: boolean; readonly focusedAt: string | null; readonly route: string },
  ) =>
    Effect.sync(() => {
      const entry = clients.get(clientId);
      if (entry === undefined) return;
      entry.info = { ...entry.info, ...input };
    });

  const recordMounted = Effect.fnUntraced(function* (
    clientId: string,
    input: {
      readonly modId: string;
      readonly revision: number;
      readonly contributions: ReadonlyArray<DynamicContributionMount>;
      readonly css: DynamicCssMount | null;
      readonly unstyledClasses: ReadonlyArray<string>;
      readonly layoutWarnings?: ReadonlyArray<DynamicLayoutWarning> | undefined;
      readonly collisions?: ReadonlyArray<DynamicLayoutWarning> | undefined;
    },
  ) {
    const stored = storedFor(clientId, input.modId, input.revision);
    stored.mounted = {
      contributions: input.contributions,
      css: input.css,
      unstyledClasses: input.unstyledClasses,
      layoutWarnings: input.layoutWarnings ?? [],
      collisions: input.collisions ?? [],
    };
    yield* releaseWaiters(clientId, input.modId, input.revision);
  });

  const recordErrors = Effect.fnUntraced(function* (
    clientId: string,
    input: {
      readonly modId: string;
      readonly revision: number;
      readonly errors: ReadonlyArray<DynamicRuntimeError>;
    },
  ): Effect.fn.Return<ErrorsOutcome> {
    if (input.errors.length === 0) return { newlyErrored: false, quarantineReason: null };
    const stored = storedFor(clientId, input.modId, input.revision);
    stored.errors = mergeRuntimeErrors(stored.errors, input.errors);
    const key = revisionKey(input.modId, input.revision);
    const previous = revisionErrors.get(key) ?? [];
    revisionErrors.set(key, mergeRuntimeErrors(previous, input.errors));
    yield* releaseWaiters(clientId, input.modId, input.revision);

    // Only sessions that may change the live set can take a mod out of it for everyone.
    let quarantineReason: string | null = null;
    if (clients.get(clientId)?.info.canWrite === true) {
      const now = yield* Clock.currentTimeMillis;
      const occurrences = input.errors.reduce((total, error) => total + error.count, 0);
      const times = (quarantineTimes.get(key) ?? []).filter(
        (at) => now - at < QUARANTINE_WINDOW_MS,
      );
      for (let index = 0; index < occurrences; index += 1) times.push(now);
      quarantineTimes.set(key, times.slice(-QUARANTINE_ERRORS * 4));
      if (times.length >= QUARANTINE_ERRORS) {
        const first = input.errors[0];
        quarantineReason =
          `${times.length} errors within a minute${first ? `: ${first.message}` : ""}`.slice(
            0,
            2000,
          );
      }
    }
    return { newlyErrored: previous.length === 0, quarantineReason };
  });

  const clearErrors = (modId: string) =>
    Effect.sync(() => {
      for (const key of [...revisionErrors.keys(), ...quarantineTimes.keys()]) {
        if (key.startsWith(`${modId}@`)) {
          revisionErrors.delete(key);
          quarantineTimes.delete(key);
        }
      }
      for (const [key, stored] of reports) {
        if (key.split("|")[1] === modId) stored.errors = [];
      }
    });

  const errorsFor = (modId: string, revision: number): ReadonlyArray<DynamicRuntimeError> =>
    revisionErrors.get(revisionKey(modId, revision)) ?? [];

  /**
   * Waits for the target client to report `(modId, revision)` (docs/dynamic/ENGINE_SPEC.md §7.2):
   * reports that arrived before the call count, so publish-then-wait cannot miss a fast client.
   */
  const awaitMount = Effect.fn("DynamicUi.awaitMount")(function* (
    modId: string,
    revision: number,
    timeoutMs: number = DYNAMIC_MOUNT_WAIT_MS,
  ) {
    const target = pickClient();
    if (target === null) {
      return {
        status: "no_client",
        contributions: [],
        errors: [],
        unstyledClasses: [],
      } satisfies DynamicMountReport as DynamicMountReport;
    }
    const started = yield* Clock.currentTimeMillis;
    const waiter: MountWaiter = {
      clientId: target.clientId,
      modId,
      revision,
      first: yield* Deferred.make<void>(),
    };
    const key = reportKey(target.clientId, modId, revision);
    const arrived = reports.get(key);
    if (arrived !== undefined && (arrived.mounted !== null || arrived.errors.length > 0)) {
      yield* Deferred.succeed(waiter.first, undefined);
    }
    waiters.add(waiter);
    const reported = yield* Deferred.await(waiter.first).pipe(
      Effect.timeoutOption(Duration.millis(timeoutMs)),
      Effect.ensuring(Effect.sync(() => waiters.delete(waiter))),
    );
    const client = toMountClient(clients.get(target.clientId)?.info ?? target);
    if (Option.isNone(reported)) {
      return {
        status: "timeout",
        client,
        ...summarize(reports.get(key)),
      } satisfies DynamicMountReport as DynamicMountReport;
    }
    const elapsed = (yield* Clock.currentTimeMillis) - started;
    const settle = Math.min(DYNAMIC_MOUNT_SETTLE_MS, Math.max(0, timeoutMs - elapsed));
    if (settle > 0) yield* Effect.sleep(Duration.millis(settle));
    const summary = summarize(reports.get(key));
    const latestClient = toMountClient(clients.get(target.clientId)?.info ?? target);
    if (reports.get(key)?.mounted === null && summary.errors.length === 0) {
      return {
        status: "timeout",
        client: latestClient,
        ...summary,
      } satisfies DynamicMountReport as DynamicMountReport;
    }
    return {
      status: mountStatus(summary),
      client: latestClient,
      ...summary,
    } satisfies DynamicMountReport as DynamicMountReport;
  });

  const probe = Effect.fn("DynamicUi.probe")(function* (input: {
    readonly clientId?: string | undefined;
    readonly request: Omit<DynamicProbe, "probeId">;
    readonly timeoutMs?: number | undefined;
  }) {
    const target = pickClient(input.clientId);
    const entry = target === null ? undefined : clients.get(target.clientId);
    const queue = entry?.queues.at(-1);
    if (target === null || queue === undefined) {
      return yield* new DynamicUiError({
        code: "E_UNAVAILABLE",
        message:
          input.clientId === undefined
            ? "No Dynamic window is connected."
            : `Client ${input.clientId} is not connected.`,
      });
    }
    const counter = yield* Ref.updateAndGet(probeCounter, (value) => value + 1);
    const probeId = `p${counter}-${(yield* Clock.currentTimeMillis).toString(36)}`;
    const reply = yield* Deferred.make<DynamicProbeResult>();
    probes.set(probeId, { clientId: target.clientId, reply });
    yield* Queue.offer(queue, { probeId, ...input.request });
    const result = yield* Deferred.await(reply).pipe(
      Effect.timeoutOption(Duration.millis(input.timeoutMs ?? DYNAMIC_PROBE_WAIT_MS)),
      Effect.ensuring(Effect.sync(() => probes.delete(probeId))),
    );
    if (Option.isNone(result)) {
      return yield* new DynamicUiError({
        code: "E_UNAVAILABLE",
        message: "The Dynamic window did not answer in time. It may be hidden or busy.",
      });
    }
    return result.value;
  });

  const reply = (clientId: string, probeId: string, result: DynamicProbeResult) =>
    Effect.suspend(() => {
      const pending = probes.get(probeId);
      // A probe is answered only by the client it was sent to.
      if (pending === undefined || pending.clientId !== clientId) return Effect.void;
      return Deferred.succeed(pending.reply, result).pipe(Effect.asVoid);
    });

  const mountReports = (modId: string, revision: number) =>
    [...clients.values()].flatMap((entry) => {
      const stored = reports.get(reportKey(entry.info.clientId, modId, revision));
      if (stored === undefined) return [];
      const summary = summarize(stored);
      return [{ client: toMountClient(entry.info), status: mountStatus(summary), ...summary }];
    });

  return {
    connect,
    admit,
    presence,
    recordMounted,
    recordErrors,
    clearErrors,
    errorsFor,
    awaitMount,
    probe,
    reply,
    mountReports,
    clients: () => [...clients.values()].map((entry) => entry.info),
    pickClient,
  };
});

export type ProbeBroker = Effect.Success<typeof makeProbeBroker>;
