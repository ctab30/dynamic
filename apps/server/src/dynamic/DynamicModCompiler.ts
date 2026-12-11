import {
  type DynamicCapability,
  type DynamicCompileResult,
  type DynamicContribution,
  type DynamicDiagnostic,
  type DynamicDiagnosticCode,
  DYNAMIC_MOD_LIMITS,
  DynamicModFilePath,
  DynamicModManifest,
  dynamicContributionKey,
} from "@t3tools/contracts";
import {
  DYNAMIC_ANCHOR_HOOKS,
  DYNAMIC_ENGINE_VERSION,
  DYNAMIC_HOST_ACTION_CAPABILITIES,
  DYNAMIC_HOST_EVENT_CAPABILITIES,
  DYNAMIC_HOST_EXPORT_CAPABILITIES,
  DYNAMIC_OVERRIDES,
  DYNAMIC_SLOTS,
  DYNAMIC_SPECIFIER_SUGGESTIONS,
  dynamicOverride,
  dynamicOverrideAllowsMode,
  isDynamicSlotId,
  resolveDynamicSpecifier,
} from "@t3tools/shared/dynamic/catalog";
import {
  type DynamicHostManifest,
  HOST_MANIFEST,
} from "@t3tools/shared/dynamic/hostManifest.generated";
import { THEME_CSS_HOOKS, themeCssLoadsRemoteFiles } from "@t3tools/shared/themeCss";
import * as Cause from "effect/Cause";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Schema from "effect/Schema";
import * as EsModuleLexer from "es-module-lexer";
import * as Sucrase from "sucrase";

import {
  canonicalJson,
  codeFrame,
  didYouMean,
  nearestNames,
  positionAt,
  sha256Hex,
} from "./support.ts";

/**
 * Part of every source hash: a compiler change rebuilds stored bundles lazily (§4.1 step 11).
 * Bump the suffix whenever the emitted code changes shape.
 */
export const DYNAMIC_COMPILER_VERSION = "sucrase-3.35.1+1";

export interface CompileModInput {
  /** Raw manifest; defaults are filled and limits checked here. */
  readonly manifest: unknown;
  readonly files: Readonly<Record<string, string>>;
  /** The revision this compile is for; it is part of every `sourceURL` and the bundle hash. */
  readonly revision: number;
  /** The head revision's source hash: an equal hash returns `unchanged: true`. */
  readonly headSourceHash?: string | undefined;
  /** Defaults to the generated `HOST_MANIFEST`. */
  readonly hostManifest?: DynamicHostManifest | undefined;
}

export interface CompiledMod extends DynamicCompileResult {
  /** The validated manifest with recomputed capabilities; null when it did not decode. */
  readonly manifest: DynamicModManifest | null;
  /** Hash of everything the bundle is built from except the revision; null when invalid. */
  readonly sourceHash: string | null;
}

const CAPABILITY_ORDER: ReadonlyArray<DynamicCapability> = [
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

const SCRIPT_EXTENSION = /\.(?:tsx|ts)$/;
const RELATIVE_EXTENSIONS = ["", ".tsx", ".ts", ".json", "/index.tsx", "/index.ts"];
const PNG_DATA_URL_PREFIX = "data:image/png;base64,";
const WRAPPER_PARAMS = [
  "require",
  "exports",
  "module",
  "setTimeout",
  "setInterval",
  "clearTimeout",
  "clearInterval",
  "requestAnimationFrame",
  "cancelAnimationFrame",
].join(",");

const decodeManifestExit = Schema.decodeUnknownExit(DynamicModManifest);
const isModFilePath = Schema.is(DynamicModFilePath);

class Diagnostics {
  readonly errors: Array<DynamicDiagnostic> = [];
  readonly warnings: Array<DynamicDiagnostic> = [];

  add(
    code: DynamicDiagnosticCode,
    message: string,
    at: {
      readonly file?: string;
      readonly source?: string;
      readonly line?: number;
      readonly column?: number;
      readonly hint?: string | undefined;
    } = {},
  ): void {
    const line = at.line ?? 0;
    const column = at.column ?? 0;
    const diagnostic: DynamicDiagnostic = {
      severity: code.startsWith("W_") ? "warning" : "error",
      code,
      file: at.file ?? "",
      line,
      column,
      message,
      ...(at.source !== undefined && line > 0 ? { frame: codeFrame(at.source, line, column) } : {}),
      ...(at.hint === undefined ? {} : { hint: at.hint }),
    };
    (diagnostic.severity === "error" ? this.errors : this.warnings).push(diagnostic);
  }
}

const byteLength = (text: string) => Buffer.byteLength(text, "utf8");

/** Satisfies `^1.0.0`, `~1.0.0`, `>=1.0.0`, `1.x`, `1`, `*` and exact versions. */
export function engineRangeAccepts(range: string, version = DYNAMIC_ENGINE_VERSION): boolean {
  const parse = (text: string) => text.split(".").map((part) => Number.parseInt(part, 10));
  const [major = 0, minor = 0, patch = 0] = parse(version);
  const compare = (other: ReadonlyArray<number>) =>
    major - (other[0] ?? 0) || minor - (other[1] ?? 0) || patch - (other[2] ?? 0);
  return range
    .split("||")
    .map((part) => part.trim())
    .some((part) => {
      if (part === "*" || part === "") return true;
      const match = /^(\^|~|>=|=)?\s*v?(\d+)(?:\.(\d+|x|\*))?(?:\.(\d+|x|\*))?(?:-[\w.-]+)?$/.exec(
        part,
      );
      if (match === null) return false;
      const operator = match[1] ?? "=";
      const wanted = [match[2], match[3], match[4]].map((piece) =>
        piece === undefined || piece === "x" || piece === "*" ? null : Number(piece),
      );
      const floor = wanted.map((piece) => piece ?? 0);
      if (operator === ">=") return compare(floor) >= 0;
      if (operator === "^") {
        if (compare(floor) < 0) return false;
        if ((wanted[0] ?? 0) > 0) return major === wanted[0];
        if ((wanted[1] ?? 0) > 0) return major === 0 && minor === wanted[1];
        return major === 0 && minor === 0 && patch === (wanted[2] ?? 0);
      }
      if (operator === "~") {
        return compare(floor) >= 0 && major === wanted[0] && minor === (wanted[1] ?? minor);
      }
      return (
        major === wanted[0] &&
        (wanted[1] === null || minor === wanted[1]) &&
        (wanted[2] === null || patch === wanted[2])
      );
    });
}

function normalizeModPath(fromFile: string, specifier: string): string | null {
  const parts = fromFile.split("/").slice(0, -1);
  for (const segment of specifier.split("/")) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") {
      if (parts.length === 0) return null;
      parts.pop();
      continue;
    }
    parts.push(segment);
  }
  return parts.join("/");
}

function resolveRelative(
  fromFile: string,
  specifier: string,
  files: Readonly<Record<string, string>>,
): string | null {
  const base = normalizeModPath(fromFile, specifier);
  if (base === null) return null;
  for (const extension of RELATIVE_EXTENSIONS) {
    const candidate = `${base}${extension}`;
    if (candidate !== "" && Object.hasOwn(files, candidate) && !candidate.endsWith(".css")) {
      return candidate;
    }
  }
  return null;
}

interface ImportClause {
  readonly names: ReadonlyArray<string>;
  /** `import * as ns`: every name, unchecked. */
  readonly star: boolean;
}

/** Reads the imported names from an `import …` or `export … from` statement. */
function parseImportClause(statement: string): ImportClause {
  const text = statement.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
  const head = text.replace(/\bfrom\s*["'][^"']*["']\s*;?\s*$/, "");
  const names: Array<string> = [];
  const braces = /\{([^}]*)\}/.exec(head);
  if (braces?.[1] !== undefined) {
    for (const raw of braces[1].split(",")) {
      const entry = raw.trim().replace(/^type\s+/, "");
      if (entry === "") continue;
      const imported = entry.split(/\s+as\s+/)[0]?.trim();
      if (imported !== undefined && imported !== "") names.push(imported.replace(/["']/g, ""));
    }
  }
  const star = /\*\s*as\s+[\w$]+/.test(head);
  const withoutBraces = head.replace(/\{[^}]*\}/g, "").replace(/\*\s*as\s+[\w$]+/, "");
  if (/^\s*import\s+[\w$]+\s*(?:,|$)/.test(withoutBraces.trim())) names.push("default");
  return { names, star };
}

interface ParsedFile {
  readonly path: string;
  readonly source: string;
  readonly esm: string;
  readonly exports: ReadonlyArray<string>;
  /** Relative specifier → resolved mod path. */
  readonly relative: ReadonlyMap<string, string>;
  readonly starReexports: ReadonlyArray<string>;
}

/** Locates a specifier in the original source, since sucrase keeps lines but not columns. */
function specifierPosition(source: string, esm: string, start: number, specifier: string) {
  const { line } = positionAt(esm, start);
  const sourceLine = source.split("\n")[line - 1] ?? "";
  const column = sourceLine.indexOf(specifier);
  return { line, column: column >= 0 ? column + 1 : positionAt(esm, start).column };
}

function firstMatchPosition(source: string, pattern: RegExp) {
  const match = pattern.exec(source);
  return match === null ? null : positionAt(source, match.index);
}

/** True when every class, id and attribute in each compound is a documented stable hook. */
export function isStableAnchorSelector(selector: string): boolean {
  const quoteless = (token: string) => token.replace(/'/g, '"').replace(/\s+/g, "");
  const stableTokens = new Set<string>();
  const stableAttributes = new Set<string>();
  for (const { selector: hook } of [...THEME_CSS_HOOKS, ...DYNAMIC_ANCHOR_HOOKS]) {
    const bare = /^\[([\w-]+)\]$/.exec(hook);
    if (bare?.[1] !== undefined) stableAttributes.add(bare[1]);
    else stableTokens.add(quoteless(hook));
  }
  const components = selector.match(/\[[^\]]*\]|[.#][\w-]+/g) ?? [];
  if (components.length === 0) return false;
  return components.every((component) => {
    if (stableTokens.has(quoteless(component))) return true;
    const attribute = /^\[\s*([\w-]+)/.exec(component)?.[1];
    return attribute !== undefined && stableAttributes.has(attribute);
  });
}

const SCANS: ReadonlyArray<{
  readonly code: DynamicDiagnosticCode;
  readonly pattern: RegExp;
  readonly capability: DynamicCapability | null;
  readonly message: string;
}> = [
  {
    code: "W_DESKTOP_BRIDGE",
    pattern: /\bdesktopBridge\b/,
    capability: "internal",
    message: "Uses window.desktopBridge, which reaches the desktop shell directly.",
  },
  {
    code: "W_EVAL",
    pattern: /\beval\s*\(|\bnew\s+Function\s*\(/,
    capability: null,
    message: "Evaluates code from a string. Mods cannot use eval or new Function under the CSP.",
  },
  {
    code: "W_NETWORK",
    pattern: /\bfetch\s*\(|\bWebSocket\b|\bEventSource\b|\bXMLHttpRequest\b/,
    capability: "network",
    message: "Makes network requests; the user sees the mod flagged for network access.",
  },
  {
    code: "W_APP_STORAGE",
    pattern: /localStorage[\s\S]{0,80}?["'`]t3code/,
    capability: null,
    message: "Touches the app's own localStorage keys. Use useModState or useDeviceState.",
  },
];

/**
 * Compiles a mod package to CJS-wrapped blob modules (docs/dynamic/ENGINE_SPEC.md §4.1). Never
 * fails: every problem is a diagnostic, and `ok` is false when any is an error.
 */
export const compileMod = Effect.fn("DynamicModCompiler.compile")(function* (
  input: CompileModInput,
) {
  yield* Effect.promise(() => EsModuleLexer.init());
  return compileModSync(input);
});

/** `compileMod` after the lexer's wasm is ready. */
function compileModSync(input: CompileModInput): CompiledMod {
  const host = input.hostManifest ?? HOST_MANIFEST;
  const diagnostics = new Diagnostics();
  const capabilities = new Set<DynamicCapability>();
  const fail = (manifest: DynamicModManifest | null): CompiledMod => ({
    ok: false,
    diagnostics: diagnostics.errors,
    warnings: diagnostics.warnings,
    capabilities: CAPABILITY_ORDER.filter((capability) => capabilities.has(capability)),
    contributions: manifest?.contributes.map(dynamicContributionKey) ?? [],
    manifest,
    sourceHash: null,
  });

  // 1. Manifest.
  const decoded = decodeManifestExit(input.manifest, { errors: "all" });
  if (Exit.isFailure(decoded)) {
    const error = Cause.squash(decoded.cause);
    const message = error instanceof Error ? error.message : "The manifest is invalid.";
    diagnostics.add("E_MANIFEST", `Invalid manifest: ${message}`);
    return fail(null);
  }
  const manifest = decoded.value;
  if (!engineRangeAccepts(manifest.engine)) {
    diagnostics.add(
      "E_ENGINE_RANGE",
      `Engine range "${manifest.engine}" does not include ${DYNAMIC_ENGINE_VERSION}.`,
      { hint: `Use "^${DYNAMIC_ENGINE_VERSION}".` },
    );
  }

  // 2. Files and limits.
  const files = input.files;
  const paths = Object.keys(files).toSorted();
  let sourceBytes = 0;
  let sourceFiles = 0;
  for (const path of paths) {
    if (!isModFilePath(path)) {
      diagnostics.add(
        "E_MANIFEST",
        `"${path}" is not a valid mod file path. Use relative paths ending in .tsx, .ts, .css or .json.`,
        { file: path },
      );
      continue;
    }
    const text = files[path] ?? "";
    if (path === manifest.preview) continue;
    sourceFiles += 1;
    sourceBytes += byteLength(text);
  }
  if (sourceFiles > DYNAMIC_MOD_LIMITS.sourceFiles) {
    diagnostics.add(
      "E_LIMIT",
      `A mod holds at most ${DYNAMIC_MOD_LIMITS.sourceFiles} files; this one has ${sourceFiles}.`,
    );
  }
  if (sourceBytes > DYNAMIC_MOD_LIMITS.sourceBytes) {
    diagnostics.add(
      "E_LIMIT",
      `Source is ${sourceBytes} bytes; the limit is ${DYNAMIC_MOD_LIMITS.sourceBytes}.`,
    );
  }
  for (const [role, path] of [
    ["entry", manifest.entry],
    ["css", manifest.css],
    ["preview", manifest.preview],
  ] as const) {
    if (path !== undefined && !Object.hasOwn(files, path)) {
      diagnostics.add("E_MANIFEST", `The manifest's ${role} "${path}" is not in the files.`, {
        hint: didYouMean(path, paths),
      });
    }
  }
  if (!SCRIPT_EXTENSION.test(manifest.entry)) {
    diagnostics.add("E_MANIFEST", `The entry "${manifest.entry}" must be a .tsx or .ts file.`);
  }
  if (manifest.css !== undefined && !manifest.css.endsWith(".css")) {
    diagnostics.add("E_MANIFEST", `The css file "${manifest.css}" must end in .css.`);
  }
  if (manifest.preview !== undefined && Object.hasOwn(files, manifest.preview)) {
    const preview = files[manifest.preview] ?? "";
    if (!manifest.preview.endsWith(".png") || !preview.startsWith(PNG_DATA_URL_PREFIX)) {
      diagnostics.add(
        "E_MANIFEST",
        `The preview must be a .png file holding a "${PNG_DATA_URL_PREFIX}…" URL.`,
        { file: manifest.preview },
      );
    } else if (
      Buffer.from(preview.slice(PNG_DATA_URL_PREFIX.length), "base64").length >
      DYNAMIC_MOD_LIMITS.previewBytes
    ) {
      diagnostics.add(
        "E_LIMIT",
        `The preview is larger than ${DYNAMIC_MOD_LIMITS.previewBytes} bytes.`,
        { file: manifest.preview },
      );
    }
  }
  if (diagnostics.errors.length > 0) return fail(manifest);

  // 3. ESM pass, lexing and import checks per script file.
  const parsed = new Map<string, ParsedFile>();
  const hostModuleKeys = Object.keys(host.modules);
  for (const path of paths) {
    const source = files[path] ?? "";
    if (path.endsWith(".json")) {
      try {
        JSON.parse(source);
      } catch (error) {
        diagnostics.add("E_SYNTAX", `Invalid JSON: ${(error as Error).message}`, { file: path });
      }
      continue;
    }
    if (!SCRIPT_EXTENSION.test(path)) continue;
    let esm: string;
    try {
      esm = Sucrase.transform(source, {
        transforms: path.endsWith(".tsx") ? ["typescript", "jsx"] : ["typescript"],
        jsxRuntime: "automatic",
        production: true,
        disableESTransforms: true,
        filePath: path,
      }).code;
    } catch (error) {
      const loc = (error as { loc?: { line?: number; column?: number } }).loc;
      const line = loc?.line ?? 0;
      const column = loc?.column === undefined ? 0 : loc.column + 1;
      diagnostics.add(
        "E_SYNTAX",
        String((error as Error).message ?? error)
          .replace(/^Error transforming [^:]*:\s*/, "")
          .replace(/\s*\(\d+:\d+\)$/, ""),
        { file: path, source, line, column },
      );
      continue;
    }

    let lexed: ReturnType<typeof EsModuleLexer.parse>;
    try {
      lexed = EsModuleLexer.parse(esm, path);
    } catch (error) {
      const offset = (error as { idx?: number }).idx ?? 0;
      const { line, column } = positionAt(esm, offset);
      diagnostics.add("E_SYNTAX", "Could not read the module's imports and exports.", {
        file: path,
        source,
        line,
        column,
      });
      continue;
    }
    const [imports, exports] = lexed;
    const relative = new Map<string, string>();
    const starReexports: Array<string> = [];
    for (const entry of imports) {
      if (entry.type === "import-meta") continue;
      const specifier = entry.specifier;
      if (specifier === undefined) {
        const { line, column } = positionAt(esm, entry.importStart);
        diagnostics.add("E_IMPORT_UNKNOWN_MODULE", "A dynamic import needs a string literal.", {
          file: path,
          source,
          line,
          column,
        });
        continue;
      }
      const at = { file: path, source, ...specifierPosition(source, esm, entry.start, specifier) };
      const resolution = resolveDynamicSpecifier(specifier);
      if (resolution === null) {
        diagnostics.add("E_IMPORT_UNKNOWN_MODULE", `Mods cannot import "${specifier}".`, {
          ...at,
          hint:
            didYouMean(specifier, [...DYNAMIC_SPECIFIER_SUGGESTIONS, ...hostModuleKeys]) ??
            `Allowed: ${DYNAMIC_SPECIFIER_SUGGESTIONS.join(", ")}, and relative files.`,
        });
        continue;
      }
      if (resolution.capability !== null) capabilities.add(resolution.capability);
      if (resolution.kind === "relative") {
        const target = resolveRelative(path, specifier, files);
        if (target === null) {
          diagnostics.add("E_IMPORT_FILE_MISSING", `"${specifier}" is not a file in this mod.`, {
            ...at,
            hint: didYouMean(
              normalizeModPath(path, specifier) ?? specifier,
              paths.flatMap((candidate) => [
                candidate,
                candidate.replace(/\.(?:tsx|ts|json)$/, ""),
              ]),
            ),
          });
          continue;
        }
        relative.set(specifier, target);
      }
      if (entry.type === "reexport-star") {
        const target = relative.get(specifier);
        if (target !== undefined) starReexports.push(target);
        continue;
      }
      if (entry.type !== "static") continue;
      const clause = parseImportClause(esm.slice(entry.importStart, entry.importEnd));
      if (resolution.kind === "host") {
        for (const name of clause.names) {
          const capability =
            DYNAMIC_HOST_EXPORT_CAPABILITIES[name as keyof typeof DYNAMIC_HOST_EXPORT_CAPABILITIES];
          if (capability !== undefined) capabilities.add(capability);
        }
      }
      if (resolution.kind === "ui" || resolution.kind === "app") {
        const prefix = resolution.kind === "ui" ? "@dynamic/ui/" : "@dynamic/app/";
        const known = hostModuleKeys.filter((key) => key.startsWith(prefix));
        if (known.length > 0 && !Object.hasOwn(host.modules, specifier)) {
          diagnostics.add("E_IMPORT_UNKNOWN_MODULE", `"${specifier}" does not exist.`, {
            ...at,
            hint: didYouMean(specifier, known),
          });
          continue;
        }
      }
      const available = host.modules[specifier];
      if (available === undefined || clause.star) continue;
      for (const name of clause.names) {
        if (available.includes(name)) continue;
        const suggestions = nearestNames(name, available);
        diagnostics.add("E_HOST_EXPORT_MISSING", `"${specifier}" has no export named "${name}".`, {
          ...at,
          ...(suggestions.length > 0
            ? { hint: `Did you mean ${suggestions.map((s) => `"${s}"`).join(" or ")}?` }
            : {}),
        });
      }
    }

    // 4. Capabilities from host names used through `host.*` in setups and commands.
    for (const [name, capability] of Object.entries({
      ...DYNAMIC_HOST_EXPORT_CAPABILITIES,
      ...DYNAMIC_HOST_ACTION_CAPABILITIES,
    })) {
      if (
        new RegExp(`\\b${name}\\b`).test(esm) &&
        (name !== "navigate" || /\bnavigate\s*\(/.test(esm))
      ) {
        capabilities.add(capability);
      }
    }
    for (const [event, capability] of Object.entries(DYNAMIC_HOST_EVENT_CAPABILITIES)) {
      if (new RegExp(`\\bon\\s*\\(\\s*["'\`]${event.replace(".", "\\.")}["'\`]`).test(esm)) {
        capabilities.add(capability);
      }
    }
    for (const scan of SCANS) {
      const position = firstMatchPosition(source, scan.pattern);
      if (position === null) continue;
      if (scan.capability !== null) capabilities.add(scan.capability);
      diagnostics.add(scan.code, scan.message, { file: path, source, ...position });
    }

    parsed.set(path, {
      path,
      source,
      esm,
      exports: exports.flatMap((entry) => (entry.type === "reexport-all" ? [] : [entry.name])),
      relative,
      starReexports,
    });
  }

  // 5. Entry exports, following `export * from "./x"`.
  const entryExports = new Set<string>();
  const visit = (path: string, seen: Set<string>) => {
    if (seen.has(path)) return;
    seen.add(path);
    const file = parsed.get(path);
    if (file === undefined) return;
    for (const name of file.exports) {
      if (path === manifest.entry || name !== "default") entryExports.add(name);
    }
    for (const target of file.starReexports) visit(target, seen);
  };
  visit(manifest.entry, new Set());

  // 6. Contributions.
  const entryParsed = parsed.has(manifest.entry);
  manifest.contributes.forEach((contribution, index) => {
    const where = `contributes[${index}]`;
    if (entryParsed && !entryExports.has(contribution.export)) {
      diagnostics.add(
        "E_EXPORT_MISSING",
        `${where} uses export "${contribution.export}", which ${manifest.entry} does not export.`,
        {
          file: manifest.entry,
          hint:
            didYouMean(contribution.export, entryExports) ??
            (entryExports.size > 0
              ? `Exports: ${[...entryExports].join(", ")}.`
              : `Add "export function ${contribution.export}() {…}".`),
        },
      );
    }
    checkContribution(contribution, where, diagnostics);
  });

  // 7. CSS.
  let css: string | null = null;
  if (manifest.css !== undefined && Object.hasOwn(files, manifest.css)) {
    css = files[manifest.css] ?? "";
    if (byteLength(css) > DYNAMIC_MOD_LIMITS.cssBytes) {
      diagnostics.add(
        "E_LIMIT",
        `CSS is ${byteLength(css)} bytes; the limit is ${DYNAMIC_MOD_LIMITS.cssBytes}.`,
        { file: manifest.css },
      );
    }
    if (themeCssLoadsRemoteFiles(css)) {
      capabilities.add("network");
      diagnostics.add(
        "W_NETWORK",
        "The CSS loads remote files (@import or url()). They are stripped unless the network permission allows them.",
        { file: manifest.css },
      );
    }
    const looping = firstMatchPosition(css, /\binfinite\b/);
    if (looping !== null) {
      diagnostics.add(
        "W_LOOPING_ANIMATION",
        "Looping animations repaint continuously and peg the GPU. Animate once.",
        { file: manifest.css, source: css, ...looping },
      );
    }
  }

  if (diagnostics.errors.length > 0) return fail(manifest);

  // 8. CJS pass and wrapping.
  const compiledFiles: Record<string, string> = {};
  let compiledBytes = 0;
  for (const path of paths) {
    const source = files[path] ?? "";
    let body: string;
    if (path.endsWith(".json")) {
      body = `module.exports = ${source.trim()};`;
    } else if (SCRIPT_EXTENSION.test(path)) {
      const file = parsed.get(path);
      body = Sucrase.transform(source, {
        transforms: path.endsWith(".tsx")
          ? ["typescript", "jsx", "imports"]
          : ["typescript", "imports"],
        jsxRuntime: "automatic",
        production: true,
        disableESTransforms: true,
        filePath: path,
      }).code.replace(
        /\brequire\((['"])(\.{1,2}\/[^'"]*)\1\)/g,
        (whole, _quote: string, specifier: string) => {
          const target = file?.relative.get(specifier);
          return target === undefined ? whole : `require(${JSON.stringify(`./${target}`)})`;
        },
      );
    } else {
      continue;
    }
    // The body starts on line 1, so runtime line numbers are source line numbers.
    const wrapped = `export default function(${WRAPPER_PARAMS}){${body}\n}\n//# sourceURL=dynamic-mod://${manifest.id}/${input.revision}/${path}\n`;
    compiledBytes += byteLength(wrapped);
    compiledFiles[path] = wrapped;
  }
  if (compiledBytes > DYNAMIC_MOD_LIMITS.compiledBytes) {
    diagnostics.add(
      "E_LIMIT",
      `Compiled output is ${compiledBytes} bytes; the limit is ${DYNAMIC_MOD_LIMITS.compiledBytes}.`,
    );
    return fail(manifest);
  }

  const finalCapabilities = CAPABILITY_ORDER.filter((capability) => capabilities.has(capability));
  const finalManifest: DynamicModManifest = { ...manifest, capabilities: finalCapabilities };
  const { capabilities: _claimed, ...hashedManifest } = manifest;
  const sourceHash = sha256Hex(
    canonicalJson({
      compiler: DYNAMIC_COMPILER_VERSION,
      host: host.hash,
      manifest: hashedManifest,
      files,
    }),
  );
  return {
    ok: true,
    diagnostics: [],
    warnings: diagnostics.warnings,
    capabilities: finalCapabilities,
    contributions: manifest.contributes.map(dynamicContributionKey),
    ...(input.headSourceHash === sourceHash ? { unchanged: true as const } : {}),
    bundle: {
      hash: sha256Hex(`${sourceHash}:${input.revision}`),
      entry: manifest.entry,
      files: compiledFiles,
      css,
      exports: [...entryExports].toSorted(),
    },
    manifest: finalManifest,
    sourceHash,
  };
}

function checkContribution(
  contribution: DynamicContribution,
  where: string,
  diagnostics: Diagnostics,
): void {
  switch (contribution.kind) {
    case "slot":
      if (!isDynamicSlotId(contribution.slot)) {
        diagnostics.add("E_UNKNOWN_SLOT", `${where}: there is no slot "${contribution.slot}".`, {
          hint:
            didYouMean(
              contribution.slot,
              DYNAMIC_SLOTS.map((slot) => slot.id),
            ) ?? `Slots: ${DYNAMIC_SLOTS.map((slot) => slot.id).join(", ")}.`,
        });
      }
      return;
    case "override": {
      const target = dynamicOverride(contribution.target);
      if (target === undefined) {
        diagnostics.add(
          "E_UNKNOWN_TARGET",
          `${where}: there is no override target "${contribution.target}".`,
          {
            hint:
              didYouMean(
                contribution.target,
                DYNAMIC_OVERRIDES.map((override) => override.id),
              ) ?? `Targets: ${DYNAMIC_OVERRIDES.map((override) => override.id).join(", ")}.`,
          },
        );
        return;
      }
      if (!dynamicOverrideAllowsMode(contribution.target, contribution.mode)) {
        diagnostics.add(
          "E_MODE_NOT_ALLOWED",
          `${where}: "${contribution.target}" does not allow mode "${contribution.mode}".`,
          { hint: `Allowed modes: ${target.modes.join(", ")}.` },
        );
      }
      return;
    }
    case "anchor":
      if (!isStableAnchorSelector(contribution.selector)) {
        diagnostics.add(
          "W_UNSTABLE_SELECTOR",
          `${where}: "${contribution.selector}" is not a stable hook and can break when the app updates.`,
          {
            hint: `Stable hooks: ${[...THEME_CSS_HOOKS, ...DYNAMIC_ANCHOR_HOOKS]
              .map((hook) => hook.selector)
              .join(", ")}.`,
          },
        );
      }
      return;
    default:
      return;
  }
}
