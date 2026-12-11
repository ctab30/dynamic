#!/usr/bin/env node
// oxlint-disable effecttsgo/node-builtin-import, effecttsgo/global-console -- A one-shot generator; synchronous Node APIs keep it small.
// Writes packages/shared/src/dynamic/hostManifest.generated.ts: the `@dynamic/host` declarations
// agents read through `ui_guide`, and the export names of every module a mod may import, so the
// server compiler checks named imports without the web sources (docs/dynamic/ENGINE_SPEC.md §5.3).
//
//   vp run dynamic:manifest           regenerate
//   vp run dynamic:manifest --check   fail when the committed file is stale
import * as NodeCrypto from "node:crypto";
import * as NodeFS from "node:fs";
import * as NodeModule from "node:module";
import * as NodePath from "node:path";

// The legacy compiler API parses one file without a program, which keeps this fast.
import ts from "typescript-legacy";

const root = NodePath.resolve(import.meta.dirname, "..");
const webSrc = NodePath.join(root, "apps/web/src");
const hostApiPath = NodePath.join(root, "packages/shared/src/dynamic/hostApi.ts");
const outputPath = NodePath.join(root, "packages/shared/src/dynamic/hostManifest.generated.ts");
const ENGINE_VERSION = "1.0.0";

// Mirrors the `@dynamic/app` glob in apps/web/src/dynamic/host/modules.ts.
const APP_ROOTS: ReadonlyArray<readonly [string, RegExp]> = [
  ["components", /\.tsx?$/],
  ["state", /\.ts$/],
  ["hooks", /\.ts$/],
  ["lib", /\.ts$/],
  ["rpc", /\.ts$/],
];
const EXCLUDED = /\.(?:test|browser|stories)\.|\.d\.ts$/;

const parse = (path: string) =>
  ts.createSourceFile(path, NodeFS.readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true);

const hasModifier = (node: ts.Node, kind: ts.SyntaxKind) =>
  ts.canHaveModifiers(node) && (ts.getModifiers(node) ?? []).some((m) => m.kind === kind);

function bindingNames(name: ts.BindingName, into: Set<string>): void {
  if (ts.isIdentifier(name)) {
    into.add(name.text);
    return;
  }
  for (const element of name.elements) {
    if (!ts.isOmittedExpression(element)) bindingNames(element.name, into);
  }
}

function resolveRelative(from: string, specifier: string): string | null {
  const base = NodePath.resolve(NodePath.dirname(from), specifier);
  for (const candidate of [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    NodePath.join(base, "index.ts"),
    NodePath.join(base, "index.tsx"),
  ]) {
    if (/\.tsx?$/.test(candidate) && NodeFS.existsSync(candidate)) return candidate;
  }
  return null;
}

/** Runtime (value) export names of a module, read from its syntax. Types are left out. */
function valueExports(path: string, seen = new Set<string>()): Set<string> {
  const names = new Set<string>();
  if (seen.has(path)) return names;
  seen.add(path);
  for (const statement of parse(path).statements) {
    if (ts.isExportDeclaration(statement)) {
      if (statement.isTypeOnly) continue;
      const from =
        statement.moduleSpecifier && ts.isStringLiteral(statement.moduleSpecifier)
          ? statement.moduleSpecifier.text
          : null;
      const clause = statement.exportClause;
      if (clause === undefined) {
        const target = from?.startsWith(".") ? resolveRelative(path, from) : null;
        if (target) for (const name of valueExports(target, seen)) names.add(name);
      } else if (ts.isNamespaceExport(clause)) {
        names.add(clause.name.text);
      } else {
        for (const element of clause.elements) {
          if (!element.isTypeOnly) names.add(element.name.text);
        }
      }
      continue;
    }
    if (ts.isExportAssignment(statement)) {
      names.add("default");
      continue;
    }
    if (!hasModifier(statement, ts.SyntaxKind.ExportKeyword)) continue;
    const isDefault = hasModifier(statement, ts.SyntaxKind.DefaultKeyword);
    if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        bindingNames(declaration.name, names);
      }
    } else if (
      ts.isFunctionDeclaration(statement) ||
      ts.isClassDeclaration(statement) ||
      ts.isEnumDeclaration(statement)
    ) {
      if (isDefault) names.add("default");
      else if (statement.name) names.add(statement.name.text);
    } else if (ts.isModuleDeclaration(statement) && ts.isIdentifier(statement.name)) {
      names.add(statement.name.text);
    }
  }
  return names;
}

const sorted = (names: Iterable<string>) => [...names].toSorted();

function listFiles(dir: string, pattern: RegExp): string[] {
  return NodeFS.readdirSync(dir, { recursive: true })
    .map(String)
    .filter((file) => pattern.test(file) && !EXCLUDED.test(file))
    .map((file) => NodePath.join(dir, file));
}

const withoutExtension = (path: string) => path.replace(/\.tsx?$/, "");
const posix = (path: string) => path.split(NodePath.sep).join("/");

/** `DynamicHostApi`'s members as the module declarations a mod sees, and their names. */
function hostDeclarations(source: ts.SourceFile): {
  node: ts.InterfaceDeclaration;
  names: string[];
  text: string;
} {
  const api = source.statements.find(
    (statement): statement is ts.InterfaceDeclaration =>
      ts.isInterfaceDeclaration(statement) && statement.name.text === "DynamicHostApi",
  );
  if (!api) throw new Error("hostApi.ts has no DynamicHostApi interface.");
  const names: string[] = [];
  const lines: string[] = [];
  for (const member of api.members) {
    if (!member.name || !ts.isIdentifier(member.name)) continue;
    const name = member.name.text;
    names.push(name);
    const docs = ts
      .getJSDocCommentsAndTags(member)
      .map((doc) => doc.getText(source))
      .join("\n");
    if (docs) lines.push(docs);
    if (ts.isMethodSignature(member)) {
      const typeParameters = member.typeParameters
        ? `<${member.typeParameters.map((parameter) => parameter.getText(source)).join(", ")}>`
        : "";
      const parameters = member.parameters.map((parameter) => parameter.getText(source)).join(", ");
      const type = member.type?.getText(source) ?? "void";
      lines.push(`export declare function ${name}${typeParameters}(${parameters}): ${type};`);
    } else if (ts.isPropertySignature(member) && member.type) {
      lines.push(`export declare const ${name}: ${member.type.getText(source)};`);
    }
  }
  return { node: api, names, text: lines.join("\n") };
}

function hostTypesText(): { names: string[]; text: string } {
  const source = parse(hostApiPath);
  const declarations = hostDeclarations(source);
  // The interface repeats the declarations printed below; agents read the module form once.
  const api = declarations.node;
  const sourceText = `${source.text.slice(0, api.getStart(source))}/** Every export below, passed as \`host\` to effects and commands. */
export interface DynamicHostApi {}${source.text.slice(api.getEnd())}`;
  const withReactImports = sourceText.replace(
    /\/\/ host-types:react-start[\s\S]*?\/\/ host-types:react-end\n/,
    'import type { ComponentType, ReactNode } from "react";\nimport type * as AtomReact from "@effect/atom-react";\n',
  );
  if (withReactImports === sourceText) {
    throw new Error("hostApi.ts lost its host-types:react-start/end markers.");
  }
  return {
    names: declarations.names,
    text: `// @dynamic/host, engine ${ENGINE_VERSION}\n${withReactImports.trim()}\n\n${declarations.text}\n`,
  };
}

function lucideNames(): string[] {
  const require = NodeModule.createRequire(NodePath.join(root, "apps/web/package.json"));
  const lucide = require("lucide-react") as Record<string, unknown>;
  return sorted(
    Object.keys(lucide).filter(
      (name) =>
        /^[A-Z][A-Za-z0-9]*$/.test(name) && !name.endsWith("Icon") && !name.startsWith("Lucide"),
    ),
  );
}

function buildModules(hostNames: ReadonlyArray<string>): Record<string, string[]> {
  const modules: Record<string, string[]> = { "@dynamic/host": sorted(hostNames) };
  modules["@dynamic/icons"] = lucideNames();
  for (const file of listFiles(NodePath.join(webSrc, "components/ui"), /^[^/\\]+\.tsx$/)) {
    modules[`@dynamic/ui/${NodePath.basename(file, ".tsx")}`] = sorted(valueExports(file));
  }
  modules["@dynamic/ui/glass"] = sorted(
    valueExports(NodePath.join(webSrc, "dynamic/host/glass.tsx")),
  );
  for (const [dir, pattern] of APP_ROOTS) {
    for (const file of listFiles(NodePath.join(webSrc, dir), pattern)) {
      const names = valueExports(file);
      if (names.size === 0) continue;
      modules[`@dynamic/app/${posix(withoutExtension(NodePath.relative(webSrc, file)))}`] =
        sorted(names);
    }
  }
  return Object.fromEntries(Object.entries(modules).toSorted(([a], [b]) => (a < b ? -1 : 1)));
}

// A template literal keeps one line per string and the formatter leaves it as written.
const templateLiteral = (text: string) =>
  `\`${text.replaceAll("\\", "\\\\").replaceAll("`", "\\`").replaceAll("${", "\\${")}\``;

function render(): string {
  const types = hostTypesText();
  const modules = buildModules(types.names);
  const modulesJson = JSON.stringify(modules);
  const hash = NodeCrypto.createHash("sha256")
    .update(JSON.stringify({ engineVersion: ENGINE_VERSION, types: types.text, modules }))
    .digest("hex");
  return `// Generated by \`vp run dynamic:manifest\` (scripts/dynamic-host-manifest.ts). Do not edit.

export interface DynamicHostManifest {
  readonly engineVersion: string;
  /** Changes whenever any name or the host types change; part of every bundle hash. */
  readonly hash: string;
  /**
   * Export names by allowed specifier: \`@dynamic/host\`, \`@dynamic/icons\`, \`@dynamic/ui/<name>\`
   * and \`@dynamic/app/<path>\` (path under apps/web/src without extension).
   */
  readonly modules: Readonly<Record<string, ReadonlyArray<string>>>;
}

/**
 * The \`.d.ts\` text of packages/shared/src/dynamic/hostApi.ts, returned by \`ui_guide topic:"api"\`.
 * @public
 */
export const HOST_TYPES = ${templateLiteral(types.text)};

const modules: DynamicHostManifest["modules"] = JSON.parse(
  ${templateLiteral(modulesJson)},
);

/** @public */
export const HOST_MANIFEST: DynamicHostManifest = {
  engineVersion: "${ENGINE_VERSION}",
  hash: "${hash}",
  modules,
};
`;
}

const next = render();
const check = process.argv.includes("--check");
const current = NodeFS.existsSync(outputPath) ? NodeFS.readFileSync(outputPath, "utf8") : "";
if (check) {
  if (current !== next) {
    console.error(
      `${posix(NodePath.relative(root, outputPath))} is stale. Run \`vp run dynamic:manifest\`.`,
    );
    process.exitCode = 1;
  } else {
    console.log("The Dynamic host manifest matches the source.");
  }
} else if (current !== next) {
  NodeFS.writeFileSync(outputPath, next);
  console.log(`Wrote ${posix(NodePath.relative(root, outputPath))} (${next.length} bytes).`);
} else {
  console.log("The Dynamic host manifest is up to date.");
}
