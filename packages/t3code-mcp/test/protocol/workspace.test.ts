// ---
// relationships:
//   verifies: mcp
// ---
import { T3RpcError } from "@wyrd-company/t3code-lib";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { closeProtocolFixtures, protocolFixture } from "../support/protocolFixture.ts";

afterEach(closeProtocolFixtures);

it.each([
  { type: "project", projectId: "sample-project" },
  { type: "directory", path: "/sample" },
  { type: "project-directory", path: "~/sample" },
  { type: "scratch" },
])("forwards target %j and returns the selected workspace", async (target) => {
  const { client, upstream } = await protocolFixture();
  const moved = { projectId: "sample-project", cwd: "/sample" };
  const move = vi.spyOn(upstream.rpc, "call").mockResolvedValue(moved);
  const input = { threadId: "sample-thread", target };
  const result = await client.callTool({ name: "thread_move_workspace", arguments: input });
  expect(move).toHaveBeenCalledExactlyOnceWith(
    "threads.moveWorkspace",
    input,
    expect.any(AbortSignal),
  );
  const data = { threadId: input.threadId, ...moved };
  expect(result.structuredContent).toEqual(data);
  expect(result.content).toEqual([{ type: "text", text: JSON.stringify(data) }]);
  expect(result.isError).toBeUndefined();
});

it("returns a safe refusal on a rejected move", async () => {
  const { client, upstream } = await protocolFixture();
  vi.spyOn(upstream.rpc, "call").mockRejectedValue(
    new T3RpcError("threads.moveWorkspace", {
      _tag: "OrchestrationDispatchCommandError",
      message: "sample-private",
    }),
  );
  const result = await client.callTool({
    name: "thread_move_workspace",
    arguments: { threadId: "sample-thread", target: { type: "scratch" } },
  });
  expect(result).toMatchObject({
    isError: true,
    structuredContent: {
      error: { code: "rpc_failed", message: expect.stringContaining("server refused") },
    },
  });
  expect(JSON.stringify(result)).not.toContain("sample-private");
});

it("returns only MCP switches and provider-attributed skill switches", async () => {
  const { client, upstream } = await protocolFixture();
  const input = { threadId: "sample-thread" };
  const read = vi.spyOn(upstream.rpc, "call").mockResolvedValue({
    mcpServers: [{ name: "sample", enabled: true, settingsEnabled: false, summary: "private" }],
    skills: [{ name: "example", enabled: false, providers: ["codex"], description: "private" }],
  });
  const result = await client.callTool({ name: "agent_tools", arguments: input });
  expect(read).toHaveBeenCalledExactlyOnceWith("tools.list", input, expect.any(AbortSignal));
  const data = {
    mcpServers: [{ name: "sample", enabled: true }],
    skills: [{ name: "example", enabled: false, providers: ["codex"] }],
  };
  expect(result.structuredContent).toEqual(data);
  expect(result.content).toEqual([{ type: "text", text: JSON.stringify(data) }]);
});

it.each([
  ["agent_tools", {}],
  ["agent_tools", { projectId: "sample", threadId: "sample-thread" }],
  ["agent_tools", { projectId: " " }],
  ["thread_move_workspace", { threadId: "sample-thread", target: { type: "directory" } }],
])("rejects invalid %s arguments %j before issuing an RPC", async (name, args) => {
  const { client, upstream } = await protocolFixture();
  const call = vi.spyOn(upstream.rpc, "call");
  const result = await client.callTool({ name, arguments: args });
  expect(result.isError).toBe(true);
  expect(call).not.toHaveBeenCalled();
});
