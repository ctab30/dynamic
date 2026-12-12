import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import {
  IsoDateTime,
  NonNegativeInt,
  PositiveInt,
  ThreadId,
  TrimmedNonEmptyString,
} from "./baseSchemas.ts";
import { EnvironmentThemeFile, EnvironmentThemeId } from "./server.ts";

/**
 * Dynamic live mod engine wire contract (docs/dynamic/ENGINE_SPEC.md §3, §7, §8).
 * Slot and override names stay open strings here: the compiler checks them against the catalog in
 * `@t3tools/shared/dynamic/catalog` and answers with did-you-mean diagnostics, not decode failures.
 */

/** @public */
export const DYNAMIC_MOD_PACKAGE_FORMAT = "dynamic.mod/1";
/** @public */
export const DYNAMIC_VIEW_PACKAGE_FORMAT = "dynamic.view/1";
export const DYNAMIC_ORIGINAL_VIEW_ID = "original";

/**
 * Byte caps are enforced by the server compiler as E_LIMIT diagnostics; counts also by schema.
 * @public
 */
export const DYNAMIC_MOD_LIMITS = {
  sourceBytes: 256 * 1024,
  sourceFiles: 12,
  compiledBytes: 512 * 1024,
  cssBytes: 128 * 1024,
  previewBytes: 256 * 1024,
  libraryMods: 200,
  liveMods: 40,
  modStateBytes: 64 * 1024,
  indexBytes: 256 * 1024,
  anchorMatches: 50,
  contributions: 64,
  historyEntries: 500,
  inspectNodes: 200,
  reportErrors: 20,
  layoutRegions: 80,
  layoutWarnings: 20,
} as const;

export const DynamicModId = Schema.String.check(Schema.isPattern(/^[a-z0-9][a-z0-9-]{1,47}$/));
export type DynamicModId = typeof DynamicModId.Type;

export const DynamicViewId = Schema.String.check(Schema.isPattern(/^[a-z0-9][a-z0-9-]{0,63}$/));
export type DynamicViewId = typeof DynamicViewId.Type;

export const DynamicModRevision = PositiveInt;
export type DynamicModRevision = typeof DynamicModRevision.Type;

/** Hex sha256 of a compiled bundle; bundles are fetched and cached by it. */
export const DynamicBundleHash = Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/));
export type DynamicBundleHash = typeof DynamicBundleHash.Type;

/** Relative, no `..` or dot segments, one of the allowed extensions (`.png` is the preview). */
export const DynamicModFilePath = Schema.String.check(
  Schema.isMaxLength(128),
  Schema.isPattern(
    /^(?:[A-Za-z0-9_][A-Za-z0-9_.-]*\/)*[A-Za-z0-9_][A-Za-z0-9_.-]*\.(?:tsx|ts|css|json|png)$/,
  ),
);
export type DynamicModFilePath = typeof DynamicModFilePath.Type;

export const DynamicCapability = Schema.Literals([
  "threads.read",
  "projects.read",
  "navigate",
  "storage",
  "thread.send",
  "thread.create",
  "thread.manage",
  "network",
  "internal",
]);
export type DynamicCapability = typeof DynamicCapability.Type;

// ── Contributions ────────────────────────────────────────────────────────────────

/** A slot or override id, e.g. `sidebar.footer`. Checked against the catalog at compile time. */
export const DynamicCatalogName = Schema.String.check(
  Schema.isPattern(/^[a-z][a-zA-Z0-9]*(?:\.[a-z][a-zA-Z0-9]*){0,3}$/),
  Schema.isMaxLength(64),
);
export const DynamicExportName = Schema.String.check(
  Schema.isPattern(/^[A-Za-z_$][A-Za-z0-9_$]{0,63}$/),
);
/** Mod-local id of a panel, page or command. */
export const DynamicLocalId = Schema.String.check(Schema.isPattern(/^[a-z0-9][a-z0-9-]{0,47}$/));
/** A lucide icon in PascalCase, e.g. `Activity`. */
export const DynamicIconName = Schema.String.check(Schema.isPattern(/^[A-Z][A-Za-z0-9]{0,63}$/));
const DynamicTitle = TrimmedNonEmptyString.check(Schema.isMaxLength(60));
const DynamicOrder = Schema.Int.check(Schema.isBetween({ minimum: -1000, maximum: 1000 }));
const DynamicSelector = TrimmedNonEmptyString.check(Schema.isMaxLength(512));

export const DynamicOverrideMode = Schema.Literals(["before", "after", "props", "wrap", "replace"]);
export type DynamicOverrideMode = typeof DynamicOverrideMode.Type;

export const DynamicAnchorPlacement = Schema.Literals(["prepend", "append", "before", "after"]);
export type DynamicAnchorPlacement = typeof DynamicAnchorPlacement.Type;

export const DynamicSlotContribution = Schema.Struct({
  kind: Schema.Literal("slot"),
  slot: DynamicCatalogName,
  export: DynamicExportName,
  order: Schema.optionalKey(DynamicOrder),
});
export const DynamicOverrideContribution = Schema.Struct({
  kind: Schema.Literal("override"),
  target: DynamicCatalogName,
  mode: DynamicOverrideMode,
  export: DynamicExportName,
  order: Schema.optionalKey(DynamicOrder),
});
export const DynamicAnchorContribution = Schema.Struct({
  kind: Schema.Literal("anchor"),
  selector: DynamicSelector,
  placement: DynamicAnchorPlacement,
  export: DynamicExportName,
  limit: Schema.optionalKey(
    Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: DYNAMIC_MOD_LIMITS.anchorMatches })),
  ),
});
export const DynamicPanelContribution = Schema.Struct({
  kind: Schema.Literal("panel"),
  id: DynamicLocalId,
  title: DynamicTitle,
  icon: Schema.optionalKey(DynamicIconName),
  export: DynamicExportName,
  /** Opens the panel when the mod is first added live. Defaults to true. */
  openOnAdd: Schema.optionalKey(Schema.Boolean),
});
export const DynamicPageContribution = Schema.Struct({
  kind: Schema.Literal("page"),
  id: DynamicLocalId,
  title: DynamicTitle,
  icon: Schema.optionalKey(DynamicIconName),
  nav: Schema.optionalKey(Schema.Literals(["sidebar", "none"])),
  export: DynamicExportName,
});
export const DynamicCommandContribution = Schema.Struct({
  kind: Schema.Literal("command"),
  id: DynamicLocalId,
  title: DynamicTitle,
  keywords: Schema.optionalKey(
    Schema.Array(TrimmedNonEmptyString.check(Schema.isMaxLength(40))).check(Schema.isMaxLength(12)),
  ),
  export: DynamicExportName,
});
export const DynamicEffectContribution = Schema.Struct({
  kind: Schema.Literal("effect"),
  export: DynamicExportName,
});
export const DynamicSettingsContribution = Schema.Struct({
  kind: Schema.Literal("settings"),
  export: DynamicExportName,
});

export const DynamicContribution = Schema.Union([
  DynamicSlotContribution,
  DynamicOverrideContribution,
  DynamicAnchorContribution,
  DynamicPanelContribution,
  DynamicPageContribution,
  DynamicCommandContribution,
  DynamicEffectContribution,
  DynamicSettingsContribution,
]);
export type DynamicContribution = typeof DynamicContribution.Type;
export type DynamicContributionKind = DynamicContribution["kind"];

/**
 * `${kind}:${slot|target|selector|id}:${export}`; the id mount reports and the chrome use.
 * @public
 */
export function dynamicContributionKey(contribution: DynamicContribution): string {
  switch (contribution.kind) {
    case "slot":
      return `slot:${contribution.slot}:${contribution.export}`;
    case "override":
      return `override:${contribution.target}:${contribution.export}`;
    case "anchor":
      return `anchor:${contribution.selector}:${contribution.export}`;
    case "panel":
    case "page":
    case "command":
      return `${contribution.kind}:${contribution.id}:${contribution.export}`;
    case "effect":
    case "settings":
      return `${contribution.kind}::${contribution.export}`;
  }
}

// ── Manifest and packages ────────────────────────────────────────────────────────

export const DynamicModAuthor = Schema.Struct({
  name: TrimmedNonEmptyString.check(Schema.isMaxLength(60)),
  url: Schema.optionalKey(TrimmedNonEmptyString.check(Schema.isMaxLength(256))),
});
export type DynamicModAuthor = typeof DynamicModAuthor.Type;

const DynamicSemver = Schema.String.check(
  Schema.isPattern(/^\d{1,5}\.\d{1,5}\.\d{1,5}(?:-[0-9A-Za-z.-]{1,32})?$/),
);
/** A host API range such as `^1.0.0`; the compiler checks it against the engine version. */
const DynamicEngineRange = TrimmedNonEmptyString.check(Schema.isMaxLength(64));

export const DynamicModManifest = Schema.Struct({
  id: DynamicModId,
  name: TrimmedNonEmptyString.check(Schema.isMaxLength(60)),
  description: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(280))),
  author: Schema.optionalKey(DynamicModAuthor),
  /** The author's version. The local revision counter is separate. */
  version: DynamicSemver.pipe(Schema.withDecodingDefault(Effect.succeed("0.1.0"))),
  engine: DynamicEngineRange.pipe(Schema.withDecodingDefault(Effect.succeed("^1.0.0"))),
  entry: DynamicModFilePath.pipe(Schema.withDecodingDefault(Effect.succeed("mod.tsx"))),
  css: Schema.optionalKey(DynamicModFilePath),
  preview: Schema.optionalKey(DynamicModFilePath),
  /** Recomputed by the compiler. In an imported package it is only the author's claim. */
  capabilities: Schema.Array(DynamicCapability).pipe(
    Schema.withDecodingDefault(Effect.succeed([])),
  ),
  contributes: Schema.Array(DynamicContribution).check(
    Schema.isMaxLength(DYNAMIC_MOD_LIMITS.contributions),
  ),
}).check(
  Schema.makeFilter(
    (manifest) =>
      manifest.contributes.length > 0 ||
      manifest.css !== undefined ||
      "A mod needs at least one contribution or a css file.",
  ),
  Schema.makeFilter((manifest) => {
    const keys = new Set(manifest.contributes.map(dynamicContributionKey));
    return keys.size === manifest.contributes.length || "Contributions must be unique.";
  }),
);
export type DynamicModManifest = typeof DynamicModManifest.Type;

/** UTF-8 source text by path; a preview is a `data:image/png;base64,` URL. */
export const DynamicModFiles = Schema.Record(DynamicModFilePath, Schema.String).check(
  Schema.isMaxProperties(DYNAMIC_MOD_LIMITS.sourceFiles + 1),
);
export type DynamicModFiles = typeof DynamicModFiles.Type;

/** `sha256-<base64>` over the canonical JSON of the package content. */
export const DynamicIntegrity = Schema.String.check(
  Schema.isPattern(/^sha256-[A-Za-z0-9+/]{43}=$/),
);

export const DynamicModPackage = Schema.Struct({
  format: Schema.Literal(DYNAMIC_MOD_PACKAGE_FORMAT),
  manifest: DynamicModManifest,
  files: DynamicModFiles,
  integrity: DynamicIntegrity,
}).check(
  Schema.makeFilter((pkg) => {
    const { entry, css, preview } = pkg.manifest;
    for (const path of [entry, css, preview]) {
      if (path !== undefined && pkg.files[path] === undefined) return `Missing file ${path}.`;
    }
    return true;
  }),
);
export type DynamicModPackage = typeof DynamicModPackage.Type;

export const DynamicViewPackage = Schema.Struct({
  format: Schema.Literal(DYNAMIC_VIEW_PACKAGE_FORMAT),
  name: TrimmedNonEmptyString.check(Schema.isMaxLength(60)),
  description: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(280))),
  /** Embedded so the view carries its look. */
  theme: Schema.optionalKey(EnvironmentThemeFile),
  mods: Schema.Array(DynamicModPackage).check(Schema.isMaxLength(DYNAMIC_MOD_LIMITS.liveMods)),
  integrity: DynamicIntegrity,
});
export type DynamicViewPackage = typeof DynamicViewPackage.Type;

export const DynamicPackage = Schema.Union([DynamicModPackage, DynamicViewPackage]);
export type DynamicPackage = typeof DynamicPackage.Type;

/** Local only: where a mod came from. Never exported; packages carry `author` instead. */
export const DynamicModOrigin = Schema.Struct({
  kind: Schema.Literals(["agent", "user", "import"]),
  threadId: Schema.optionalKey(ThreadId),
  model: Schema.optionalKey(TrimmedNonEmptyString.check(Schema.isMaxLength(128))),
  at: IsoDateTime,
});
export type DynamicModOrigin = typeof DynamicModOrigin.Type;

// ── Compile results ──────────────────────────────────────────────────────────────

/** @public */
export const DYNAMIC_DIAGNOSTIC_CODES = [
  "E_MANIFEST",
  "E_LIMIT",
  "E_SYNTAX",
  "E_IMPORT_UNKNOWN_MODULE",
  "E_IMPORT_FILE_MISSING",
  "E_HOST_EXPORT_MISSING",
  "E_EXPORT_MISSING",
  "E_UNKNOWN_SLOT",
  "E_UNKNOWN_TARGET",
  "E_MODE_NOT_ALLOWED",
  "E_ENGINE_RANGE",
  "E_EDIT_NOT_FOUND",
  "W_UNSTABLE_SELECTOR",
  "W_DESKTOP_BRIDGE",
  "W_EVAL",
  "W_NETWORK",
  "W_APP_STORAGE",
  "W_LOOPING_ANIMATION",
] as const;
export type DynamicDiagnosticCode = (typeof DYNAMIC_DIAGNOSTIC_CODES)[number];

/** `code` stays open on the wire; `DYNAMIC_DIAGNOSTIC_CODES` lists the ones this engine emits. */
export const DynamicDiagnostic = Schema.Struct({
  severity: Schema.Literals(["error", "warning"]),
  code: TrimmedNonEmptyString.check(Schema.isMaxLength(64)),
  /** Empty for manifest-level problems. */
  file: Schema.String.check(Schema.isMaxLength(256)),
  /** 1-based; 0 when the problem has no position. */
  line: NonNegativeInt,
  column: NonNegativeInt,
  message: Schema.String,
  frame: Schema.optionalKey(Schema.String),
  hint: Schema.optionalKey(Schema.String),
});
export type DynamicDiagnostic = typeof DynamicDiagnostic.Type;

export const DynamicCompileSummary = Schema.Struct({
  diagnostics: Schema.Array(DynamicDiagnostic),
  warnings: Schema.Array(DynamicDiagnostic),
  capabilities: Schema.Array(DynamicCapability),
  /** Contribution keys, see `dynamicContributionKey`. */
  contributions: Schema.Array(Schema.String),
});
export type DynamicCompileSummary = typeof DynamicCompileSummary.Type;

/** Compiled output, fetched by `hash`. Files are CJS-wrapped blob modules keyed by source path. */
export const DynamicModBundle = Schema.Struct({
  hash: DynamicBundleHash,
  /** The manifest's entry file; the client evaluates it first. */
  entry: DynamicModFilePath,
  files: Schema.Record(DynamicModFilePath, Schema.String),
  css: Schema.NullOr(Schema.String),
  /** Export names of the entry file. */
  exports: Schema.Array(Schema.String),
});
export type DynamicModBundle = typeof DynamicModBundle.Type;

export const DynamicCompileResult = Schema.Struct({
  ok: Schema.Boolean,
  ...DynamicCompileSummary.fields,
  /** The hash equals the head revision's; nothing new is stored. */
  unchanged: Schema.optionalKey(Schema.Literal(true)),
  bundle: Schema.optionalKey(DynamicModBundle),
});
export type DynamicCompileResult = typeof DynamicCompileResult.Type;

// ── Client reports ───────────────────────────────────────────────────────────────

export const DynamicClientId = Schema.String.check(Schema.isPattern(/^[A-Za-z0-9_-]{8,64}$/));
export type DynamicClientId = typeof DynamicClientId.Type;

export const DynamicClientSurface = Schema.Literals(["desktop", "web"]);
export type DynamicClientSurface = typeof DynamicClientSurface.Type;

export const DynamicRect = Schema.Struct({
  x: Schema.Number,
  y: Schema.Number,
  width: Schema.Number,
  height: Schema.Number,
});
export type DynamicRect = typeof DynamicRect.Type;

const DynamicRoute = Schema.String.check(Schema.isMaxLength(2048));

export const DynamicRuntimeErrorPhase = Schema.Literals([
  "load",
  "link",
  "setup",
  "render",
  "event",
  "async",
  "css",
]);
export type DynamicRuntimeErrorPhase = typeof DynamicRuntimeErrorPhase.Type;

/** `file` and `line` are mapped back to the mod's TSX through its `dynamic-mod://` source URL. */
export const DynamicRuntimeError = Schema.Struct({
  phase: DynamicRuntimeErrorPhase,
  message: Schema.String.check(Schema.isMaxLength(2000)),
  file: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(256))),
  line: Schema.optionalKey(NonNegativeInt),
  column: Schema.optionalKey(NonNegativeInt),
  sourceLine: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(500))),
  componentStack: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(4000))),
  contributionKey: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(600))),
  count: PositiveInt,
  hint: Schema.optionalKey(Schema.String),
});
export type DynamicRuntimeError = typeof DynamicRuntimeError.Type;

export const DynamicContributionMount = Schema.Struct({
  key: Schema.String.check(Schema.isMaxLength(600)),
  mounted: Schema.Boolean,
  reason: Schema.optionalKey(Schema.Literals(["not-on-screen", "selector-no-match", "error"])),
  rect: Schema.optionalKey(DynamicRect),
});
export type DynamicContributionMount = typeof DynamicContributionMount.Type;

export const DynamicCssMount = Schema.Struct({
  rules: NonNegativeInt,
  unmatchedSelectors: Schema.Array(Schema.String).check(Schema.isMaxLength(50)),
});
export type DynamicCssMount = typeof DynamicCssMount.Type;

export const DynamicMountClient = Schema.Struct({
  clientId: DynamicClientId,
  surface: DynamicClientSurface,
  route: DynamicRoute,
  visible: Schema.Boolean,
});
export type DynamicMountClient = typeof DynamicMountClient.Type;

export const DynamicMountStatus = Schema.Literals([
  "mounted",
  "partial",
  "errors",
  "no_client",
  "timeout",
]);
export type DynamicMountStatus = typeof DynamicMountStatus.Type;

export const DynamicLayoutFlow = Schema.Literals(["row", "column", "grid", "block", "contents"]);
export type DynamicLayoutFlow = typeof DynamicLayoutFlow.Type;

export const DynamicLayoutOccupant = Schema.Struct({
  modId: DynamicModId,
  key: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(600))),
});
export type DynamicLayoutOccupant = typeof DynamicLayoutOccupant.Type;

/** One slot, panel, page, anchor, or host landmark, measured in the live window. */
export const DynamicLayoutRegion = Schema.Struct({
  id: Schema.String.check(Schema.isMaxLength(160)),
  kind: Schema.Literals(["slot", "panel", "page", "anchor", "landmark"]),
  mounted: Schema.Boolean,
  visible: Schema.Boolean,
  rect: Schema.optionalKey(DynamicRect),
  flow: Schema.optionalKey(DynamicLayoutFlow),
  /** Inner size of the container the mod can use, in CSS pixels. */
  available: Schema.optionalKey(Schema.Struct({ width: Schema.Number, height: Schema.Number })),
  occupants: Schema.Array(DynamicLayoutOccupant).check(Schema.isMaxLength(20)),
});
export type DynamicLayoutRegion = typeof DynamicLayoutRegion.Type;

export const DynamicLayoutMap = Schema.Struct({
  route: DynamicRoute,
  panel: Schema.Struct({
    open: Schema.Boolean,
    surface: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(200))),
  }),
  regions: Schema.Array(DynamicLayoutRegion).check(
    Schema.isMaxLength(DYNAMIC_MOD_LIMITS.layoutRegions),
  ),
});
export type DynamicLayoutMap = typeof DynamicLayoutMap.Type;

export const DynamicLayoutWarning = Schema.Struct({
  kind: Schema.Literals(["overlap", "clipped", "offscreen", "fixed-in-flow"]),
  modId: DynamicModId,
  contributionKey: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(600))),
  /** The landmark, slot, or other mod this warning is about. */
  target: Schema.String.check(Schema.isMaxLength(200)),
  overlap: Schema.optionalKey(
    Schema.Struct({
      area: Schema.Number,
      rect: DynamicRect,
    }),
  ),
  suggestion: Schema.String.check(Schema.isMaxLength(500)),
});
export type DynamicLayoutWarning = typeof DynamicLayoutWarning.Type;

const DynamicLayoutWarningList = Schema.Array(DynamicLayoutWarning).check(
  Schema.isMaxLength(DYNAMIC_MOD_LIMITS.layoutWarnings),
);

export const DynamicMountReport = Schema.Struct({
  status: DynamicMountStatus,
  client: Schema.optionalKey(DynamicMountClient),
  contributions: Schema.Array(DynamicContributionMount),
  errors: Schema.Array(DynamicRuntimeError),
  css: Schema.optionalKey(DynamicCssMount),
  /** Class names the mod renders that have no CSS in the app or in its own sheet. */
  unstyledClasses: Schema.Array(Schema.String),
  /** Overlap, clipping, offscreen, and fixed-in-flow findings from the mount. */
  layoutWarnings: Schema.optionalKey(DynamicLayoutWarningList),
  /** The overlap entries from `layoutWarnings`, so an agent can read collisions directly. */
  collisions: Schema.optionalKey(DynamicLayoutWarningList),
});
export type DynamicMountReport = typeof DynamicMountReport.Type;

// ── Inspect probes ───────────────────────────────────────────────────────────────

export const DynamicProbeId = Schema.String.check(Schema.isPattern(/^[A-Za-z0-9_-]{1,64}$/));
export type DynamicProbeId = typeof DynamicProbeId.Type;

/** Pushed to one client; answered with a `ProbeReply` report. `kind` leaves room for more probes. */
export const DynamicProbe = Schema.Struct({
  probeId: DynamicProbeId,
  kind: Schema.Literal("inspect"),
  modId: Schema.optionalKey(DynamicModId),
  selector: Schema.optionalKey(DynamicSelector),
  maxNodes: Schema.Int.check(
    Schema.isBetween({ minimum: 1, maximum: DYNAMIC_MOD_LIMITS.inspectNodes }),
  ),
});
export type DynamicProbe = typeof DynamicProbe.Type;

export const DynamicInspectNode = Schema.Struct({
  /** Index in `nodes`; `parent` points at another index. */
  id: NonNegativeInt,
  parent: Schema.NullOr(NonNegativeInt),
  tag: Schema.String.check(Schema.isMaxLength(64)),
  role: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(64))),
  label: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(200))),
  text: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(200))),
  /** Stable hooks only: `data-*`, `id`, `role`, `aria-*`. */
  attributes: Schema.Record(Schema.String, Schema.String.check(Schema.isMaxLength(200))),
  rect: DynamicRect,
  modId: Schema.optionalKey(DynamicModId),
  contributionKey: Schema.optionalKey(Schema.String.check(Schema.isMaxLength(600))),
});
export type DynamicInspectNode = typeof DynamicInspectNode.Type;

export const DynamicInspectProblem = Schema.Struct({
  kind: Schema.Literals(["clipped", "zero-size", "low-contrast", "offscreen"]),
  node: NonNegativeInt,
  detail: Schema.String.check(Schema.isMaxLength(500)),
});
export type DynamicInspectProblem = typeof DynamicInspectProblem.Type;

export const DynamicInspectResult = Schema.Struct({
  kind: Schema.Literal("inspect"),
  route: DynamicRoute,
  appearance: Schema.Literals(["light", "dark"]),
  viewport: Schema.Struct({
    width: Schema.Number,
    height: Schema.Number,
    devicePixelRatio: Schema.Number,
  }),
  nodes: Schema.Array(DynamicInspectNode).check(
    Schema.isMaxLength(DYNAMIC_MOD_LIMITS.inspectNodes),
  ),
  problems: Schema.Array(DynamicInspectProblem),
  truncated: Schema.Boolean,
  /** Live slot, panel, page, anchor, and chrome rects. Present on every inspect. */
  layout: Schema.optionalKey(DynamicLayoutMap),
});
export type DynamicInspectResult = typeof DynamicInspectResult.Type;

export const DynamicProbeFailure = Schema.Struct({
  kind: Schema.Literal("error"),
  message: Schema.String.check(Schema.isMaxLength(2000)),
});

export const DynamicProbeResult = Schema.Union([DynamicInspectResult, DynamicProbeFailure]);
export type DynamicProbeResult = typeof DynamicProbeResult.Type;

// ── Agent apply result ───────────────────────────────────────────────────────────

export const DynamicModState = Schema.Literals(["pending-add", "pending-update", "kept"]);
export type DynamicModState = typeof DynamicModState.Type;

const DynamicModApplied = Schema.Struct({
  ok: Schema.Literal(true),
  id: DynamicModId,
  revision: DynamicModRevision,
  unchanged: Schema.optionalKey(Schema.Literal(true)),
  /** `kept` only when an unchanged apply hit the revision the active view already pins. */
  state: DynamicModState,
  compile: DynamicCompileSummary,
  mount: DynamicMountReport,
  /** One line telling the agent what to do next. */
  next: Schema.String,
});
/** Compile failed: nothing was stored or published, `revision` is the unchanged head (0 if new). */
const DynamicModRejected = Schema.Struct({
  ok: Schema.Literal(false),
  id: DynamicModId,
  revision: NonNegativeInt,
  compile: DynamicCompileSummary,
  next: Schema.String,
});
export const DynamicModApplyResult = Schema.Union([DynamicModApplied, DynamicModRejected]);
export type DynamicModApplyResult = typeof DynamicModApplyResult.Type;

// ── Views, draft, policies ───────────────────────────────────────────────────────

export const DynamicActor = Schema.Struct({
  kind: Schema.Literals(["user", "agent"]),
  threadId: Schema.optionalKey(ThreadId),
});
export type DynamicActor = typeof DynamicActor.Type;

export const DynamicPin = Schema.Struct({
  modId: DynamicModId,
  revision: DynamicModRevision,
});
export type DynamicPin = typeof DynamicPin.Type;

const DynamicViewName = TrimmedNonEmptyString.check(Schema.isMaxLength(60));

/** A saved set of mods. The built-in `original` view pins nothing and never changes. */
export const DynamicView = Schema.Struct({
  id: DynamicViewId,
  name: DynamicViewName,
  builtIn: Schema.optionalKey(Schema.Literal("original")),
  pins: Schema.Array(DynamicPin),
  themeId: Schema.optionalKey(EnvironmentThemeId),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type DynamicView = typeof DynamicView.Type;

export const DynamicDraftOpKind = Schema.Literals(["add", "update", "remove"]);
export type DynamicDraftOpKind = typeof DynamicDraftOpKind.Type;

/** An unsaved change on top of the active view. */
export const DynamicDraftOp = Schema.Struct({
  op: DynamicDraftOpKind,
  modId: DynamicModId,
  revision: Schema.optionalKey(DynamicModRevision),
  at: IsoDateTime,
  actor: DynamicActor,
});
export type DynamicDraftOp = typeof DynamicDraftOp.Type;

export const DynamicQuarantine = Schema.Struct({
  revision: DynamicModRevision,
  reason: Schema.String.check(Schema.isMaxLength(2000)),
  at: IsoDateTime,
});
export type DynamicQuarantine = typeof DynamicQuarantine.Type;

export const DynamicPolicyDecision = Schema.Literals(["allow", "ask", "block"]);
export type DynamicPolicyDecision = typeof DynamicPolicyDecision.Type;

export const DynamicCapabilityDecisions = Schema.Struct({
  "threads.read": Schema.optionalKey(DynamicPolicyDecision),
  "projects.read": Schema.optionalKey(DynamicPolicyDecision),
  navigate: Schema.optionalKey(DynamicPolicyDecision),
  storage: Schema.optionalKey(DynamicPolicyDecision),
  "thread.send": Schema.optionalKey(DynamicPolicyDecision),
  "thread.create": Schema.optionalKey(DynamicPolicyDecision),
  "thread.manage": Schema.optionalKey(DynamicPolicyDecision),
  network: Schema.optionalKey(DynamicPolicyDecision),
  internal: Schema.optionalKey(DynamicPolicyDecision),
});
export type DynamicCapabilityDecisions = typeof DynamicCapabilityDecisions.Type;

/** User choices only. Unset capabilities fall back to `DYNAMIC_DEFAULT_POLICY`. */
export const DynamicPolicies = Schema.Struct({
  capabilities: DynamicCapabilityDecisions,
  mods: Schema.Record(DynamicModId, DynamicCapabilityDecisions),
});
export type DynamicPolicies = typeof DynamicPolicies.Type;

export const DYNAMIC_EMPTY_POLICIES: DynamicPolicies = { capabilities: {}, mods: {} };

/**
 * §9.6: `local` covers agent- and user-made mods, `imported` mods from a package.
 * @public
 */
export const DYNAMIC_DEFAULT_POLICY: Readonly<
  Record<"local" | "imported", Readonly<Record<DynamicCapability, DynamicPolicyDecision>>>
> = {
  local: {
    "threads.read": "allow",
    "projects.read": "allow",
    navigate: "allow",
    storage: "allow",
    "thread.send": "ask",
    "thread.create": "ask",
    "thread.manage": "ask",
    network: "allow",
    internal: "allow",
  },
  imported: {
    "threads.read": "allow",
    "projects.read": "allow",
    navigate: "allow",
    storage: "allow",
    "thread.send": "ask",
    "thread.create": "ask",
    "thread.manage": "ask",
    network: "ask",
    internal: "ask",
  },
};

/** A per-mod choice wins over a global one, which wins over the origin default. */
export function resolveDynamicCapabilityDecision(
  policies: DynamicPolicies,
  input: {
    readonly modId: DynamicModId;
    readonly originKind: DynamicModOrigin["kind"];
    readonly capability: DynamicCapability;
  },
): DynamicPolicyDecision {
  return (
    policies.mods[input.modId]?.[input.capability] ??
    policies.capabilities[input.capability] ??
    DYNAMIC_DEFAULT_POLICY[input.originKind === "import" ? "imported" : "local"][input.capability]
  );
}

// ── Index (the only thing pushed) ────────────────────────────────────────────────

export const DynamicModStatus = Schema.Literals(["ok", "errored", "quarantined"]);
export type DynamicModStatus = typeof DynamicModStatus.Type;

export const DynamicIndexView = Schema.Struct({
  id: DynamicViewId,
  name: DynamicViewName,
  builtIn: Schema.optionalKey(Schema.Literal("original")),
  modCount: NonNegativeInt,
  themeId: Schema.optionalKey(EnvironmentThemeId),
  updatedAt: IsoDateTime,
});
export type DynamicIndexView = typeof DynamicIndexView.Type;

export const DynamicLiveMod = Schema.Struct({
  id: DynamicModId,
  name: TrimmedNonEmptyString,
  revision: DynamicModRevision,
  bundleHash: DynamicBundleHash,
  contributes: Schema.Array(DynamicContribution),
  capabilities: Schema.Array(DynamicCapability),
  state: DynamicModState,
  status: DynamicModStatus,
  origin: DynamicModOrigin,
});
export type DynamicLiveMod = typeof DynamicLiveMod.Type;

export const DynamicDraftEntry = Schema.Struct({
  op: DynamicDraftOpKind,
  modId: DynamicModId,
  name: TrimmedNonEmptyString,
  revision: Schema.optionalKey(DynamicModRevision),
  at: IsoDateTime,
});
export type DynamicDraftEntry = typeof DynamicDraftEntry.Type;

export const DynamicLibraryMod = Schema.Struct({
  id: DynamicModId,
  name: TrimmedNonEmptyString,
  headRevision: DynamicModRevision,
  status: DynamicModStatus,
  disabled: Schema.Boolean,
  inViews: Schema.Array(DynamicViewId),
  origin: DynamicModOrigin,
});
export type DynamicLibraryMod = typeof DynamicLibraryMod.Type;

export const DynamicUiIndex = Schema.Struct({
  seq: NonNegativeInt,
  modsEnabled: Schema.Boolean,
  agentsMayChangeUi: Schema.Boolean,
  activeViewId: DynamicViewId,
  views: Schema.Array(DynamicIndexView),
  live: Schema.Array(DynamicLiveMod),
  draft: Schema.Array(DynamicDraftEntry),
  library: Schema.Array(DynamicLibraryMod),
  policies: DynamicPolicies,
});
export type DynamicUiIndex = typeof DynamicUiIndex.Type;

export const DynamicHistorySummary = Schema.Struct({
  seq: NonNegativeInt,
  at: IsoDateTime,
  actor: DynamicActor,
  label: Schema.String.check(Schema.isMaxLength(200)),
});
export type DynamicHistorySummary = typeof DynamicHistorySummary.Type;

// ── RPC payloads ─────────────────────────────────────────────────────────────────

export const DynamicUiErrorCode = Schema.Literals([
  "E_NOT_FOUND",
  "E_INVALID",
  "E_CONFLICT",
  "E_DRAFT_NOT_EMPTY",
  "E_BUILT_IN_VIEW",
  "E_LIMIT",
  "E_COMPILE",
  "E_INTEGRITY",
  "E_AGENTS_DISABLED",
  "E_UNAVAILABLE",
  "E_STORAGE",
]);
export type DynamicUiErrorCode = typeof DynamicUiErrorCode.Type;

export class DynamicUiError extends Schema.TaggedError<DynamicUiError>()("DynamicUiError", {
  code: DynamicUiErrorCode,
  message: Schema.String,
  /** With E_CONFLICT: the head revision the caller should rebase on. */
  headRevision: Schema.optionalKey(DynamicModRevision),
  /** With E_COMPILE: why an imported mod did not compile. */
  diagnostics: Schema.optionalKey(Schema.Array(DynamicDiagnostic)),
}) {}

export const DynamicUiSubscribeInput = Schema.Struct({
  clientId: DynamicClientId,
  surface: DynamicClientSurface,
  visible: Schema.Boolean,
});
export type DynamicUiSubscribeInput = typeof DynamicUiSubscribeInput.Type;

const DynamicStorageKey = TrimmedNonEmptyString.check(Schema.isMaxLength(128));

export const DynamicUiStreamEvent = Schema.Union([
  Schema.Struct({ type: Schema.Literal("index"), index: DynamicUiIndex }),
  Schema.Struct({ type: Schema.Literal("probe"), probe: DynamicProbe }),
  /** Another client wrote a `useModState` key. A null value means the key was removed. */
  Schema.Struct({
    type: Schema.Literal("storage"),
    modId: DynamicModId,
    key: DynamicStorageKey,
    value: Schema.Json,
  }),
]);
export type DynamicUiStreamEvent = typeof DynamicUiStreamEvent.Type;

const modCommand = <const Tag extends string>(tag: Tag) =>
  Schema.TaggedStruct(tag, { modId: DynamicModId });

export const DynamicUiCommand = Schema.Union([
  modCommand("Keep"),
  modCommand("Unkeep"),
  modCommand("Remove"),
  modCommand("RevertPending"),
  Schema.TaggedStruct("SetDisabled", { modId: DynamicModId, disabled: Schema.Boolean }),
  modCommand("DeleteMod"),
  Schema.TaggedStruct("RestoreRevision", { modId: DynamicModId, revision: DynamicModRevision }),
  modCommand("Unquarantine"),
  Schema.TaggedStruct("DiscardDraft", {}),
  /** Without `name`, folds the draft into the active view; with it, into a new view. */
  Schema.TaggedStruct("SaveView", { name: Schema.optionalKey(DynamicViewName) }),
  /** A non-empty draft needs `draft`, or the command fails with E_DRAFT_NOT_EMPTY. */
  Schema.TaggedStruct("SwitchView", {
    viewId: DynamicViewId,
    draft: Schema.optionalKey(Schema.Literals(["save", "discard"])),
  }),
  Schema.TaggedStruct("RenameView", { viewId: DynamicViewId, name: DynamicViewName }),
  Schema.TaggedStruct("DuplicateView", {
    viewId: DynamicViewId,
    name: Schema.optionalKey(DynamicViewName),
  }),
  Schema.TaggedStruct("DeleteView", { viewId: DynamicViewId }),
  Schema.TaggedStruct("Undo", { steps: Schema.optionalKey(PositiveInt) }),
  Schema.TaggedStruct("Redo", { steps: Schema.optionalKey(PositiveInt) }),
  Schema.TaggedStruct("SetModsEnabled", { enabled: Schema.Boolean }),
  Schema.TaggedStruct("SetAgentsMayChangeUi", { enabled: Schema.Boolean }),
  /** A null decision clears the choice. With `modId` it is that mod's override. */
  Schema.TaggedStruct("SetPolicy", {
    capability: DynamicCapability,
    decision: Schema.NullOr(DynamicPolicyDecision),
    modId: Schema.optionalKey(DynamicModId),
  }),
  /** Imported mods arrive as unsaved additions; a view package also creates its view. */
  Schema.TaggedStruct("ImportPackage", { package: DynamicPackage }),
  Schema.TaggedStruct("ExportPackage", {
    target: Schema.Union([
      Schema.Struct({
        kind: Schema.Literal("mod"),
        modId: DynamicModId,
        revision: Schema.optionalKey(DynamicModRevision),
      }),
      Schema.Struct({ kind: Schema.Literal("view"), viewId: DynamicViewId }),
    ]),
  }),
]);
export type DynamicUiCommand = typeof DynamicUiCommand.Type;
export type DynamicUiCommandTag = DynamicUiCommand["_tag"];

export const DynamicUiCommandResult = Schema.Struct({
  /** The state `seq` after the command; the index stream carries the new state. */
  seq: NonNegativeInt,
  /** A view the command created or activated, e.g. "View 2" after ★ on Original. */
  viewId: Schema.optionalKey(DynamicViewId),
  /** ImportPackage: the mods it added. */
  importedModIds: Schema.optionalKey(Schema.Array(DynamicModId)),
  /** ExportPackage: the package. */
  package: Schema.optionalKey(DynamicPackage),
});
export type DynamicUiCommandResult = typeof DynamicUiCommandResult.Type;

export const DynamicUiGetBundleInput = Schema.Struct({ hash: DynamicBundleHash });
export const DynamicUiGetBundleResult = Schema.Struct({
  entry: DynamicModFilePath,
  files: Schema.Record(DynamicModFilePath, Schema.String),
  css: Schema.NullOr(Schema.String),
});
export type DynamicUiGetBundleResult = typeof DynamicUiGetBundleResult.Type;

export const DynamicUiGetSourceInput = Schema.Struct({
  modId: DynamicModId,
  revision: DynamicModRevision,
});
export const DynamicUiGetSourceResult = Schema.Struct({
  manifest: DynamicModManifest,
  files: DynamicModFiles,
});
export type DynamicUiGetSourceResult = typeof DynamicUiGetSourceResult.Type;

export const DynamicUiReport = Schema.Union([
  Schema.TaggedStruct("Presence", {
    visible: Schema.Boolean,
    focusedAt: Schema.NullOr(IsoDateTime),
    route: DynamicRoute,
  }),
  Schema.TaggedStruct("Mounted", {
    modId: DynamicModId,
    revision: DynamicModRevision,
    contributions: Schema.Array(DynamicContributionMount),
    css: Schema.NullOr(DynamicCssMount),
    unstyledClasses: Schema.Array(Schema.String).check(Schema.isMaxLength(100)),
    layoutWarnings: Schema.optionalKey(DynamicLayoutWarningList),
    collisions: Schema.optionalKey(DynamicLayoutWarningList),
  }),
  Schema.TaggedStruct("Errors", {
    modId: DynamicModId,
    revision: DynamicModRevision,
    errors: Schema.Array(DynamicRuntimeError).check(
      Schema.isMaxLength(DYNAMIC_MOD_LIMITS.reportErrors),
    ),
  }),
  Schema.TaggedStruct("ProbeReply", { probeId: DynamicProbeId, result: DynamicProbeResult }),
]);
export type DynamicUiReport = typeof DynamicUiReport.Type;

export const DynamicUiReportInput = Schema.Struct({
  clientId: DynamicClientId,
  report: DynamicUiReport,
});
export type DynamicUiReportInput = typeof DynamicUiReportInput.Type;

export const DynamicUiStorageGetInput = Schema.Struct({ modId: DynamicModId });
export const DynamicUiStorageGetResult = Schema.Struct({
  values: Schema.Record(Schema.String, Schema.Json),
});
export type DynamicUiStorageGetResult = typeof DynamicUiStorageGetResult.Type;

/** Last write wins; the server caps each mod at `DYNAMIC_MOD_LIMITS.modStateBytes`. */
export const DynamicUiStorageSetInput = Schema.Struct({
  modId: DynamicModId,
  key: DynamicStorageKey,
  value: Schema.Json,
});
export type DynamicUiStorageSetInput = typeof DynamicUiStorageSetInput.Type;
