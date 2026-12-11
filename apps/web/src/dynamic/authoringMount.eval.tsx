// The Dynamic window for evals/dynamic-ui-authoring: it mounts each mod the eval's server publishes
// with the app's real runtime and stylesheet, and sends back the reports a real window would.
// No default test glob matches it; the eval starts it as the `dynamic-authoring-mount` project.
import "../index.css";

import type { DynamicUiReport } from "@t3tools/contracts";
import { it } from "vite-plus/test";

import { mountModForTest, type TestMod } from "./runtime/mountModForTest";

declare const __DYNAMIC_AUTHORING_MOUNT_URL__: string;

/** Under the server's 4 s mount wait, so a slow mount still reports before the agent's result. */
const MOUNT_WAIT_MS = 2_500;
/** Errors that follow the first render, such as an effect's, arrive in this window. */
const ERROR_SETTLE_MS = 300;

type Job =
  | { readonly done: true }
  | { readonly done?: undefined; readonly jobId: number; readonly mod: TestMod };

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function mountOnce(mod: TestMod): Promise<ReadonlyArray<DynamicUiReport>> {
  await using harness = await mountModForTest(mod);
  await Promise.race([harness.mounted(mod.id, mod.revision), sleep(MOUNT_WAIT_MS)]);
  await sleep(ERROR_SETTLE_MS);
  return harness.reports.filter(
    (report) => (report._tag === "Mounted" || report._tag === "Errors") && report.modId === mod.id,
  );
}

it("mounts every mod the authoring eval publishes", async () => {
  const url = __DYNAMIC_AUTHORING_MOUNT_URL__;
  for (;;) {
    const response = await fetch(`${url}/next`);
    if (response.status === 204) continue;
    const job = (await response.json()) as Job;
    if (job.done) return;
    // A mod that throws while loading reports through the runtime; anything else is the harness's.
    const reports = await mountOnce(job.mod).catch((error: unknown) => {
      console.error(`dynamic-authoring-mount: ${job.mod.id} r${job.mod.revision}`, error);
      return [];
    });
    await fetch(`${url}/report/${job.jobId}`, { method: "POST", body: JSON.stringify(reports) });
  }
});
