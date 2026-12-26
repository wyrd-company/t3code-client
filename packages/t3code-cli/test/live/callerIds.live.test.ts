// ---
// relationships:
//   verifies: command-line
// ---
import * as NodeChildProcess from "node:child_process";
import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { ProfileManager, schemas, threadId, type ProjectId } from "@wyrd-company/t3code-lib";
import { afterAll, beforeAll, expect, it } from "vite-plus/test";
import { waitFor } from "../../../t3code-lib/test/live/liveClient.ts";
import { startScratchServer, type PeerServer } from "../../../t3code-lib/test/live/peerServer.ts";

const execFile = promisify(NodeChildProcess.execFile);
const agent = "sample-agent";
const model = "sample-model";
const stub = fileURLToPath(
  new URL("../../../t3code-lib/test/live/stubAcpAgent.mjs", import.meta.url),
);
const prompt = "Reply READY.";
let peer: PeerServer;
let projectId: ProjectId;
let profileHome: string;
let databasePath: string;

beforeAll(async () => {
  let scratch = "";
  peer = await startScratchServer("t3c-caller-ids-", (directory) => {
    scratch = directory;
    return {};
  });
  const { client } = peer;
  const log = NodePath.join(scratch, "agent.log");
  await NodeFSP.writeFile(log, "");
  profileHome = NodePath.join(scratch, "profiles");
  const profiles = new ProfileManager({ configDir: profileHome });
  const { credential } = await client.auth.createPairingCredential({
    label: "caller IDs",
    scopes: ["orchestration:read", "orchestration:operate"],
  });
  await profiles.pair({ name: "sample", url: peer.baseUrl }, credential);
  await client.rpc.call("server.updateSettings", {
    patch: {
      providerInstances: {
        [agent]: {
          driver: schemas.common.ProviderDriverKind.parse("acpRegistry"),
          displayName: "Sample agent",
          config: {
            source: "local",
            commandPath: process.execPath,
            commandArgs: [stub, log, "watch-example"],
            // Keep the model selectable while the ACP session replaces the
            // server's provisional catalog with its advertised models.
            customModels: [model],
          },
        },
      },
    },
  });
  const config = await waitFor(
    async () => {
      const config = await client.server.getConfig();
      return config.providers.some(
        (provider) =>
          provider.instanceId === agent &&
          provider.status === "ready" &&
          provider.models.some((candidate) => candidate.slug === model),
      )
        ? config
        : undefined;
    },
    "the sample agent",
    { timeoutMs: 60_000 },
  );
  databasePath = NodePath.join(NodePath.dirname(config.keybindingsConfigPath), "statev2.sqlite");
  const workspaceRoot = NodePath.join(scratch, "project");
  await NodeFSP.mkdir(workspaceRoot);
  projectId = (await client.projects.create({ title: "Sample", workspaceRoot })).id;
}, 90_000);

afterAll(() => peer?.stop());

interface Started {
  exitCode: number;
  data: { threadId: string; runId: string; runtimeMode: string | null };
}

interface Completed {
  exitCode: number;
  threadId: string;
  runId: string;
  state: string;
  assistantMessage: string;
  durationMs?: number;
}

async function cli<T>(args: string[]): Promise<T> {
  const { stdout } = await execFile(process.execPath, ["dist/cli.js", ...args, "--json"], {
    env: { PATH: process.env["PATH"], T3C_CONFIG_HOME: profileHome },
    timeout: 30_000,
  });
  return JSON.parse(stdout) as T;
}

function start(...args: string[]): Promise<Started> {
  return cli([
    "thread",
    "start",
    "--project",
    projectId,
    "--provider",
    agent,
    "--model",
    model,
    ...args,
    prompt,
  ]);
}

function commandEvents(command: string) {
  // The public projection links messages and runs. The committed events store
  // the command ID on those records.
  using database = new DatabaseSync(databasePath, { readOnly: true });
  return database
    .prepare(
      `SELECT event_type, stream_id AS thread_id, json_extract(payload_json, '$.id') AS id
     FROM orchestration_events
     WHERE aggregate_kind = 'thread' AND command_id = ?
       AND event_type IN ('thread.created', 'message.updated', 'run.created')
     ORDER BY sequence`,
    )
    .all(command);
}

it("starts and sends with the named IDs and replays the original results", async () => {
  const id = threadId("sample-thread");
  const startArgs = [
    "--thread-id",
    id,
    "--command-id",
    "sample-start",
    "--message-id",
    "sample-first",
  ];
  const started = await start(...startArgs);
  expect(started).toMatchObject({ exitCode: 0, data: { threadId: id, runId: expect.any(String) } });
  const { runId: firstRun } = started.data;
  await waitFor(
    async () =>
      (await peer.client.threads.projection(id)).runs.find(
        (run) => run.id === firstRun && run.status === "completed",
      ),
    "the first run to finish",
    { timeoutMs: 30_000 },
  );

  const sendArgs = [
    "thread",
    "send",
    id,
    "Reply READY again.",
    "--command-id",
    "sample-send",
    "--message-id",
    "sample-second",
  ];
  const sent = await cli<Completed>(sendArgs);
  expect(sent).toMatchObject({
    exitCode: 0,
    threadId: id,
    state: "completed",
    assistantMessage: "READY",
  });
  const repeatedSend = await cli<Completed>(sendArgs);
  expect(repeatedSend).toEqual({ ...sent, durationMs: expect.any(Number) });
  // Retry the start after a second turn exists to verify that it still returns the first run.
  expect(await start(...startArgs)).toEqual(started);

  const projection = await peer.client.threads.projection(id);
  expect(projection.thread.id).toBe(id);
  expect(projection.messages.filter((message) => message.role === "user")).toMatchObject([
    { id: "sample-first", runId: firstRun, text: prompt },
    { id: "sample-second", runId: sent.runId, text: "Reply READY again." },
  ]);
  expect(projection.runs).toMatchObject([
    { id: firstRun, userMessageId: "sample-first" },
    { id: sent.runId, userMessageId: "sample-second" },
  ]);
  expect(commandEvents("sample-start")).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ event_type: "thread.created", thread_id: id, id }),
      expect.objectContaining({ event_type: "message.updated", thread_id: id, id: "sample-first" }),
      expect.objectContaining({ event_type: "run.created", thread_id: id, id: firstRun }),
    ]),
  );
  expect(commandEvents("sample-send")).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        event_type: "message.updated",
        thread_id: id,
        id: "sample-second",
      }),
      expect.objectContaining({ event_type: "run.created", thread_id: id, id: sent.runId }),
    ]),
  );
  expect((await peer.client.threads.list({ projectId })).map((thread) => thread.id)).toEqual([id]);
});

it("reuses the command ID for omitted IDs and supports concurrent start retries", async () => {
  const key = "sample-retry";
  const [first, second] = await Promise.all([
    start("--command-id", key),
    start("--command-id", key),
  ]);
  expect(first).toMatchObject({ exitCode: 0, data: { threadId: key, runId: expect.any(String) } });
  expect(second).toEqual(first);
  const id = threadId(key);
  const projection = await peer.client.threads.projection(id);
  expect(projection.messages.filter((message) => message.role === "user")).toMatchObject([
    { id: key, runId: first.data.runId },
  ]);
  expect(projection.runs).toHaveLength(1);

  expect(await cli<Completed>(["thread", "wait", id])).toMatchObject({
    exitCode: 0,
    runId: first.data.runId,
  });
  const sendKey = "sample-retry-send";
  const sendArgs = ["thread", "send", id, prompt, "--command-id", sendKey];
  const sent = await cli<Completed>(sendArgs);
  expect(await cli<Completed>(sendArgs)).toEqual({ ...sent, durationMs: expect.any(Number) });
  const afterSend = await peer.client.threads.projection(id);
  expect(afterSend.messages.filter((message) => message.role === "user")).toMatchObject([
    { id: key, runId: first.data.runId },
    { id: sendKey, runId: sent.runId },
  ]);
  expect(afterSend.runs).toHaveLength(2);
});

it("generates fresh IDs for starts and sends without options", async () => {
  const first = await start();
  expect(first.exitCode).toBe(0);
  const id = threadId(first.data.threadId);
  const result = await cli<Completed>(["thread", "wait", id]);
  expect(result).toMatchObject({ exitCode: 0, runId: first.data.runId, state: "completed" });
  const args = ["thread", "send", id, prompt];
  const firstSend = await cli<Completed>(args);
  const secondSend = await cli<Completed>(args);
  expect(firstSend).toMatchObject({ exitCode: 0, threadId: id, state: "completed" });
  expect(secondSend).toMatchObject({ exitCode: 0, threadId: id, state: "completed" });
  const projection = await peer.client.threads.projection(id);
  const users = projection.messages.filter((message) => message.role === "user");
  expect(projection.runs.map((run) => run.id)).toEqual([
    first.data.runId,
    firstSend.runId,
    secondSend.runId,
  ]);
  expect(users).toHaveLength(3);
  expect(users.map((message) => message.text)).toEqual([prompt, prompt, prompt]);
  expect(new Set(users.map((message) => message.id)).size).toBe(3);
  const second = await start();
  expect(second.exitCode).toBe(0);
  expect(second.data.threadId).not.toBe(first.data.threadId);
});
