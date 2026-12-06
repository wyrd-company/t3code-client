// ---
// relationships:
//   verifies: command-line
// ---
import * as NodeFSP from "node:fs/promises";
import { schemas, T3Client, T3RpcError } from "@wyrd-company/t3code-lib";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { runWith } from "../../../test/support/automationHarness.ts";
import { inspectionHandlers } from "./index.ts";

const client = T3Client.create({ baseUrl: "http://127.0.0.1:1" });
const run = (args: string[], json = true) => runWith(client, inspectionHandlers, args, json);
const pressureCommand = ["server", "pressure"];
const descriptor = schemas.environment.ExecutionEnvironmentDescriptor.parse(
  JSON.parse(
    await NodeFSP.readFile(
      new URL("../../../../t3code-lib/test/fixtures/environment.json", import.meta.url),
      "utf8",
    ),
  ),
);
const calm = { memory: "none", cpu: "none", io: "none", disk: "none" } as const;
const pressureEvent = {
  version: 1 as const,
  type: "hostPressureUpdated" as const,
  payload: { ...calm, diskFreeBytes: null, heaviestAgents: [] },
};
afterEach(() => vi.restoreAllMocks());

it.each([
  [["--project", "target"], { type: "project", projectId: "target" }],
  [["--directory", "/server/target"], { type: "directory", path: "/server/target" }],
  [["--project-directory", "~/target"], { type: "project-directory", path: "~/target" }],
  [["--scratch"], { type: "scratch" }],
])("forwards exactly the requested workspace move %j", async (flags, target) => {
  const move = vi
    .spyOn(client.rpc, "call")
    .mockResolvedValue({ projectId: "project", cwd: "/dest" });
  expect((await run(["thread", "move", "sample-thread", ...flags])).result).toEqual({
    data: { threadId: "sample-thread", projectId: "project", cwd: "/dest" },
    exitCode: 0,
  });
  expect(move).toHaveBeenCalledExactlyOnceWith("threads.moveWorkspace", {
    threadId: "sample-thread",
    target,
  });
});

it.each([
  ["thread", "move", "sample-thread"],
  ["thread", "move", "sample-thread", "--scratch", "--project", "sample"],
  ["thread", "move", "sample-thread", "--directory", " "],
  ["tools", "list"],
  ["tools", "list", "--project", "sample", "--thread", "sample-thread"],
  ["tools", "list", "--thread", " "],
])("rejects invalid target selection before connecting (%j)", async (...args) => {
  expect(await run(args)).toMatchObject({ code: 2, connected: false });
});

it("reports a workspace move refusal through the normal error output", async () => {
  const move = vi.spyOn(client.rpc, "call").mockRejectedValue(
    new T3RpcError("threads.moveWorkspace", {
      _tag: "OrchestrationDispatchCommandError",
      message: "sample-private",
    }),
  );
  const result = await run(["thread", "move", "sample-thread", "--scratch"]);
  expect(move).toHaveBeenCalledTimes(1);
  expect(result.result).toMatchObject({
    data: null,
    exitCode: 1,
    error: { code: "rpc_failed", message: expect.stringContaining("server refused") },
  });
  expect(result.stdout + result.stderr).not.toContain("sample-private");
});

it("reports effective states and provider ids without transport or description fields", async () => {
  const inventory = vi.spyOn(client.rpc, "call").mockResolvedValue({
    mcpServers: [{ name: "sample", enabled: false, settingsEnabled: true, summary: "private" }],
    skills: [{ name: "example", enabled: true, providers: ["codex"], description: "private" }],
  });
  expect((await run(["tools", "list", "--project", "sample-project"])).result).toEqual({
    data: {
      mcpServers: [{ name: "sample", enabled: false }],
      skills: [{ name: "example", enabled: true, providers: ["codex"] }],
    },
    exitCode: 0,
  });
  expect(inventory).toHaveBeenCalledWith("tools.list", { projectId: "sample-project" });
  expect((await run(["tools", "list", "--thread", "sample-thread"], false)).stdout).toBe(
    "mcp\tsample\tdisabled\nskill\texample\tenabled\tcodex\n",
  );
  expect(inventory).toHaveBeenLastCalledWith("tools.list", { threadId: "sample-thread" });
});

it("distinguishes unavailable pressure from a calm sample and returns the iterator", async () => {
  const environment = vi.spyOn(client.server, "environment").mockResolvedValue({
    ...descriptor,
    capabilities: { repositoryIdentity: false },
  });
  const close = vi.fn();
  const watch = vi.spyOn(client.server, "watchConfig").mockImplementation(async function* () {
    try {
      yield pressureEvent;
    } finally {
      close();
    }
  });
  expect((await run(pressureCommand)).result).toEqual({ data: null, exitCode: 0 });
  expect(watch).not.toHaveBeenCalled();
  environment.mockResolvedValue({
    ...descriptor,
    capabilities: { repositoryIdentity: false, hostPressure: true },
  });
  expect((await run(pressureCommand)).result).toEqual({ data: calm, exitCode: 0 });
  expect(watch).toHaveBeenCalledWith({
    hostPressure: true,
    omitKeybindings: true,
    signal: expect.any(AbortSignal),
  });
  expect(close).toHaveBeenCalledOnce();
});

it("cancels and disposes a pending pressure subscription on SIGINT", async () => {
  vi.spyOn(client.server, "environment").mockResolvedValue({
    ...descriptor,
    capabilities: { repositoryIdentity: false, hostPressure: true },
  });
  let started!: () => void;
  const subscribed = new Promise<void>((resolve) => {
    started = resolve;
  });
  const close = vi.fn();
  vi.spyOn(client.server, "watchConfig").mockImplementation(async function* (options) {
    try {
      const signal = options!.signal!;
      const abort = new Promise<void>((resolve) =>
        signal.addEventListener("abort", () => resolve(), { once: true }),
      );
      started();
      await abort;
      yield pressureEvent;
    } finally {
      close();
    }
  });
  const listeners = process.listenerCount("SIGINT");
  const result = run(pressureCommand);
  await subscribed;
  process.emit("SIGINT", "SIGINT");
  expect(await result).toMatchObject({ code: 4, result: { error: { code: "interrupted" } } });
  expect(close).toHaveBeenCalledOnce();
  expect(process.listenerCount("SIGINT")).toBe(listeners);
});
