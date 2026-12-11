/**
 * DesktopUpdatePolicy - what the desktop updater may do. Dynamic turns it off outright instead of
 * reading the administrator's managed policy.
 *
 * @module DesktopUpdatePolicy
 */
import type { ManagedUpdatesMode } from "@t3tools/contracts";
import * as Context from "effect/Context";
import * as Layer from "effect/Layer";

export interface UpdatePolicy {
  readonly mode: ManagedUpdatesMode;
  readonly feedUrl: string | undefined;
  readonly allowNightly: boolean;
  /** Why the updater is restricted, shown in place of update actions; `null` when unmanaged. */
  readonly message: string | null;
}

export class DesktopUpdatePolicy extends Context.Service<DesktopUpdatePolicy, UpdatePolicy>()(
  "@t3tools/desktop/updates/DesktopUpdatePolicy",
) {}

export const unmanagedUpdatePolicy: UpdatePolicy = {
  mode: "auto",
  feedUrl: undefined,
  allowNightly: true,
  message: null,
};

/** Dynamic has no release feed, and any feed it could read would install T3 Code over it. */
const dynamicUpdatePolicy: UpdatePolicy = {
  mode: "off",
  feedUrl: undefined,
  allowNightly: true,
  message: "Dynamic does not update itself. Install a new build to update it.",
};

export const layer = Layer.succeed(DesktopUpdatePolicy, dynamicUpdatePolicy);

export const layerTest = (policy: UpdatePolicy = unmanagedUpdatePolicy) =>
  Layer.succeed(DesktopUpdatePolicy, policy);
