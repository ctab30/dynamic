import { type DynamicContribution, dynamicContributionKey } from "@t3tools/contracts";
import { expect, it } from "vite-plus/test";

import { cases } from "./cases.ts";
import { type Attempt, grade, resultProblems } from "./grade.ts";
import { authoringToolDefinitions, type Mounter, openSession } from "./session.ts";

/** A window where every contribution mounts cleanly: the compile path is real, the screen is not. */
const mountsEverything: Mounter = async (mod) => [
  {
    _tag: "Mounted",
    modId: mod.id,
    revision: mod.revision,
    contributions: mod.contributes.map((contribution: DynamicContribution) => ({
      key: dynamicContributionKey(contribution),
      mounted: true,
    })),
    css: null,
    unstyledClasses: [],
  },
];

const mounted = (key: string, extra: Record<string, unknown> = {}) => ({
  ok: true,
  mount: { status: "mounted", contributions: [{ key, mounted: true }], errors: [], ...extra },
});

it("advertises only the guide, status and apply tools, with their real schemas", () => {
  const tools = authoringToolDefinitions();
  expect(tools.map((tool) => tool.name)).toEqual(["ui_guide", "ui_mod_status", "ui_mod_apply"]);
  expect(tools.every((tool) => tool.description.length > 0)).toBe(true);
  expect(tools[2]?.input_schema).toMatchObject({ properties: { id: {}, edits: {} } });
});

it.each(cases.map((entry) => entry.id))(
  "the reference answer to %s compiles and passes",
  async (id) => {
    const entry = cases.find((candidate) => candidate.id === id)!;
    const session = await openSession(mountsEverything);
    try {
      if (entry.seed !== undefined) await session.call("ui_mod_apply", { ...entry.seed.apply });
      const attempts: Array<Attempt> = [];
      for (const input of entry.reference) {
        attempts.push({ input, result: await session.call("ui_mod_apply", { ...input }) });
      }
      expect(grade(entry, attempts)).toMatchObject({ passed: true, problems: [] });
    } finally {
      await session.close();
    }
  },
);

it("names what keeps a result from being a working mod", () => {
  const kinds = { kinds: ["slot"] as const };
  expect(resultProblems(kinds, mounted("slot:sidebar.footer:Card"))).toEqual([]);
  expect(
    resultProblems(kinds, {
      ok: false,
      compile: { diagnostics: [{ code: "E_SYNTAX", message: "Unexpected token." }] },
    }),
  ).toEqual(["Not applied: E_SYNTAX Unexpected token."]);
  expect(
    resultProblems(kinds, {
      ok: true,
      mount: {
        status: "errors",
        contributions: [{ key: "slot:sidebar.footer:Card", mounted: false, reason: "error" }],
        errors: [{ phase: "render", message: "boom" }],
        unstyledClasses: ["card"],
      },
    }),
  ).toEqual([
    "Mount status errors.",
    "render error: boom",
    "Classes with no CSS: card.",
    "No contribution mounted.",
  ]);
  expect(resultProblems(kinds, mounted("panel:p:Panel"))).toEqual([
    "panel:p:Panel is a panel; this task wants slot.",
  ]);
  expect(resultProblems(kinds, { _tag: "OrchestratorMcpFailure", message: "denied" })).toEqual([
    "Not applied: denied",
  ]);
});

it("scores the first apply alone and a repair only on the seeded mod, within budget", () => {
  const fresh = cases.find((entry) => entry.id === "first-sidebar-count")!;
  const bad = { input: { id: "a" }, result: { ok: false, compile: { diagnostics: [] } } };
  const good = { input: { id: "a" }, result: mounted("slot:sidebar.footer:A") };
  expect(grade(fresh, [bad, good])).toMatchObject({ firstApply: false, passed: true, applies: 2 });
  expect(grade(fresh, [bad, bad, bad, good])).toMatchObject({ passed: false, applies: 3 });
  expect(grade(fresh, [])).toMatchObject({
    firstApply: false,
    passed: false,
    problems: ["Never called ui_mod_apply."],
  });

  const repair = cases.find((entry) => entry.id === "repair-render-error")!;
  const fix = (id: string, edits: boolean) => ({
    input: { id, ...(edits ? { edits: [{ file: "mod.tsx", find: "a", replace: "b" }] } : {}) },
    result: mounted("slot:sidebar.footer:RunningCount"),
  });
  const seedFailed = { ok: true, mount: { status: "errors", errors: [{ phase: "render" }] } };
  expect(grade(repair, [fix("running-count", true)], seedFailed)).toMatchObject({
    firstApply: null,
    passed: true,
    usedEdits: true,
  });
  expect(grade(repair, [fix("running-count-2", false)], seedFailed).passed).toBe(false);
  expect(grade(repair, [bad, bad, fix("running-count", true)], seedFailed).passed).toBe(false);
  expect(
    grade(repair, [fix("running-count", true)], mounted("slot:sidebar.footer:RunningCount")),
  ).toMatchObject({
    passed: false,
    problems: ["The seed worked, so this case tests no repair. Fix the case."],
  });
});
