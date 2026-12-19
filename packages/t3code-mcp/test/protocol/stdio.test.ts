// ---
// relationships:
//   verifies: mcp
// ---
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { TARGET_T3_CODE_VERSION } from "@wyrd-company/t3code-lib";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { expect, it } from "vite-plus/test";
import { toolNames } from "../../src/tools/index.ts";
import stock from "../fixtures/stockTools.json" with { type: "json" };

it("has no tool-name collisions with the complete pinned stock MCP inventory", () => {
  expect(stock.reference).toMatch(`t3code v${TARGET_T3_CODE_VERSION},`);
  expect(stock.tools).toHaveLength(104);
  const stockNames = [...stock.tools, ...stock.deferredProxy];
  expect(new Set(stockNames).size).toBe(stockNames.length);
  expect(toolNames.filter((name) => stockNames.includes(name))).toEqual([]);
  expect(new Set(toolNames).size).toBe(toolNames.length);
  expect([...toolNames].sort()).toEqual(
    [
      "scheduled_task_endpoint",
      "scheduled_task_deliveries",
      "scheduled_task_delivery",
      "rotate_scheduled_task_webhook",
      "scheduled_task_configuration",
      "configure_scheduled_task",
      "thread_status",
      "thread_move_workspace",
      "agent_tools",
      "thread_force_stop",
      "thread_queue_resume",
      "thread_queue_start",
      "thread_approvals",
      "thread_usage",
      "thread_diff",
      "thread_search_content",
      "thread_family",
      "worktree_threads",
      "thread_tag",
      "tagged_threads",
      "thread_terminals",
      "terminal_output",
      "server_traces",
      "server_processes",
      "server_host_resources",
      "server_resource_history",
      "server_storage_cleanup_report",
      "local_servers",
      "stop_local_server",
      "provider_status",
      "usage_summary",
    ].sort(),
  );
});

it("initializes and lists tools through the built executable, then exits on pipe closure", async () => {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["dist/cli.js", "serve"],
    stderr: "pipe",
  });
  let diagnostics = "";
  transport.stderr?.on("data", (chunk: Buffer) => {
    diagnostics += chunk.toString();
  });
  const client = new Client({ name: "sample-stdio-client", version: "1.0.0" });
  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name)).toEqual(toolNames);
    const configure = tools.find((tool) => tool.name === "configure_scheduled_task");
    const configuration = configure?.inputSchema.properties?.["configuration"];
    expect(configuration).toMatchObject({ additionalProperties: false });
    expect(Object.keys((configuration as { properties: object }).properties).sort()).toEqual([
      "interactionMode",
      "modelSelection",
      "projectId",
      "runtimeMode",
      "threadId",
      "workspaceStrategy",
    ]);
    const { properties } = configuration as {
      properties: { workspaceStrategy: { oneOf: { properties: { type: { const: string } } }[] } };
    };
    const worktree = properties.workspaceStrategy.oneOf.find(
      (variant) => variant.properties.type.const === "worktree",
    );
    expect(worktree).toMatchObject({ required: ["type", "baseRef"] });
    expect(worktree).not.toHaveProperty("properties.discoveredOptional");
    expect(worktree).not.toHaveProperty("properties.plainProjectBaseRef");
  } finally {
    await client.close();
  }
  expect(diagnostics).toBe("");
});

it("lists tools without opening a server and withholds bad command argument text", async () => {
  const exec = promisify(execFile);
  expect(JSON.parse((await exec(process.execPath, ["dist/cli.js", "tools"])).stdout)).toEqual({
    tools: toolNames,
  });
  try {
    await exec(process.execPath, ["dist/cli.js", "--sample-private=value"]);
    throw new Error("Expected argument rejection");
  } catch (error) {
    expect(error).toMatchObject({ code: 2, stdout: "" });
    expect((error as { stderr: string }).stderr).not.toContain("sample-private");
  }
});
