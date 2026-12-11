import { useAtomValue } from "@effect/atom-react";
import {
  type AtomCommandResult,
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import {
  type DynamicUiCommand,
  type DynamicUiCommandResult,
  DynamicUiError,
  type DynamicUiGetSourceResult,
} from "@t3tools/contracts";
import * as Schema from "effect/Schema";
import { msg } from "gt-react";
import { createContext, useContext } from "react";

import { m } from "../../i18n/messages";
import { localEnvironmentIdAtom } from "../../state/primaryEnvironment";
import { useAtomCommand } from "../../state/use-atom-command";
import { dynamicUiCommandAllowedAtom, dynamicUiEnvironment } from "../commands";

/*
 * What the UX asks of the engine, as plain promises with translated failures. The app uses the
 * local environment's `dynamicUi*` RPCs; tests pass their own engine through the context.
 */

export interface DynamicCommandFailure {
  readonly code: DynamicUiError["code"] | null;
  readonly message: string;
  readonly error: DynamicUiError | null;
}

export type DynamicOutcome<A> =
  | { readonly ok: true; readonly value: A }
  | { readonly ok: false; readonly failure: DynamicCommandFailure };

/** Everything the UX asks of the engine. Tests and stories pass their own through context. */
export interface DynamicUxEngine {
  readonly canWrite: boolean;
  readonly command: (command: DynamicUiCommand) => Promise<DynamicOutcome<DynamicUiCommandResult>>;
  readonly getSource: (
    modId: string,
    revision: number,
  ) => Promise<DynamicOutcome<DynamicUiGetSourceResult>>;
}

export const DynamicUxEngineContext = createContext<DynamicUxEngine | null>(null);

function noEnvironmentFailure(): DynamicCommandFailure {
  return {
    code: "E_UNAVAILABLE",
    message: m(msg("This window is not connected to its own environment.")),
    error: null,
  };
}

const isDynamicUiError = Schema.is(DynamicUiError);

function toFailure(cause: unknown): DynamicCommandFailure {
  if (isDynamicUiError(cause)) return { code: cause.code, message: cause.message, error: cause };
  if (cause instanceof Error) return { code: null, message: cause.message, error: null };
  return { code: null, message: String(cause), error: null };
}

function settle<A, E>(result: AtomCommandResult<A, E>): DynamicOutcome<A> {
  if (result._tag === "Success") return { ok: true, value: result.value };
  if (isAtomCommandInterrupted(result)) {
    return { ok: false, failure: { code: null, message: m(msg("Cancelled.")), error: null } };
  }
  return { ok: false, failure: toFailure(squashAtomCommandFailure(result)) };
}

export function useDynamicUxEngine(): DynamicUxEngine {
  const provided = useContext(DynamicUxEngineContext);
  const environmentId = useAtomValue(localEnvironmentIdAtom);
  const canWrite = useAtomValue(dynamicUiCommandAllowedAtom);
  const runCommand = useAtomCommand(dynamicUiEnvironment.command, { reportFailure: false });
  const runGetSource = useAtomCommand(dynamicUiEnvironment.getSource, { reportFailure: false });
  if (provided) return provided;
  return {
    canWrite,
    command: async (input) => {
      if (environmentId === null) return { ok: false, failure: noEnvironmentFailure() };
      return settle(await runCommand({ environmentId, input }));
    },
    getSource: async (modId, revision) => {
      if (environmentId === null) return { ok: false, failure: noEnvironmentFailure() };
      return settle(await runGetSource({ environmentId, input: { modId, revision } }));
    },
  };
}
