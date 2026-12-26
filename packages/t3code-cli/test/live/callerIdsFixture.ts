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
import { ProfileManager, schemas, type ProjectId } from "@wyrd-company/t3code-lib";
import { afterAll, beforeAll, expect } from "vite-plus/test";
import { waitFor } from "../../../t3code-lib/test/live/liveClient.ts";
import { startScratchServer, type PeerServer } from "../../../t3code-lib/test/live/peerServer.ts";

const execFile = promisify(NodeChildProcess.execFile);
const agent = "sample-agent";
const model = "sample-model";
const stub = fileURLToPath(
  new URL("../../../t3code-lib/test/live/stubAcpAgent.mjs", import.meta.url),
);
export const prompt = "Reply READY.";
export let peer: PeerServer;
export let projectId: ProjectId;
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

export interface Started {
  exitCode: number;
  data: { threadId: string; runId: string; runtimeMode: string | null };
}

export interface Completed {
  exitCode: number;
  threadId: string;
  runId: string;
  state: string;
  assistantMessage: string;
  durationMs?: number;
}

export async function cliResult(args: string[]) {
  try {
    const { stdout, stderr } = await execFile(
      process.execPath,
      ["dist/cli.js", ...args, "--json"],
      {
        env: { PATH: process.env["PATH"], T3C_CONFIG_HOME: profileHome },
        timeout: 30_000,
      },
    );
    return { exit: 0, stdout, stderr };
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      typeof error.code === "number" &&
      "stdout" in error &&
      typeof error.stdout === "string" &&
      "stderr" in error &&
      typeof error.stderr === "string"
    ) {
      return { exit: error.code, stdout: error.stdout, stderr: error.stderr };
    }
    throw error;
  }
}

export async function cli<T>(args: string[]): Promise<T> {
  const { exit, stdout, stderr } = await cliResult(args);
  expect(exit, stderr).toBe(0);
  return JSON.parse(stdout) as T;
}

export function startArgs(...args: string[]): string[] {
  return [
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
  ];
}

export function start(...args: string[]): Promise<Started> {
  return cli(startArgs(...args));
}

export function commandEvents(command: string) {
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
