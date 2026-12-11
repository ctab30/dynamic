import type { HostEvents, ThreadStatus, ThreadSummary } from "@t3tools/shared/dynamic/hostApi";
import type { AtomRegistry } from "effect/reactivity";

import { threadSummariesAtom } from "./data";

/**
 * Host events (docs/dynamic/ENGINE_SPEC.md §5.1). Each source is watched only while some mod
 * listens: thread statuses from the thread list, route changes from the router.
 */

type Listener<K extends keyof HostEvents> = (payload: HostEvents[K]) => void;

export interface HostEventHub {
  on<K extends keyof HostEvents>(event: K, listener: Listener<K>): () => void;
  dispose(): void;
}

const threadKey = (thread: ThreadSummary) =>
  `${thread.ref.environmentId}\u0000${thread.ref.threadId}`;

export function createHostEventHub(input: {
  readonly registry: AtomRegistry.AtomRegistry;
  /** Calls back with each new pathname; returns its unsubscribe. Null without a router. */
  readonly subscribeRoute: ((listener: (pathname: string) => void) => () => void) | null;
}): HostEventHub {
  const listeners: { [K in keyof HostEvents]: Set<Listener<K>> } = {
    "thread.status": new Set(),
    "turn.completed": new Set(),
    "route.change": new Set(),
  };
  let stopThreads: (() => void) | null = null;
  let stopRoute: (() => void) | null = null;

  const emit = <K extends keyof HostEvents>(event: K, payload: HostEvents[K]) => {
    // Mod listeners arrive wrapped by the host, which reports their errors.
    for (const listener of listeners[event]) listener(payload);
  };

  const watchThreads = () => {
    let previous = new Map<string, ThreadStatus>(
      input.registry
        .get(threadSummariesAtom("all"))
        .map((thread) => [threadKey(thread), thread.status]),
    );
    return input.registry.subscribe(threadSummariesAtom("all"), (threads) => {
      const next = new Map<string, ThreadStatus>();
      for (const thread of threads) {
        const key = threadKey(thread);
        next.set(key, thread.status);
        const before = previous.get(key) ?? null;
        if (before === thread.status) continue;
        emit("thread.status", { ref: thread.ref, status: thread.status, previous: before });
        if (before === "working") emit("turn.completed", { ref: thread.ref });
      }
      previous = next;
    });
  };

  const sync = () => {
    const wantsThreads = listeners["thread.status"].size + listeners["turn.completed"].size > 0;
    if (wantsThreads && stopThreads === null) stopThreads = watchThreads();
    if (!wantsThreads && stopThreads !== null) {
      stopThreads();
      stopThreads = null;
    }
    const wantsRoute = listeners["route.change"].size > 0 && input.subscribeRoute !== null;
    if (wantsRoute && stopRoute === null) {
      stopRoute = input.subscribeRoute!((pathname) => emit("route.change", { pathname }));
    }
    if (!wantsRoute && stopRoute !== null) {
      stopRoute();
      stopRoute = null;
    }
  };

  return {
    on(event, listener) {
      const set = listeners[event] as Set<typeof listener>;
      set.add(listener);
      sync();
      return () => {
        set.delete(listener);
        sync();
      };
    },
    dispose() {
      for (const set of Object.values(listeners)) set.clear();
      sync();
    },
  };
}
