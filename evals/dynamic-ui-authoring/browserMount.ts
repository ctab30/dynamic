// An eval harness, not server code: it serves mount jobs over local HTTP and runs a test browser.
// oxlint-disable effecttsgo/node-builtin-import, effecttsgo/global-timers -- a plain Node HTTP bridge to the test browser, with deadlines and no Effect runtime.
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodeHttp from "node:http";
import * as NodePath from "node:path";

import type { DynamicUiReport } from "@t3tools/contracts";

import type { MountMod, Mounter } from "./session.ts";

const WEB_DIR = NodePath.resolve(import.meta.dirname, "../../apps/web");
/** Vitest builds the browser project before the page asks for its first job. */
const READY_TIMEOUT_MS = 5 * 60 * 1000;
/** Past the server's own mount wait, an answer no longer reaches the agent. */
const JOB_TIMEOUT_MS = 15_000;
const POLL_HOLD_MS = 20_000;

export interface BrowserMounter {
  readonly mount: Mounter;
  readonly close: () => Promise<void>;
}

/**
 * Starts apps/web's `dynamic-authoring-mount` browser project: a page with the app's runtime and
 * stylesheet that mounts each job with `mountModForTest`. Its output goes to `logFile`.
 */
export const startBrowserMounter = async (logFile: string): Promise<BrowserMounter> => {
  const jobs: Array<{ readonly jobId: number; readonly mod: MountMod }> = [];
  const replies = new Map<number, (reports: ReadonlyArray<DynamicUiReport>) => void>();
  let polling: NodeHttp.ServerResponse | null = null;
  let done = false;
  let nextJob = 1;
  let markReady: () => void = () => undefined;
  const ready = new Promise<void>((resolve) => {
    markReady = resolve;
  });

  const send = (response: NodeHttp.ServerResponse, status: number, body?: unknown) => {
    response.writeHead(status, {
      "access-control-allow-origin": "*",
      "content-type": "application/json",
    });
    response.end(body === undefined ? undefined : JSON.stringify(body));
  };
  const flush = () => {
    if (polling === null) return;
    const job = done ? { done: true } : jobs.shift();
    if (job === undefined) return;
    const response = polling;
    polling = null;
    send(response, 200, job);
  };

  const server = NodeHttp.createServer((request, response) => {
    if (request.method === "GET" && request.url === "/next") {
      markReady();
      if (polling !== null) send(polling, 204);
      polling = response;
      const held = response;
      setTimeout(() => {
        if (polling !== held) return;
        polling = null;
        send(held, 204);
      }, POLL_HOLD_MS);
      flush();
      return;
    }
    const reported = /^\/report\/(\d+)$/.exec(request.url ?? "");
    if (request.method === "POST" && reported !== null) {
      const chunks: Array<Buffer> = [];
      request.on("data", (chunk: Buffer) => chunks.push(chunk));
      request.on("end", () => {
        const jobId = Number(reported[1]);
        replies.get(jobId)?.(JSON.parse(Buffer.concat(chunks).toString("utf8")));
        replies.delete(jobId);
        send(response, 204);
      });
      return;
    }
    send(response, 404);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("No mount server port.");

  const log = NodeFS.openSync(logFile, "w");
  const child = NodeChildProcess.spawn(
    "vp",
    ["test", "run", "--project", "dynamic-authoring-mount"],
    {
      cwd: WEB_DIR,
      env: { ...process.env, DYNAMIC_AUTHORING_MOUNT_URL: `http://127.0.0.1:${address.port}` },
      stdio: ["ignore", log, log],
    },
  );
  const exited = new Promise<number | null>((resolve) => child.once("exit", resolve));
  const started = await Promise.race([
    ready.then(() => true),
    exited.then(() => false),
    new Promise<false>((resolve) => setTimeout(() => resolve(false), READY_TIMEOUT_MS)),
  ]);
  if (!started) {
    child.kill();
    server.close();
    throw new Error(`The mount browser did not start. See ${logFile}.`);
  }

  return {
    mount: (mod) =>
      new Promise((resolve) => {
        const jobId = nextJob++;
        const timer = setTimeout(() => {
          replies.delete(jobId);
          resolve([]);
        }, JOB_TIMEOUT_MS);
        replies.set(jobId, (reports) => {
          clearTimeout(timer);
          resolve(reports);
        });
        jobs.push({ jobId, mod });
        flush();
      }),
    close: async () => {
      done = true;
      flush();
      const code = await Promise.race([
        exited,
        new Promise<"timeout">((resolve) => setTimeout(() => resolve("timeout"), 60_000)),
      ]);
      // Only the process this function started.
      if (code === "timeout") child.kill();
      server.close();
      NodeFS.closeSync(log);
    },
  };
};
