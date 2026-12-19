import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { projectId as toProjectId, providerInstanceId } from "../../src/index.ts";
import { hasLiveServer } from "./liveClient.ts";
import { startScratchServer, withScopes } from "./peerServer.ts";

describe.skipIf(!hasLiveServer)("stock project MCP settings and gateway", () => {
  it("switches a single agent MCP server, lists a project's servers and removes one under both scopes", async () => {
    const server = await startScratchServer("t3-project-gateway-");
    try {
      const approval = {
        projectId: toProjectId("sample-approval-project"),
        instanceId: providerInstanceId("codex"),
        server: "t3-code" as const,
        tool: "sample",
      };
      const keptApproval = { ...approval, tool: "keep-sample" };
      await server.restart((home) =>
        NodeFSP.writeFile(
          NodePath.join(home, "userdata", "settings.json"),
          JSON.stringify({ codexMcpToolApprovals: [approval, keptApproval] }),
        ),
      );
      const { client } = server;
      expect((await client.server.getConfig()).settings?.codexMcpToolApprovals).toEqual([
        approval,
        keptApproval,
      ]);
      const { cwd } = await client.server.getConfig();
      const workspaceRoot = await NodeFSP.mkdtemp(`${cwd}/sample-project-gateway-`);
      const { id: projectId } = await client.projects.create({ title: "Sample", workspaceRoot });
      const transport = { type: "stdio" as const, command: "sample-command" };
      await client.rpc.call("server.updateSettings", {
        patch: {
          mcpServers: { "sample-global": { transport } },
          projectSettingsOverrides: {
            [projectId]: { mcpServers: { "sample-local": { transport } }, defaultAutoPull: false },
          },
        },
      });

      await withScopes(server, ["orchestration:read"], async (reader) => {
        await expect(reader.rpc.call("mcpGateway.servers", {})).resolves.toMatchObject({
          servers: [{ name: "sample-global" }],
        });
        await expect(reader.rpc.call("mcpGateway.servers", { projectId })).resolves.toMatchObject({
          projectId,
          servers: [{ name: "sample-local" }],
        });
      });
      const removeProjectMcpServer = { projectId, name: "sample-local" };
      for (const scope of ["settings:write", "providers:manage"] as const) {
        await withScopes(server, [scope], async (limited) => {
          await expect(
            limited.rpc.callRaw("server.updateSettings", {
              patch: { removeProjectMcpServer },
            }),
          ).rejects.toMatchObject({ tag: "EnvironmentAuthorizationError" });
        });
      }
      await withScopes(server, ["providers:manage"], async (manager) => {
        await expect(
          manager.rpc.call("server.updateSettings", {
            patch: { autoUpdateProviders: false },
          }),
        ).resolves.toMatchObject({ autoUpdateProviders: false });
      });
      await withScopes(server, ["settings:write"], async (writer) => {
        await expect(
          writer.rpc.callRaw("server.updateSettings", {
            patch: { autoUpdateProviders: false },
          }),
        ).rejects.toMatchObject({ tag: "EnvironmentAuthorizationError" });
        const switchServer = (off: boolean) =>
          writer.rpc.call("server.updateSettings", {
            patch: {
              setAgentMcpServerOff: { name: "sample-native", off },
              revokeCodexMcpToolApprovals: [approval],
            },
          });
        await expect(switchServer(true)).resolves.toMatchObject({
          disabledAgentMcpServers: ["sample-native"],
          codexMcpToolApprovals: [keptApproval],
        });
        await expect(switchServer(false)).resolves.toMatchObject({ disabledAgentMcpServers: [] });
      });

      const result = await client.rpc.call("server.updateSettings", {
        patch: { removeProjectMcpServer },
      });
      expect(result.projectSettingsOverrides?.[projectId]).toMatchObject({
        defaultAutoPull: false,
      });
      expect(
        result.projectSettingsOverrides?.[projectId]?.mcpServers?.["sample-local"],
      ).toBeUndefined();
      await expect(client.rpc.call("mcpGateway.servers", { projectId })).resolves.toMatchObject({
        projectId,
        servers: [],
      });
    } finally {
      await server.stop();
    }
  });
});
