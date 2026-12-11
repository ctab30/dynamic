import {
  runAtomCommand,
  createEnvironmentRpcCommand,
  createEnvironmentRpcQueryAtomFamily,
  createEnvironmentRpcSubscriptionAtomFamily,
  type AtomCommandResult,
} from "@t3tools/client-runtime/state/runtime";
import {
  WS_METHODS,
  type DynamicCapability,
  type DynamicUiCommand,
  type DynamicUiCommandResult,
  type DynamicUiGetBundleResult,
  type DynamicUiReport,
  type DynamicUiStreamEvent,
  type EnvironmentId,
} from "@t3tools/contracts";
import type { Json } from "@t3tools/shared/dynamic/hostApi";
import * as Cause from "effect/Cause";
import * as Effect from "effect/Effect";
import { Atom } from "effect/reactivity";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";

import { connectionAtomRuntime } from "../connection/runtime";
import { appAtomRegistry } from "../rpc/atomRegistry";
import { localEnvironmentIdAtom } from "../state/primaryEnvironment";

/**
 * The `dynamicUi.*` RPCs (docs/dynamic/ENGINE_SPEC.md §8), always against the local environment:
 * mods belong to the machine running the app, never to a remote environment.
 * @public
 */
export const dynamicUiEnvironment = {
  command: createEnvironmentRpcCommand(connectionAtomRuntime, {
    label: "dynamic-ui:command",
    tag: WS_METHODS.dynamicUiCommand,
  }),
  getBundle: createEnvironmentRpcCommand(connectionAtomRuntime, {
    label: "dynamic-ui:get-bundle",
    tag: WS_METHODS.dynamicUiGetBundle,
  }),
  report: createEnvironmentRpcCommand(connectionAtomRuntime, {
    label: "dynamic-ui:report",
    tag: WS_METHODS.dynamicUiReport,
  }),
  storageGet: createEnvironmentRpcCommand(connectionAtomRuntime, {
    label: "dynamic-ui:storage-get",
    tag: WS_METHODS.dynamicUiStorageGet,
  }),
  storageSet: createEnvironmentRpcCommand(connectionAtomRuntime, {
    label: "dynamic-ui:storage-set",
    tag: WS_METHODS.dynamicUiStorageSet,
  }),
  /** A revision's source, for the code view. Revisions never change, so it stays fresh. */
  source: createEnvironmentRpcQueryAtomFamily(connectionAtomRuntime, {
    label: "dynamic-ui:source",
    tag: WS_METHODS.dynamicUiGetSource,
    staleTimeMs: Number.POSITIVE_INFINITY,
    idleTtlMs: 5 * 60_000,
  }),
};

const streamListeners = new Set<(event: DynamicUiStreamEvent) => void>();

/** Every stream event in order; an atom would only keep the latest. */
export function onDynamicUiStreamEvent(listener: (event: DynamicUiStreamEvent) => void) {
  streamListeners.add(listener);
  return () => {
    streamListeners.delete(listener);
  };
}

export const dynamicUiSubscription = createEnvironmentRpcSubscriptionAtomFamily(
  connectionAtomRuntime,
  {
    label: "dynamic-ui:subscribe",
    tag: WS_METHODS.subscribeDynamicUi,
    transform: (stream) =>
      stream.pipe(
        Stream.tap((event) =>
          Effect.sync(() => {
            for (const listener of streamListeners) listener(event);
          }),
        ),
      ),
  },
);

/**
 * Whether this client may run Dynamic commands (Keep, Remove, views…) on the local server.
 * @public
 */
export const dynamicUiCommandAllowedAtom = Atom.make((get) => {
  const environmentId = get(localEnvironmentIdAtom);
  return environmentId !== null && get(dynamicUiEnvironment.command.permissionAtom(environmentId));
}).pipe(Atom.withLabel("dynamic-ui:command-allowed"));

class DynamicUiUnavailableError extends Schema.TaggedError<DynamicUiUnavailableError>()(
  "DynamicUiUnavailableError",
  {},
) {}

const localEnvironment = (): EnvironmentId => {
  const environmentId = appAtomRegistry.get(localEnvironmentIdAtom);
  if (environmentId === null) throw new DynamicUiUnavailableError();
  return environmentId;
};

/**
 * Runs one Dynamic command on the local server. The index stream carries the new state.
 * @public
 */
export function runDynamicUiCommand(
  command: DynamicUiCommand,
): Promise<AtomCommandResult<DynamicUiCommandResult, unknown>> {
  return runAtomCommand(appAtomRegistry, dynamicUiEnvironment.command, {
    environmentId: localEnvironment(),
    input: command,
  });
}

async function unwrap<A>(result: Promise<AtomCommandResult<A, unknown>>): Promise<A> {
  const settled = await result;
  if (settled._tag === "Success") return settled.value;
  throw Cause.squash(settled.cause);
}

/** What the runtime needs from the server; tests swap in their own. */
export function createDynamicServerTransport(clientId: string) {
  return {
    getBundle: (hash: string): Promise<DynamicUiGetBundleResult> =>
      unwrap(
        runAtomCommand(appAtomRegistry, dynamicUiEnvironment.getBundle, {
          environmentId: localEnvironment(),
          input: { hash },
        }),
      ),
    report: (report: DynamicUiReport): void => {
      void runAtomCommand(
        appAtomRegistry,
        dynamicUiEnvironment.report,
        { environmentId: localEnvironment(), input: { clientId, report } },
        { reportFailure: false },
      );
    },
    storage: {
      get: async (modId: string): Promise<Readonly<Record<string, Json>>> =>
        (
          await unwrap(
            runAtomCommand(appAtomRegistry, dynamicUiEnvironment.storageGet, {
              environmentId: localEnvironment(),
              input: { modId },
            }),
          )
        ).values as Readonly<Record<string, Json>>,
      set: async (modId: string, key: string, value: Json): Promise<void> => {
        await unwrap(
          runAtomCommand(appAtomRegistry, dynamicUiEnvironment.storageSet, {
            environmentId: localEnvironment(),
            input: { modId, key, value },
          }),
        );
      },
    },
    allowForMod: async (modId: string, capability: DynamicCapability): Promise<void> => {
      await unwrap(
        runDynamicUiCommand({ _tag: "SetPolicy", capability, decision: "allow", modId }),
      );
    },
  };
}
