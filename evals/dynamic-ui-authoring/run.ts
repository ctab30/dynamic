#!/usr/bin/env node
// An eval script, not server code: it reads and writes files directly.
// oxlint-disable effecttsgo/node-builtin-import
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import * as NodeUtil from "node:util";

import { OrchestratorMcpFailure } from "@t3tools/contracts";
import { t3CodeOrchestrationSections } from "@t3tools/provider-core/server/orchestrationInstructions";
import * as Effect from "effect/Effect";
import * as Schedule from "effect/Schedule";
import * as Schema from "effect/Schema";
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http";

import { startBrowserMounter } from "./browserMount.ts";
import { type ApplyInput, type AuthoringCase, cases } from "./cases.ts";
import { type Attempt, FRESH_APPLIES, grade, REPAIR_APPLIES } from "./grade.ts";
import {
  AUTHORING_TOOLS,
  type AuthoringSession,
  type AuthoringTool,
  authoringToolDefinitions,
  type Mounter,
  openSession,
} from "./session.ts";

const { values } = NodeUtil.parseArgs({
  options: {
    out: { type: "string" },
    model: { type: "string", multiple: true },
    case: { type: "string", multiple: true },
    samples: { type: "string", default: "3" },
    "max-steps": { type: "string", default: "12" },
    concurrency: { type: "string", default: "2" },
    baseline: { type: "string" },
    reference: { type: "boolean", default: false },
  },
});
if (!values.out) {
  throw new Error("Use --out <directory> [--model <id>] [--case <id>] [--reference].");
}
const outDirectory = values.out;
const reference = values.reference === true;
const models = reference ? ["reference"] : (values.model ?? ["claude-sonnet-5-5"]);
const selected = values.case ? cases.filter((entry) => values.case!.includes(entry.id)) : cases;
const samples = reference ? 1 : Number(values.samples);
const apiKey = process.env.ANTHROPIC_API_KEY ?? "";
if (!reference && apiKey === "") {
  throw new Error("Set ANTHROPIC_API_KEY in the repo root .env, or pass --reference.");
}

// The product's own line that sends interface requests to these tools.
const routingLine = t3CodeOrchestrationSections()
  .join("\n")
  .split("\n")
  .find((line) => line.includes("ui_mod_apply"));
const SYSTEM = [
  "You are a coding agent running inside Dynamic, the desktop app the user is chatting with you in.",
  routingLine ?? "",
  "In this session you have only the tools listed; you cannot read or edit files.",
].join("\n");

const Row = Schema.Struct({
  model: Schema.String,
  case: Schema.String,
  sample: Schema.Number,
  firstApply: Schema.NullOr(Schema.Boolean),
  passed: Schema.Boolean,
  applies: Schema.Number,
  usedEdits: Schema.Boolean,
  problems: Schema.Array(Schema.String),
  tokens: Schema.Number,
});
type Row = typeof Row.Type;
const encodeRow = Schema.encodeSync(Schema.fromJsonString(Row));
const decodeRow = Schema.decodeUnknownSync(Schema.fromJsonString(Row));

const Block = Schema.StructWithRest(Schema.Struct({ type: Schema.String }), [
  Schema.Record(Schema.String, Schema.Unknown),
]);
const decodeResponse = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      content: Schema.Array(Block),
      stop_reason: Schema.NullOr(Schema.String),
      usage: Schema.Struct({ input_tokens: Schema.Number, output_tokens: Schema.Number }),
    }),
  ),
);

const isToolFailure = Schema.is(OrchestratorMcpFailure);
const ANTHROPIC_URL = (
  process.env.T3CODE_EVAL_ANTHROPIC_URL ?? "https://api.anthropic.com/v1"
).replace(/\/+$/, "");

type Message = { readonly role: "user" | "assistant"; readonly content: ReadonlyArray<unknown> };

const toolResult = (id: string, result: unknown) => ({
  type: "tool_result",
  tool_use_id: id,
  content: JSON.stringify(result),
  ...(isToolFailure(result) ? { is_error: true } : {}),
});

const callModel = Effect.fn("evaluateDynamicUiAuthoring.callModel")(function* (
  model: string,
  messages: ReadonlyArray<Message>,
) {
  const client = (yield* HttpClient.HttpClient).pipe(
    HttpClient.retryTransient({
      retryOn: "errors-and-responses",
      schedule: Schedule.exponential("2 seconds"),
      times: 6,
    }),
  );
  const response = yield* HttpClientRequest.post(`${ANTHROPIC_URL}/messages`).pipe(
    HttpClientRequest.setHeaders({ "x-api-key": apiKey, "anthropic-version": "2023-06-01" }),
    HttpClientRequest.bodyJson({
      model,
      max_tokens: 16_000,
      system: SYSTEM,
      tools: authoringToolDefinitions(),
      messages,
    }),
    Effect.flatMap(client.execute),
  );
  const body = yield* response.text;
  if (response.status !== 200) {
    return yield* Effect.die(new Error(`Model API ${response.status}: ${body}`));
  }
  return decodeResponse(body);
});

const applyInput = (input: unknown): ApplyInput =>
  typeof input === "object" && input !== null ? (input as ApplyInput) : { id: "" };

/** Runs the seed, then the agent (or the case's reference applies), and returns every apply. */
const runSample = Effect.fn("evaluateDynamicUiAuthoring.runSample")(function* (
  session: AuthoringSession,
  entry: AuthoringCase,
  model: string,
) {
  const budget = entry.seed === undefined ? FRESH_APPLIES : REPAIR_APPLIES;
  const attempts: Array<Attempt> = [];
  const messages: Array<Message> = [];
  let seeded: unknown;
  if (entry.seed !== undefined) {
    seeded = yield* Effect.promise(() => session.call("ui_mod_apply", { ...entry.seed!.apply }));
    messages.push(
      { role: "user", content: [{ type: "text", text: entry.seed.request }] },
      {
        role: "assistant",
        content: [
          { type: "tool_use", id: "toolu_seed", name: "ui_mod_apply", input: entry.seed.apply },
        ],
      },
      { role: "user", content: [toolResult("toolu_seed", seeded)] },
      { role: "assistant", content: [{ type: "text", text: entry.seed.reply }] },
    );
  }
  if (model === "reference") {
    for (const input of entry.reference) {
      const result = yield* Effect.promise(() => session.call("ui_mod_apply", { ...input }));
      attempts.push({ input, result });
    }
    return { seeded, attempts, tokens: 0 };
  }
  messages.push({ role: "user", content: [{ type: "text", text: entry.task }] });
  let tokens = 0;
  for (let step = 0; step < Number(values["max-steps"]); step += 1) {
    const response = yield* callModel(model, messages);
    tokens += response.usage.input_tokens + response.usage.output_tokens;
    messages.push({ role: "assistant", content: response.content });
    const uses = response.content.filter((block) => block.type === "tool_use");
    if (uses.length === 0) break;
    const results: Array<unknown> = [];
    for (const use of uses) {
      const name = String(use.name);
      const result = (AUTHORING_TOOLS as ReadonlyArray<string>).includes(name)
        ? yield* Effect.promise(() =>
            session.call(name as AuthoringTool, (use.input ?? {}) as Record<string, unknown>),
          )
        : { error: `No tool named ${name}.` };
      if (name === "ui_mod_apply") attempts.push({ input: applyInput(use.input), result });
      results.push(toolResult(String(use.id), result));
    }
    messages.push({ role: "user", content: results });
    if (attempts.length >= budget) break;
  }
  return { seeded, attempts, tokens };
});

/** Half or more of a case's samples failing is the case failing. */
const passes = (rows: ReadonlyArray<Row>, model: string, id: string) => {
  const own = rows.filter((row) => row.model === model && row.case === id);
  return own.length > 0 && own.filter((row) => !row.passed).length < own.length / 2;
};

const rate = (rows: ReadonlyArray<Row>, pick: (row: Row) => boolean | null) => {
  const scored = rows.map(pick).filter((value): value is boolean => value !== null);
  return scored.length === 0
    ? "n/a"
    : `${scored.filter(Boolean).length}/${scored.length} (${Math.round((100 * scored.filter(Boolean).length) / scored.length)}%)`;
};

// Read before the run: the baseline may be the results file this run overwrites.
const baseline = values.baseline
  ? NodeFS.readFileSync(values.baseline, "utf8")
      .trim()
      .split("\n")
      .map((line) => decodeRow(line))
  : undefined;
NodeFS.mkdirSync(outDirectory, { recursive: true });
const browser = await startBrowserMounter(NodePath.join(outDirectory, "mount-client.log"));
const mount: Mounter = browser.mount;
try {
  const summary = await Effect.runPromise(
    Effect.gen(function* () {
      const rows = yield* Effect.forEach(
        models.flatMap((model) =>
          selected.flatMap((entry) =>
            Array.from({ length: samples }, (_, index) => ({ model, entry, index })),
          ),
        ),
        ({ model, entry, index }) =>
          Effect.acquireUseRelease(
            Effect.promise(() => openSession(mount)),
            (session) => runSample(session, entry, model),
            (session) => Effect.promise(() => session.close()),
          ).pipe(
            Effect.map(({ seeded, attempts, tokens }): Row => {
              const graded = grade(entry, attempts, seeded);
              NodeFS.writeFileSync(
                NodePath.join(outDirectory, `${entry.id}.${model}.${index}.json`),
                JSON.stringify({ seed: seeded ?? null, attempts }, null, 2),
              );
              return { model, case: entry.id, sample: index, ...graded, tokens };
            }),
            Effect.catchCause((cause) =>
              Effect.succeed<Row>({
                model,
                case: entry.id,
                sample: index,
                firstApply: null,
                passed: false,
                applies: 0,
                usedEdits: false,
                problems: [`The sample did not run: ${String(cause)}`],
                tokens: 0,
              }),
            ),
          ),
        // One browser mounts for every session, within the server's 4 s mount wait.
        { concurrency: Number(values.concurrency) },
      );
      NodeFS.writeFileSync(
        NodePath.join(outDirectory, "results.ndjson"),
        rows.map((row) => encodeRow(row)).join("\n") + "\n",
      );
      const lines = [`${samples} samples per case`, ""];
      for (const model of models) {
        const own = rows.filter((row) => row.model === model);
        lines.push(
          `- ${model}: first apply worked ${rate(own, (row) => row.firstApply)}; repaired within ${REPAIR_APPLIES} applies ${rate(own, (row) => (row.firstApply === null ? row.passed : null))}; repairs used edits ${rate(own, (row) => (row.firstApply === null && row.passed ? row.usedEdits : null))}`,
        );
      }
      lines.push(
        "",
        "| model | case | samples passed | verdict | baseline |",
        "|---|---|---|---|---|",
      );
      for (const model of models) {
        for (const entry of selected) {
          const own = rows.filter((row) => row.model === model && row.case === entry.id);
          const good = own.filter((row) => row.passed).length;
          const before =
            baseline === undefined ? "" : passes(baseline, model, entry.id) ? "pass" : "fail";
          lines.push(
            `| ${model} | ${entry.id} | ${good}/${own.length} | ${passes(rows, model, entry.id) ? "pass" : "FAIL"} | ${before} |`,
          );
        }
      }
      const tokens = rows.reduce((sum, row) => sum + row.tokens, 0);
      lines.push("", `${tokens} tokens`, "", "## Problems", "");
      for (const row of rows) {
        for (const problem of row.problems) {
          lines.push(`- ${row.model} ${row.case} #${row.sample}: ${problem}`);
        }
      }
      const report = lines.join("\n") + "\n";
      NodeFS.writeFileSync(NodePath.join(outDirectory, "summary.md"), report);
      return report;
    }).pipe(Effect.provide(FetchHttpClient.layer)),
  );
  process.stdout.write(summary);
} finally {
  await browser.close();
}
