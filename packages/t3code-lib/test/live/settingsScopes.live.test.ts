// ---
// relationships:
//   verifies: library-wire
// ---
/** The scopes a settings update asks for, on an isolated stock server. */
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { T3AuthError, providerInstanceId, type T3Client } from "../../src/index.ts";
import type { ServerSettingsPatch } from "../../src/schemas/settingsPatch.ts";
import { connect, connectWithScopes, hasLiveServer } from "./liveClient.ts";

describe.skipIf(!hasLiveServer)("settings scopes", () => {
  const owner = connect();
  let settingsWriter: T3Client;
  let providerManager: T3Client;
  beforeAll(async () => {
    settingsWriter = await connectWithScopes(owner, ["orchestration:read", "settings:write"]);
    providerManager = await connectWithScopes(owner, ["orchestration:read", "providers:manage"]);
  });
  afterAll(async () => {
    await settingsWriter.close();
    await providerManager.close();
    await owner.close();
  });
  const providerPatch = { usageLimitSources: { sample_scope: null } };
  const settingPatch = { branchNamePrefix: "sample" };

  it("takes each patch with the scope the server asks for", async () => {
    await expect(
      settingsWriter.rpc.call("server.updateSettings", { patch: settingPatch }),
    ).resolves.toBeDefined();
    await expect(
      providerManager.rpc.call("server.updateSettings", {
        patch: providerPatch,
      }),
    ).resolves.toBeDefined();
  });

  it("writes the Labs and MCP settings and updates text generators only while present", async () => {
    const patch = {
      threadGroupsEnabled: true,
      backgroundCompactionEnabled: true,
      dismissedMcpSignIns: ["sample-sign-in"],
      disabledAgentMcpServers: ["sample-disabled"],
    };
    const updateSettings = (client: T3Client, input: { patch: ServerSettingsPatch }) =>
      client.rpc.call("server.updateSettings", input);
    await expect(updateSettings(settingsWriter, { patch })).resolves.toMatchObject(patch);
    await expect(updateSettings(providerManager, { patch })).rejects.toMatchObject({
      requiredScope: "settings:write",
    });
    const generator = {
      kind: "openaiCompatible",
      baseUrl: "http://sample.invalid:9/v1",
      enabled: false,
    } as const;
    const id = providerInstanceId("sample");
    const edit = { [id]: { update: { ...generator, label: "Sample edit" } } };
    const updateGenerator = (textGenerators: NonNullable<ServerSettingsPatch["textGenerators"]>) =>
      providerManager.rpc.call("server.updateSettings", { patch: { textGenerators } });
    try {
      await updateGenerator({ [id]: generator });
      await expect(updateGenerator(edit)).resolves.toMatchObject({
        textGenerators: { sample: { label: "Sample edit" } },
      });
      await updateGenerator({ [id]: null });
      const keptRemoved = await updateGenerator(edit);
      expect(keptRemoved["textGenerators"]).not.toHaveProperty("sample");
    } finally {
      await updateGenerator({ [id]: null });
      await updateSettings(settingsWriter, {
        patch: {
          threadGroupsEnabled: false,
          backgroundCompactionEnabled: false,
          dismissedMcpSignIns: [],
          disabledAgentMcpServers: [],
        },
      });
    }
  });

  it("refuses locally what the server refuses", async () => {
    for (const [scoped, patch] of [
      [settingsWriter, providerPatch],
      [providerManager, settingPatch],
      [settingsWriter, { ...settingPatch, ...providerPatch }],
      [providerManager, { ...settingPatch, ...providerPatch }],
    ] as const) {
      await expect(scoped.rpc.call("server.updateSettings", { patch })).rejects.toBeInstanceOf(
        T3AuthError,
      );
      expect(
        await scoped.rpc.callRaw("server.updateSettings", { patch }).catch((e: unknown) => e),
      ).toMatchObject({ tag: "EnvironmentAuthorizationError" });
    }
  });
});
