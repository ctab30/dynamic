// oxlint-disable effecttsgo/node-builtin-import -- content hashes are synchronous, pure helpers
import * as NodeCrypto from "node:crypto";

/** JSON with object keys sorted at every depth, so equal values always hash the same. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortKeys(value));
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value === null || typeof value !== "object") return value;
  const sorted: Record<string, unknown> = {};
  for (const key of Object.keys(value).toSorted()) {
    const entry = (value as Record<string, unknown>)[key];
    if (entry !== undefined) sorted[key] = sortKeys(entry);
  }
  return sorted;
}

export const sha256Hex = (text: string): string =>
  NodeCrypto.createHash("sha256").update(text).digest("hex");

/** The `sha256-<base64>` integrity string packages carry. */
export const sha256Integrity = (text: string): string =>
  `sha256-${NodeCrypto.createHash("sha256").update(text).digest("base64")}`;

function editDistance(left: string, right: string): number {
  const a = left.toLowerCase();
  const b = right.toLowerCase();
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      current[j] = Math.min(
        (previous[j] ?? 0) + 1,
        (current[j - 1] ?? 0) + 1,
        (previous[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[b.length] ?? 0;
}

/** Up to `limit` candidates close to `input`, nearest first. */
export function nearestNames(
  input: string,
  candidates: Iterable<string>,
  limit = 3,
): ReadonlyArray<string> {
  const budget = Math.max(2, Math.ceil(input.length / 3));
  const lowered = input.toLowerCase();
  return [...new Set(candidates)]
    .map((candidate) => {
      const distance = editDistance(input, candidate);
      // A shared prefix or containment counts as close even past the edit budget.
      const related =
        candidate.toLowerCase().includes(lowered) || lowered.includes(candidate.toLowerCase());
      return { candidate, distance: related ? Math.min(distance, budget) : distance };
    })
    .filter(({ distance }) => distance <= budget)
    .toSorted((a, b) => a.distance - b.distance || a.candidate.localeCompare(b.candidate))
    .slice(0, limit)
    .map(({ candidate }) => candidate);
}

export function didYouMean(input: string, candidates: Iterable<string>): string | undefined {
  const names = nearestNames(input, candidates);
  if (names.length === 0) return undefined;
  return `Did you mean ${names.map((name) => `"${name}"`).join(" or ")}?`;
}

/** 1-based line and column of a string offset. */
export function positionAt(text: string, offset: number): { line: number; column: number } {
  let line = 1;
  let lineStart = 0;
  for (let index = 0; index < offset && index < text.length; index += 1) {
    if (text.charCodeAt(index) === 10) {
      line += 1;
      lineStart = index + 1;
    }
  }
  return { line, column: offset - lineStart + 1 };
}

/** Three source lines around `line` (1-based) with a caret under `column`. */
export function codeFrame(source: string, line: number, column: number): string {
  const lines = source.split("\n");
  const first = Math.max(1, line - 1);
  const last = Math.min(lines.length, line + 1);
  const width = String(last).length;
  const out: Array<string> = [];
  for (let current = first; current <= last; current += 1) {
    const text = (lines[current - 1] ?? "").replace(/\r$/, "");
    const marker = current === line ? ">" : " ";
    out.push(`${marker} ${String(current).padStart(width)} | ${text}`);
    if (current === line && column > 0) {
      out.push(`  ${" ".repeat(width)} | ${" ".repeat(column - 1)}^`);
    }
  }
  return out.join("\n");
}
