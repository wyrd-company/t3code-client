// ---
// relationships:
//   verifies: mcp
// ---
import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { ProfileManager, schemas } from "@wyrd-company/t3code-lib";
import { expect, it } from "vite-plus/test";
import { workspaceMoveFixture } from "../../../t3code-lib/test/live/workspaceMoveFixture.ts";

it("uses the paired stock server for workspace moves and project and thread tool switches", async () => {
  const { server, source, destination, id, busy } = await workspaceMoveFixture();
  const { client } = server;
  const mcp = new Client({ name: "sample-workspace-client", version: "1.0.0" });
  try {
    const { cwd } = await client.server.getConfig();
    const profileHome = NodePath.join(cwd, "sample-mcp-profiles");
    const manager = new ProfileManager({ configDir: profileHome });
    const pairing = await client.auth.createPairingCredential({
      label: "Sample MCP",
      scopes: ["orchestration:read", "orchestration:operate"],
    });
    await manager.pair({ name: "sample", url: server.baseUrl }, pairing.credential);
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: ["dist/cli.js", "serve"],
      env: {
        ...Object.fromEntries(
          Object.entries(process.env).filter(
            (entry): entry is [string, string] => entry[1] !== undefined,
          ),
        ),
        T3C_CONFIG_HOME: profileHome,
        T3_SERVER_URL: "",
        T3_TOKEN: "",
      },
      stderr: "pipe",
    });
    await mcp.connect(transport);
    const call = (name: string, args: Record<string, unknown>) =>
      mcp.callTool({ name, arguments: args });
    const project = await call("agent_tools", { projectId: source.id });
    expect(project.isError).toBeUndefined();
    expect(project.structuredContent).toMatchObject({
      mcpServers: [{ name: "sample", enabled: false }],
      skills: expect.arrayContaining([
        { name: "sample-skill", enabled: false, providers: ["claudeAgent"] },
      ]),
    });
    const thread = await call("agent_tools", { threadId: id });
    expect(thread.isError).toBeUndefined();
    expect(thread.structuredContent).toMatchObject({
      mcpServers: [{ name: "sample", enabled: true }],
      skills: expect.arrayContaining([
        { name: "sample-skill", enabled: true, providers: ["claudeAgent"] },
      ]),
    });
    expect(JSON.stringify([project, thread])).not.toContain("sample-private-command");

    const move = (threadId: string, target: Record<string, string>) =>
      call("thread_move_workspace", { threadId, target });
    const target = { type: "project", projectId: destination.id };
    const refused = { isError: true, structuredContent: { error: { code: "rpc_failed" } } };
    expect(await move(busy, target)).toMatchObject(refused);
    expect((await client.threads.projection(busy)).thread.projectId).toBe(source.id);
    const history = (await client.threads.transcript(id)).items;
    expect(history).toContainEqual(
      expect.objectContaining({
        item: expect.objectContaining({ text: "Sample archived question" }),
      }),
    );
    const moved = await move(id, target);
    expect(moved.isError).toBeUndefined();
    expect(moved.structuredContent).toEqual({
      threadId: id,
      projectId: destination.id,
      cwd: destination.workspaceRoot,
    });

    const replacement = destination.workspaceRoot + "-moved";
    await NodeFSP.rename(destination.workspaceRoot, replacement);
    const repaired = await move(id, { type: "project-directory", path: replacement });
    expect(repaired.isError).toBeUndefined();
    expect(repaired.structuredContent).toEqual({
      threadId: id,
      projectId: destination.id,
      cwd: replacement,
    });
    expect((await client.projects.get(destination.id))?.workspaceRoot).toBe(replacement);
    expect(await move(id, { type: "directory", path: replacement + "-absent" })).toMatchObject(
      refused,
    );

    const scratch = await move(id, { type: "scratch" });
    expect(scratch.isError).toBeUndefined();
    expect(scratch.structuredContent).toMatchObject({
      threadId: id,
      projectId: expect.any(String),
      cwd: expect.any(String),
    });
    const { projectId, cwd: worktreePath } =
      schemas.orchestrationThreadWorkspace.ThreadWorkspaceMoveResult.parse(
        scratch.structuredContent,
      );
    expect(projectId).not.toBe(destination.id);
    const shell = (await client.threads.projection(id)).thread;
    expect(shell).toMatchObject({
      id,
      projectId,
      worktreePath,
    });
    expect((await client.threads.transcript(id)).items).toEqual(history);
  } finally {
    try {
      await mcp.close();
    } finally {
      await server.stop();
    }
  }
});
