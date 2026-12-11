import {
  type DynamicCapability,
  type DynamicContribution,
  type DynamicDraftEntry,
  type DynamicIndexView,
  type DynamicLibraryMod,
  type DynamicLiveMod,
  type DynamicModPackage,
  type DynamicRuntimeError,
  DYNAMIC_ORIGINAL_VIEW_ID,
  DynamicPackage,
  type DynamicUiIndex,
} from "@t3tools/contracts";
import * as Exit from "effect/Exit";
import * as Schema from "effect/Schema";

import type { DynamicSchematicRegion } from "../../components/ui/dynamic-view-schematic";

export interface DraftSummary {
  readonly count: number;
  readonly entries: ReadonlyArray<DynamicDraftEntry>;
  readonly activeView: DynamicIndexView | null;
  readonly activeIsOriginal: boolean;
}

const EMPTY_DRAFT: DraftSummary = {
  count: 0,
  entries: [],
  activeView: null,
  activeIsOriginal: true,
};

export function summarizeDraft(index: DynamicUiIndex | null): DraftSummary {
  if (index === null) return EMPTY_DRAFT;
  const activeView = index.views.find((view) => view.id === index.activeViewId) ?? null;
  return {
    count: index.draft.length,
    entries: index.draft,
    activeView,
    activeIsOriginal: activeView === null || activeView.builtIn === "original",
  };
}

/** Original first, then the user's views in the order the server keeps them. */
export function orderViews(
  views: ReadonlyArray<DynamicIndexView>,
): ReadonlyArray<DynamicIndexView> {
  const original = views.filter((view) => view.builtIn === "original");
  return [...original, ...views.filter((view) => view.builtIn !== "original")];
}

export function isOriginalView(view: Pick<DynamicIndexView, "id" | "builtIn">): boolean {
  return view.builtIn === "original" || view.id === DYNAMIC_ORIGINAL_VIEW_ID;
}

/** "View N" with the lowest N no view is named yet; the English base is passed in translated. */
export function suggestViewName(
  views: ReadonlyArray<Pick<DynamicIndexView, "name">>,
  base: string,
): string {
  const taken = new Set(views.map((view) => view.name.trim().toLowerCase()));
  for (let number = 1; ; number += 1) {
    const candidate = `${base} ${number}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

export type LibraryModStatus =
  | "live"
  | "kept"
  | "pending"
  | "errored"
  | "quarantined"
  | "disabled"
  | "saved";

/** The one status the Mods list shows for a mod, strongest first. */
export function libraryModStatus(
  mod: Pick<DynamicLibraryMod, "id" | "status" | "disabled">,
  index: Pick<DynamicUiIndex, "live" | "draft"> | null,
): LibraryModStatus {
  if (mod.status === "quarantined") return "quarantined";
  if (mod.disabled) return "disabled";
  if (mod.status === "errored") return "errored";
  if (index?.draft.some((entry) => entry.modId === mod.id)) return "pending";
  const live = index?.live.find((entry) => entry.id === mod.id);
  if (live) return live.state === "kept" ? "kept" : "pending";
  return "saved";
}

export type ChromeControl = "keep" | "unkeep" | "remove" | "revert" | "more";

/** §10.1: what the on-item pill offers in each state. */
export function chromeControls(state: DynamicLiveMod["state"]): ReadonlyArray<ChromeControl> {
  switch (state) {
    case "pending-add":
      return ["keep", "remove"];
    case "pending-update":
      return ["keep", "revert"];
    case "kept":
      return ["unkeep", "remove", "more"];
  }
}

/**
 * How the chrome frames an item. Overrides stand in for an existing element, so a wrapper box
 * could break the host's layout; they get a measured overlay instead.
 */
export function itemLayout(contribution: Pick<DynamicContribution, "kind">): "box" | "contents" {
  return contribution.kind === "override" ? "contents" : "box";
}

/**
 * The error an item's boundary caught, as the chip shows it: the newest one the runtime recorded
 * for this revision, else one built from the thrown value.
 */
export function itemRuntimeError(
  thrown: unknown,
  recorded: ReadonlyArray<DynamicRuntimeError & { readonly revision: number }>,
  revision: number,
): DynamicRuntimeError {
  const latest = recorded.find((error) => error.revision === revision);
  if (latest) return latest;
  const message =
    thrown instanceof Error ? thrown.message : typeof thrown === "string" ? thrown : String(thrown);
  return { phase: "render", message: message.slice(0, 2000), count: 1 };
}

export type BoxlessKind = "styles" | "behavior" | "props" | "command" | "settings";

/** Contributions with no box of their own; the Review list names them instead. */
export function boxlessContributions(
  contributes: ReadonlyArray<DynamicContribution>,
  hasCss: boolean,
): ReadonlyArray<BoxlessKind> {
  const kinds = new Set<BoxlessKind>();
  if (hasCss) kinds.add("styles");
  for (const contribution of contributes) {
    if (contribution.kind === "effect") kinds.add("behavior");
    else if (contribution.kind === "command") kinds.add("command");
    else if (contribution.kind === "settings") kinds.add("settings");
    else if (contribution.kind === "override" && contribution.mode === "props") kinds.add("props");
  }
  return [...kinds];
}

// ── Schematic ────────────────────────────────────────────────────────────────────

type SchematicRegion = DynamicSchematicRegion;

const SLOT_REGIONS: Readonly<Record<string, SchematicRegion>> = {
  "app.overlay": "overlay",
  "sidebar.top": "sidebar",
  "sidebar.footer": "sidebar",
  "sidebar.nav": "sidebarNav",
  "chat.header.trailing": "header",
  "chat.banner": "banner",
  "composer.above": "composer",
  "thread.row.trailing": "sidebar",
};

function overrideRegion(target: string): SchematicRegion {
  if (target.startsWith("sidebar")) return "sidebar";
  if (target === "chat.header" || target === "workspace.pageHeader") return "header";
  if (target === "chat.composer") return "composer";
  if (target === "rightPanel.tabs") return "panel";
  return "canvas";
}

/** Which parts of the window a set of mods touches, for the Views thumbnail. */
export function schematicRegions(
  contributes: ReadonlyArray<DynamicContribution>,
): ReadonlySet<SchematicRegion> {
  const regions = new Set<SchematicRegion>();
  for (const contribution of contributes) {
    switch (contribution.kind) {
      case "slot":
        regions.add(SLOT_REGIONS[contribution.slot] ?? "canvas");
        break;
      case "override":
        regions.add(overrideRegion(contribution.target));
        break;
      case "anchor":
        regions.add(contribution.selector.includes("sidebar") ? "sidebar" : "canvas");
        break;
      case "panel":
        regions.add("panel");
        break;
      case "page":
        regions.add(contribution.nav === "sidebar" ? "sidebarNav" : "page");
        break;
      case "command":
      case "effect":
      case "settings":
        break;
    }
  }
  return regions;
}

// ── Packages ─────────────────────────────────────────────────────────────────────

const decodePackage = Schema.decodeUnknownExit(Schema.fromJsonString(DynamicPackage));

export type ParsedPackage =
  | { readonly ok: true; readonly package: DynamicPackage }
  | { readonly ok: false; readonly reason: "json" | "format" };

export function parseDynamicPackage(text: string): ParsedPackage {
  try {
    JSON.parse(text);
  } catch {
    return { ok: false, reason: "json" };
  }
  const exit = decodePackage(text);
  return Exit.isSuccess(exit) ? { ok: true, package: exit.value } : { ok: false, reason: "format" };
}

export function packageMods(pkg: DynamicPackage): ReadonlyArray<DynamicModPackage> {
  return pkg.format === "dynamic.view/1" ? pkg.mods : [pkg];
}

const REVIEW_CAPABILITIES: ReadonlySet<DynamicCapability> = new Set(["internal", "network"]);

/** Imports that claim app internals or the network show their code before they load. */
export function packageNeedsCodeReview(pkg: DynamicPackage): boolean {
  return packageMods(pkg).some((mod) =>
    mod.manifest.capabilities.some((capability) => REVIEW_CAPABILITIES.has(capability)),
  );
}

export function packageCapabilities(pkg: DynamicPackage): ReadonlyArray<DynamicCapability> {
  const capabilities = new Set<DynamicCapability>();
  for (const mod of packageMods(pkg)) {
    for (const capability of mod.manifest.capabilities) capabilities.add(capability);
  }
  return [...capabilities];
}

export function packageFileName(pkg: DynamicPackage): string {
  const base = pkg.format === "dynamic.view/1" ? slugify(pkg.name) : pkg.manifest.id;
  return pkg.format === "dynamic.view/1" ? `${base}.dynamic-view.json` : `${base}.dynamic-mod.json`;
}

function slugify(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug.length > 0 ? slug.slice(0, 48) : "view";
}

/** Lines of a source file with 1-based numbers, for the code viewer and error frames. */
export function numberedLines(
  source: string,
): ReadonlyArray<{ readonly line: number; readonly text: string }> {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  if (lines.length > 1 && lines.at(-1) === "") lines.pop();
  return lines.map((text, index) => ({ line: index + 1, text }));
}

/** Code files first in manifest order (entry, then css), then the rest by path. */
export function orderSourceFiles(
  files: Readonly<Record<string, string>>,
  manifest: { readonly entry: string; readonly css?: string; readonly preview?: string },
): ReadonlyArray<string> {
  const paths = Object.keys(files).filter((path) => path !== manifest.preview);
  const first = [manifest.entry, manifest.css].filter(
    (path): path is string => path !== undefined && paths.includes(path),
  );
  const rest = paths.filter((path) => !first.includes(path)).sort((a, b) => a.localeCompare(b));
  return [...first, ...rest];
}

export function revisionsNewestFirst(headRevision: number): ReadonlyArray<number> {
  return Array.from({ length: Math.max(0, headRevision) }, (_, index) => headRevision - index);
}

/**
 * Pairs each item with a React key built from its content. Identical items get an occurrence
 * suffix, so keys stay unique without falling back to the array index.
 */
export function keyedByContent<A>(
  items: ReadonlyArray<A>,
  contentKey: (item: A) => string,
): ReadonlyArray<{ readonly key: string; readonly item: A }> {
  const seen = new Map<string, number>();
  return items.map((item) => {
    const base = contentKey(item);
    const occurrence = seen.get(base) ?? 0;
    seen.set(base, occurrence + 1);
    return { key: occurrence === 0 ? base : `${base}#${occurrence}`, item };
  });
}
