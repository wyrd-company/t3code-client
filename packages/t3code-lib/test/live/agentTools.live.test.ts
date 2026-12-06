// ---
// relationships:
//   verifies: library
// ---
import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { commandId, T3AuthError } from "../../src/index.ts";
import { hasLiveServer, modelSelection, refusal, waitFor } from "./liveClient.ts";
import { startLocalHttp } from "./localHttp.ts";
import { startScratchServer, withScopes } from "./peerServer.ts";

const ownsServer = hasLiveServer && Boolean(process.env["T3_LIVE_HOME"]);

describe.skipIf(!ownsServer)("stock 0.1.14 agent tools and MCP gateway", () => {
  it("applies project and thread overrides, protects transport changes, and reads agent configs", async () => {
    const server = await startScratchServer("t3-tools-", async (home) => {
      const codex = NodePath.join(home, ".codex");
      await NodeFSP.mkdir(codex);
      await NodeFSP.writeFile(
        NodePath.join(codex, "config.toml"),
        [
          "[mcp_servers.sample-native]",
          'command = "sample-native-command"',
          "[mcp_servers.sample-native.env]",
          'SAMPLE_SECRET = "sample-credential"',
          "",
        ].join("\n"),
      );
      return {};
    });
    const { client } = server;
    try {
      const { cwd } = await client.server.getConfig();
      const workspaceRoot = await NodeFSP.mkdtemp(`${cwd}/sample-tools-`);
      const project = await client.projects.create({ title: "Sample tools", workspaceRoot });
      const transport = { type: "stdio" as const, command: "sample-command", args: ["--sample"] };
      const variable = { name: "SAMPLE_SECRET", value: "sample-credential", sensitive: true };
      await withScopes(server, ["providers:manage"], async (providerManager) => {
        const settings = await providerManager.rpc.call("server.updateSettings", {
          patch: { mcpServers: { sample: { transport: { ...transport, env: [variable] } } } },
        });
        expect(settings.mcpServers?.["sample"]).toMatchObject({
          transport: {
            env: [{ name: "SAMPLE_SECRET", value: "", sensitive: true, valueRedacted: true }],
          },
        });
      });
      await withScopes(server, ["settings:write"], async (settingsWriter) => {
        const editProject = (fields: { enabled: boolean; transport?: typeof transport }) =>
          settingsWriter.rpc.call("server.updateSettings", {
            patch: {
              projectSettingsOverrides: {
                [project.id]: { mcpServers: { sample: fields }, disabledSkills: { example: true } },
              },
            },
          });
        await expect(editProject({ enabled: false, transport })).rejects.toBeInstanceOf(
          T3AuthError,
        );
        await expect(editProject({ enabled: false })).resolves.toMatchObject({
          projectSettingsOverrides: {
            [project.id]: { mcpServers: { sample: { enabled: false } } },
          },
        });
      });

      const environment = await client.rpc.call("tools.list", {});
      expect(environment.mcpServers).toContainEqual(
        expect.objectContaining({
          name: "sample",
          definedBy: "settings",
          settingsEnabled: true,
          enabled: true,
        }),
      );
      const projectTools = await client.rpc.call("tools.list", { projectId: project.id });
      expect(projectTools.mcpServers).toContainEqual(
        expect.objectContaining({
          name: "sample",
          settingsEnabled: false,
          enabled: false,
        }),
      );
      const thread = await client.threads.create({
        projectId: project.id,
        title: "Sample tool switches",
        modelSelection,
        toolOverrides: { mcpServers: { sample: true } },
      });
      expect(thread.toolOverrides).toEqual({ mcpServers: { sample: true } });
      await expect(client.rpc.call("tools.list", { threadId: thread.id })).resolves.toMatchObject({
        mcpServers: [{ name: "sample", settingsEnabled: false, enabled: true }],
      });
      const command = {
        type: "thread.tool-overrides.set" as const,
        commandId: commandId("sample-tool-overrides"),
        threadId: thread.id,
        toolOverrides: {},
      };
      await client.threads.dispatch(command);
      expect((await client.threads.projection(thread.id)).thread.toolOverrides).toEqual({});
      await expect(client.rpc.call("tools.list", { threadId: thread.id })).resolves.toMatchObject({
        mcpServers: [{ name: "sample", settingsEnabled: false, enabled: false }],
      });
      await withScopes(server, ["orchestration:read"], async (reader) => {
        await expect(reader.rpc.call("tools.agentMcpServers", {})).rejects.toBeInstanceOf(
          T3AuthError,
        );
      });
      const discovered = await client.rpc.call("tools.agentMcpServers", {});
      expect(discovered.servers).toContainEqual(
        expect.objectContaining({
          name: "sample-native",
          valuesToEnter: ["SAMPLE_SECRET"],
          transport: expect.objectContaining({
            type: "stdio",
            command: "sample-native-command",
            env: [{ name: "SAMPLE_SECRET", value: "", sensitive: true }],
          }),
        }),
      );
    } finally {
      await server.stop();
    }
  });

  it("signs the environment gateway in and out against a loopback OAuth server", async () => {
    let origin = "";
    const grants: URLSearchParams[] = [];
    const stub = await startLocalHttp((request, response) => {
      const json = (status: number, value: unknown) => {
        response.writeHead(status, { "content-type": "application/json" });
        response.end(JSON.stringify(value));
      };
      if (request.url?.startsWith("/.well-known/oauth-protected-resource")) {
        json(200, { resource: `${origin}/mcp`, authorization_servers: [origin] });
      } else if (request.url === "/.well-known/oauth-authorization-server") {
        json(200, {
          issuer: origin,
          authorization_endpoint: `${origin}/authorize`,
          token_endpoint: `${origin}/token`,
        });
      } else if (request.url === "/token" && request.method === "POST") {
        let body = "";
        request.setEncoding("utf8").on("data", (part: string) => {
          body += part;
        });
        request.once("end", () => {
          grants.push(new URLSearchParams(body));
          json(200, { access_token: "sample-token", token_type: "Bearer", expires_in: 3600 });
        });
      } else if (request.url === "/mcp") {
        response.setHeader(
          "www-authenticate",
          `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource"`,
        );
        json(401, { error: "unauthorized" });
      } else {
        json(404, {});
      }
    });
    origin = stub.url;
    try {
      const server = await startScratchServer("t3-gateway-");
      try {
        const { client } = server;
        const input = { server: "sample" };
        const status = () => client.rpc.call("mcpGateway.servers", {});
        await client.rpc.call("server.updateSettings", {
          patch: {
            mcpGatewayEnabled: true,
            mcpServers: {
              sample: {
                transport: {
                  type: "http",
                  url: `${origin}/mcp`,
                  oauth: { clientId: "sample-client" },
                },
              },
            },
          },
        });
        await expect(status()).resolves.toMatchObject({
          enabled: true,
          servers: [{ name: "sample", signIn: "signed-out" }],
        });
        await expect(client.rpc.call("mcpGateway.serverIcons", {})).resolves.toMatchObject({
          icons: {},
        });
        expect(
          await refusal(client.rpc.call("mcpGateway.signIn.start", { server: "absent" })),
        ).toMatchObject({
          _tag: "ProviderMcpSignInError",
          server: "absent",
        });
        const { authorizationUrl } = await client.rpc.call("mcpGateway.signIn.start", input);
        const authorization = new URL(authorizationUrl);
        expect(authorization.origin).toBe(origin);
        expect(authorization.pathname).toBe("/authorize");
        const callback = new URL(authorization.searchParams.get("redirect_uri") ?? "");
        callback.searchParams.set("state", authorization.searchParams.get("state") ?? "");
        callback.searchParams.set("code", "sample-code");
        await expect(
          client.rpc.call("mcpGateway.signIn.complete", {
            ...input,
            callbackUrl: callback.href,
          }),
        ).resolves.toMatchObject({ signedInAt: expect.any(String) });
        expect(grants.map((form) => [form.get("grant_type"), form.get("code")])).toEqual([
          ["authorization_code", "sample-code"],
        ]);
        const hasState = (state: string) =>
          waitFor(
            async () => {
              const row = (await status()).servers.find((entry) => entry.name === input.server);
              return row?.signIn === state ? row : undefined;
            },
            `gateway state ${state}`,
            { timeoutMs: 10_000, intervalMs: 100 },
          );
        await hasState("signed-in");
        await expect(client.rpc.call("mcpGateway.signOut", input)).resolves.toBeUndefined();
        await hasState("signed-out");
      } finally {
        await server.stop();
      }
    } finally {
      await stub.close();
    }
  });
});
