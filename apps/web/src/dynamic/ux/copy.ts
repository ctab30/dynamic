import type {
  DynamicCapability,
  DynamicDraftOpKind,
  DynamicPolicyDecision,
} from "@t3tools/contracts";
import { msg, type Msg } from "gt-react";

import type { DynamicMotionSetting } from "../motion/preference";
import type { BoxlessKind, LibraryModStatus } from "./logic";

export const MOD_STATUS_LABELS: Readonly<Record<LibraryModStatus, string | Msg>> = {
  live: msg({ context: "dynamic ui mod status" })`Live`,
  kept: msg({ context: "dynamic ui mod status" })`Kept`,
  pending: msg({ context: "dynamic ui mod status, not saved yet" })`Unsaved`,
  errored: msg({ context: "dynamic ui mod status" })`Failed`,
  quarantined: msg({ context: "dynamic ui mod status" })`Paused after errors`,
  disabled: msg({ context: "dynamic ui mod status" })`Turned off`,
  saved: msg({ context: "dynamic ui mod status, in a view that is not active" })`Saved`,
};

export const DRAFT_OP_LABELS: Readonly<Record<DynamicDraftOpKind, string | Msg>> = {
  add: msg({ context: "dynamic ui unsaved change kind" })`Added`,
  update: msg({ context: "dynamic ui unsaved change kind" })`Updated`,
  remove: msg({ context: "dynamic ui unsaved change kind" })`Removed`,
};

export const BOXLESS_LABELS: Readonly<Record<BoxlessKind, string | Msg>> = {
  styles: msg({ context: "dynamic ui mod part" })`Styles`,
  behavior: msg({ context: "dynamic ui mod part" })`Behavior`,
  props: msg({ context: "dynamic ui mod part" })`Changed settings`,
  command: msg({ context: "dynamic ui mod part" })`Command`,
  settings: msg({ context: "dynamic ui mod part" })`Settings`,
};

export const CAPABILITY_ORDER: ReadonlyArray<DynamicCapability> = [
  "threads.read",
  "projects.read",
  "navigate",
  "storage",
  "thread.send",
  "thread.create",
  "thread.manage",
  "network",
  "internal",
];

export const CAPABILITY_LABELS: Readonly<Record<DynamicCapability, string | Msg>> = {
  "threads.read": msg("Read threads"),
  "projects.read": msg("Read projects"),
  navigate: msg("Open pages and threads"),
  storage: msg("Save its own data"),
  "thread.send": msg("Send messages"),
  "thread.create": msg("Start threads"),
  "thread.manage": msg("Change threads"),
  network: msg("Use the network"),
  internal: msg("Full app access"),
};

export const CAPABILITY_DESCRIPTIONS: Readonly<Record<DynamicCapability, string | Msg>> = {
  "threads.read": msg("Thread titles, status and the latest reply."),
  "projects.read": msg("Project names and folders."),
  navigate: msg("Moves between pages, threads and settings."),
  storage: msg("Keeps a small amount of data on this machine's server."),
  "thread.send": msg("Sends a message to an agent as you."),
  "thread.create": msg("Starts a new thread as you."),
  "thread.manage": msg("Renames, archives or settles threads."),
  network: msg("Loads remote images and fonts or calls other servers."),
  internal: msg("Uses any part of the app directly, including the desktop bridge."),
};

export const POLICY_LABELS: Readonly<Record<DynamicPolicyDecision, string | Msg>> = {
  allow: msg({ context: "dynamic ui permission choice" })`Allow`,
  ask: msg({ context: "dynamic ui permission choice" })`Ask`,
  block: msg({ context: "dynamic ui permission choice" })`Block`,
};

export const MOTION_SETTING_LABELS: Readonly<Record<DynamicMotionSetting, string | Msg>> = {
  on: msg({ context: "dynamic ui motion setting" })`Full`,
  reduced: msg({ context: "dynamic ui motion setting" })`Reduced`,
  off: msg({ context: "dynamic ui motion setting" })`Off`,
};
