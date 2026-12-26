import { expect, it } from "vite-plus/test";
import { FakeT3Server } from "../../test/support/fakeServer.ts";
import { projectId } from "../schemas/common.ts";
import { RpcConnection } from "../transport/rpcConnection.ts";
import { SocketTransport } from "../transport/socket.ts";
import { RpcClient } from "./client.ts";
import { rpcMethods } from "./registry.ts";

it("sends stock tool retention and MCP startup settings to the server with their required scopes", async () => {
  const server = await FakeT3Server.start();
  const connection = new RpcConnection(new SocketTransport({ url: async () => server.wsUrl }));
  let scopes: readonly string[] = ["settings:write"];
  const rpc = new RpcClient(connection, rpcMethods, { getScopes: () => scopes });
  const name = "sample-server";
  const retention = { deleteOldToolCalls: true, eagerMcpServers: [name] };
  const single = { setMcpServerEager: { name, eager: false } };
  const id = projectId("sample-project");
  const entry = {
    enabled: false,
    eager: true,
    transport: { type: "stdio", command: "sample" },
  } as const;
  const project = { setProjectMcpServer: { projectId: id, name, server: entry } };
  try {
    server.respond("server.updateSettings", retention);
    await expect(rpc.call("server.updateSettings", { patch: retention })).resolves.toEqual(
      retention,
    );
    server.respond("server.updateSettings", { eagerMcpServers: [] });
    await expect(rpc.call("server.updateSettings", { patch: single })).resolves.toEqual({
      eagerMcpServers: [],
    });
    await expect(rpc.call("server.updateSettings", { patch: project })).rejects.toMatchObject({
      requiredScope: "providers:manage",
    });
    scopes = ["providers:manage"];
    await expect(rpc.call("server.updateSettings", { patch: retention })).rejects.toMatchObject({
      requiredScope: "settings:write",
    });
    await expect(rpc.call("server.updateSettings", { patch: project })).rejects.toMatchObject({
      requiredScope: "settings:write",
    });
    scopes = ["settings:write", "providers:manage"];
    const response = { projectSettingsOverrides: { [id]: { mcpServers: { [name]: entry } } } };
    server.respond("server.updateSettings", response);
    await expect(rpc.call("server.updateSettings", { patch: project })).resolves.toEqual(response);
    expect(
      server.lastConnection.received.filter(
        (envelope) => envelope["tag"] === "server.updateSettings",
      ),
    ).toMatchObject([
      { payload: { patch: retention } },
      { payload: { patch: single } },
      { payload: { patch: project } },
    ]);
  } finally {
    await connection.close();
    await server.close();
  }
});
