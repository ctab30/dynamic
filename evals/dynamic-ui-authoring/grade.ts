import type { AuthoringCase, ApplyInput } from "./cases.ts";

/** A fresh case passes when one of the first three applies works; the first is scored alone too. */
export const FRESH_APPLIES = 3;
/** A repair case passes when one of the two applies after the seed fixes the seeded mod. */
export const REPAIR_APPLIES = 2;

export interface Attempt {
  readonly input: ApplyInput;
  /** What `ui_mod_apply` returned to the agent: a `DynamicModApplyResult` or a tool failure. */
  readonly result: unknown;
}

export interface Grade {
  /** Fresh cases: the first apply worked. Repair cases: null. */
  readonly firstApply: boolean | null;
  /** One apply within the case's budget worked. */
  readonly passed: boolean;
  /** Applies until the first that worked, or every apply when none did. */
  readonly applies: number;
  /** Some apply after the first changed files with `edits`. */
  readonly usedEdits: boolean;
  readonly problems: ReadonlyArray<string>;
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const list = (value: unknown): ReadonlyArray<unknown> => (Array.isArray(value) ? value : []);

const text = (value: unknown, key: string) =>
  isRecord(value) && typeof value[key] === "string" ? value[key] : "";

/** Why one `ui_mod_apply` result is not a working mod on screen; empty when it is. */
export const resultProblems = (
  testCase: Pick<AuthoringCase, "kinds">,
  result: unknown,
): ReadonlyArray<string> => {
  if (!isRecord(result)) return ["The apply returned nothing."];
  if (result.ok !== true) {
    const compile = isRecord(result.compile) ? result.compile : {};
    const diagnostics = list(compile.diagnostics).map((diagnostic) =>
      `${text(diagnostic, "code")} ${text(diagnostic, "message")}`.trim(),
    );
    const failure = text(result, "message");
    return [
      `Not applied: ${diagnostics.join("; ") || failure || "the tool failed without a reason"}`,
    ];
  }
  const mount = isRecord(result.mount) ? result.mount : {};
  const problems: Array<string> = [];
  if (mount.status !== "mounted") problems.push(`Mount status ${String(mount.status)}.`);
  for (const error of list(mount.errors)) {
    problems.push(`${text(error, "phase")} error: ${text(error, "message")}`);
  }
  const unstyled = list(mount.unstyledClasses).filter(
    (name): name is string => typeof name === "string",
  );
  if (unstyled.length > 0) problems.push(`Classes with no CSS: ${unstyled.join(", ")}.`);
  const mounted = list(mount.contributions)
    .filter((entry) => isRecord(entry) && entry.mounted === true)
    .map((entry) => text(entry, "key"));
  if (mounted.length === 0) problems.push("No contribution mounted.");
  const kinds: ReadonlyArray<string> = testCase.kinds;
  for (const key of mounted) {
    const kind = key.split(":")[0] ?? "";
    if (!kinds.includes(kind)) {
      problems.push(`${key} is a ${kind}; this task wants ${testCase.kinds.join(" or ")}.`);
    }
  }
  return problems;
};

/**
 * Scores one sample's applies, in order, against its case. `seedResult` is what the seeded apply
 * returned; a seed that works leaves nothing to repair, so the sample fails as a broken case.
 */
export const grade = (
  testCase: AuthoringCase,
  attempts: ReadonlyArray<Attempt>,
  seedResult?: unknown,
): Grade => {
  const seedId = testCase.seed?.apply.id;
  const budget = seedId === undefined ? FRESH_APPLIES : REPAIR_APPLIES;
  const considered = attempts.slice(0, budget);
  const checked = considered.map((attempt) => {
    const problems = [...resultProblems(testCase, attempt.result)];
    if (seedId !== undefined && attempt.input.id !== seedId) {
      problems.unshift(`Applied ${attempt.input.id} instead of fixing ${seedId}.`);
    }
    return problems;
  });
  const firstWorking = checked.findIndex((problems) => problems.length === 0);
  const usedEdits = considered.some(
    (attempt, index) =>
      (seedId !== undefined || index > 0) && (attempt.input.edits?.length ?? 0) > 0,
  );
  const problems: Array<string> = [];
  const seedWorked = seedId !== undefined && resultProblems(testCase, seedResult).length === 0;
  if (seedWorked) problems.push("The seed worked, so this case tests no repair. Fix the case.");
  if (attempts.length === 0) problems.push("Never called ui_mod_apply.");
  if (firstWorking < 0 && checked.length > 0) {
    problems.push(
      `No apply worked within ${budget}. Last: ${checked.at(-1)!.join(" ")}`.slice(0, 1000),
    );
  }
  return {
    firstApply: seedId === undefined ? checked[0]?.length === 0 : null,
    passed: firstWorking >= 0 && !seedWorked,
    applies: firstWorking >= 0 ? firstWorking + 1 : considered.length,
    usedEdits,
    problems,
  };
};
