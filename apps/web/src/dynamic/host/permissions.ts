import {
  DynamicCapability,
  resolveDynamicCapabilityDecision,
  type DynamicModOrigin,
  type DynamicPolicies,
  type DynamicPolicyDecision,
} from "@t3tools/contracts";
import * as Schema from "effect/Schema";
import { msg } from "gt-react";

import { toastManager } from "../../components/ui/toast";
import { requestConfirmDialog } from "../../confirmDialog";
import { m } from "../../i18n/messages";
import { readLocalApi } from "../../localApi";

/**
 * Capability checks at call time (docs/dynamic/ENGINE_SPEC.md §9.6). They prevent accidents; mods
 * run with full access and these are not a sandbox. The server's policies are the source.
 */

export interface PermissionSubject {
  readonly modId: string;
  readonly modName: string;
  readonly originKind: DynamicModOrigin["kind"];
}

export interface PermissionServices {
  readonly policies: () => DynamicPolicies;
  /** Saves "Always allow for this mod". */
  readonly allowForMod: (modId: string, capability: DynamicCapability) => Promise<void>;
  readonly now?: () => number;
}

/** Thrown into mod code; the message is for the mod's author. */
export class DynamicPermissionError extends Schema.TaggedError<DynamicPermissionError>()(
  "DynamicPermissionError",
  { capability: DynamicCapability, message: Schema.String },
) {}

function capabilityDecision(
  services: PermissionServices,
  subject: PermissionSubject,
  capability: DynamicCapability,
): DynamicPolicyDecision {
  return resolveDynamicCapabilityDecision(services.policies(), {
    modId: subject.modId,
    originKind: subject.originKind,
    capability,
  });
}

/** For reads that cannot wait for a dialog, such as hooks: only `block` refuses. */
export function assertCapability(
  services: PermissionServices,
  subject: PermissionSubject,
  capability: DynamicCapability,
): void {
  if (capabilityDecision(services, subject, capability) === "block") {
    throw new DynamicPermissionError({
      capability,
      message: `${capability} is blocked for this mod in Settings, Dynamic, Permissions.`,
    });
  }
}

const ASK_LIMIT_PER_MINUTE = 5;

async function confirmWithUser(message: string): Promise<boolean> {
  const themed = requestConfirmDialog(message);
  if (themed) return themed;
  const local = readLocalApi();
  return local ? local.dialogs.confirm(message) : false;
}

export function createPermissionGate(services: PermissionServices) {
  const asks = new Map<string, number[]>();
  const approvedLoads = new Set<string>();
  const now = services.now ?? Date.now;

  const offerAlwaysAllow = (subject: PermissionSubject, capability: DynamicCapability) => {
    toastManager.add({
      type: "success",
      title: m(msg`Allowed once for ${{ mod: subject.modName }}`),
      actionProps: {
        children: m(msg("Always allow for this mod")),
        onClick: () => {
          void services.allowForMod(subject.modId, capability);
        },
      },
    });
  };

  return {
    /**
     * Resolves when the action may run. `ask` needs a click that just happened, at most five
     * prompts a minute per mod, and the user's yes.
     */
    async request(
      subject: PermissionSubject,
      capability: DynamicCapability,
      question: string,
    ): Promise<void> {
      const decision = capabilityDecision(services, subject, capability);
      if (decision === "allow") return;
      if (decision === "block") {
        throw new DynamicPermissionError({
          capability,
          message: `${capability} is blocked for this mod in Settings, Dynamic, Permissions.`,
        });
      }
      if (typeof navigator !== "undefined" && navigator.userActivation?.isActive === false) {
        throw new DynamicPermissionError({
          capability,
          message: `${capability} asks the user first, so it must run from a click or key press.`,
        });
      }
      const at = now();
      const recent = (asks.get(subject.modId) ?? []).filter((time) => at - time < 60_000);
      if (recent.length >= ASK_LIMIT_PER_MINUTE) {
        throw new DynamicPermissionError({
          capability,
          message: `This mod asked ${ASK_LIMIT_PER_MINUTE} times in a minute; wait before asking again.`,
        });
      }
      asks.set(subject.modId, [...recent, at]);
      if (!(await confirmWithUser(question))) {
        throw new DynamicPermissionError({ capability, message: "The user declined." });
      }
      offerAlwaysAllow(subject, capability);
    },

    /**
     * Imported mods that need full app access or the network ask before their first load. Answers
     * are kept for the session per revision. Resolves to the reason when the mod must not load.
     */
    async approveLoad(
      subject: PermissionSubject & { readonly revision: number },
      capabilities: ReadonlyArray<DynamicCapability>,
    ): Promise<string | null> {
      for (const capability of capabilities) {
        if (capability !== "internal" && capability !== "network") continue;
        const decision = capabilityDecision(services, subject, capability);
        if (decision === "allow") continue;
        if (decision === "block") {
          return m(msg`${{ capability }} is blocked in Settings, Dynamic, Permissions.`);
        }
        const key = `${subject.modId}@${subject.revision}:${capability}`;
        if (approvedLoads.has(key)) continue;
        const question =
          capability === "internal"
            ? m(msg`${{ mod: subject.modName }} wants full access to the app. Load it?`)
            : m(msg`${{ mod: subject.modName }} loads files from the internet. Load it?`);
        if (!(await confirmWithUser(question))) return m(msg("You chose not to load it."));
        approvedLoads.add(key);
      }
      return null;
    },
  };
}

export type PermissionGate = ReturnType<typeof createPermissionGate>;
