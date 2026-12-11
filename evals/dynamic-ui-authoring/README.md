# Dynamic UI authoring

Checks that a model can change Dynamic's own interface with `ui_mod_apply` when all it has is `ui_guide` and `ui_mod_status`. It covers two things:

- **First apply.** The first `ui_mod_apply` compiles and mounts cleanly on screen.
- **Self-repair.** After a broken apply, the model fixes the mod within 2 more applies, under the same id. Each broken apply is a seed: a compile error, a render error, or classes with no CSS.

Run it when any of these change: the `ui_*` tool descriptions or schemas, `ui_guide` (`packages/shared/src/dynamic/guide.ts`), the host API, the compiler's diagnostics, or what an apply result says.

Nothing is judged by reading code. Each sample gets a fresh copy of the server's real `DynamicUi` service and the real `ui_*` tool handlers, with a temporary state directory. A real browser page is connected as the Dynamic window. That page is `apps/web/src/dynamic/authoringMount.eval.tsx`, which has the app's runtime and stylesheet. It mounts every published revision with `mountModForTest` and reports back the way a real window does. Compile diagnostics, runtime errors mapped to source lines, and unstyled classes all reach the model exactly as they would in the product.

## Run

```sh
cd evals
pnpm dynamic-ui-authoring --reference --out runs/reference   # no model: checks cases, compiler and mount
pnpm dynamic-ui-authoring --out runs/baseline
pnpm dynamic-ui-authoring --out runs/new --baseline runs/baseline/results.ndjson
```

- **Models:** Anthropic Messages API, using `ANTHROPIC_API_KEY` from the repo root `.env`. The default model is `claude-sonnet-5-5`. Pass `--model` once per model to change it. `T3CODE_EVAL_ANTHROPIC_URL` sets another endpoint.
- **Flags:**
  - `--case <id>` (repeatable)
  - `--samples <n>` (default 3)
  - `--max-steps <n>` (default 12)
  - `--concurrency <n>` (default 2). One browser mounts for every sample, and the server waits only 4 s for a mount.
  - `--baseline <results.ndjson>`
  - `--reference`, which applies each case's reference answer instead of calling a model.
- **Output:**
  - `summary.md` has the first-apply and repair rates, a table per case, and every problem.
  - `results.ndjson` has one row per sample.
  - `<case>.<model>.<sample>.json` holds the seed result and every apply with its result.
  - `mount-client.log` is the browser's output.
- **Startup:** the browser takes about 30 s to start.
- **Cost:** not measured yet; `summary.md` records the tokens each run used.

The models' mods run in a test browser on this machine, as they would in the app.

## Add a case

Add an entry to `cases.ts` with these fields:

- `task`: what the user types.
- `kinds`: the contribution kinds that count as an answer.
- `reference`: a correct agent's applies, which `run.test.ts` and `--reference` require to pass.
- `seed` (repair cases only): the agent's earlier broken apply, the user's message it answered, and what the agent said afterwards.

A seed must fail. Check with `--reference`: a case whose seed works fails with "The seed worked".
