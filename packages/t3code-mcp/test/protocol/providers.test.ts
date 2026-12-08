// ---
// relationships:
//   verifies: mcp
// ---
import { T3AuthError } from "@wyrd-company/t3code-lib";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { closeProtocolFixtures, protocolFixture } from "../support/protocolFixture.ts";

afterEach(closeProtocolFixtures);

it("advertises fresh limits and refreshes only an explicit instance before reading", async () => {
  const { client, upstream } = await protocolFixture();
  const { tools } = await client.listTools();
  const status = tools.find(({ name }) => name === "provider_status");
  expect(status?.inputSchema.properties?.["fresh"]).toMatchObject({ type: "boolean" });
  const refresh = vi
    .spyOn(upstream.server, "refreshProviders")
    .mockResolvedValue({ providers: [] });
  const read = vi.spyOn(upstream.server, "providerStatus").mockResolvedValue([]);
  const call = (args: Record<string, unknown>) =>
    client.callTool({ name: "provider_status", arguments: args });
  expect((await call({})).structuredContent).toEqual({ providers: [] });
  expect((await call({ fresh: false })).structuredContent).toEqual({ providers: [] });
  read.mockClear();
  expect((await call({ fresh: true })).isError).toBe(true);
  expect(refresh).not.toHaveBeenCalled();
  expect(read).not.toHaveBeenCalled();

  expect((await call({ instanceId: "sample-provider", fresh: true })).structuredContent).toEqual({
    providers: [],
  });
  const signal = refresh.mock.calls[0]?.[1];
  expect(signal).toBeInstanceOf(AbortSignal);
  expect(refresh).toHaveBeenCalledExactlyOnceWith(
    { instanceId: "sample-provider", limitsOnly: true, fresh: true },
    signal,
  );
  expect(read).toHaveBeenCalledExactlyOnceWith("sample-provider", signal);
  expect(refresh).toHaveBeenCalledBefore(read);

  read.mockClear();
  refresh.mockRejectedValue(T3AuthError.insufficientScope("orchestration:read", "sample"));
  expect(await call({ instanceId: "sample-provider", fresh: true })).toMatchObject({
    isError: true,
    structuredContent: { error: { code: "insufficient_scope" } },
  });
  expect(read).not.toHaveBeenCalled();
});

it("advertises the optional usage revision through the shared input schema", async () => {
  const { client } = await protocolFixture();
  const { tools } = await client.listTools();
  const usage = tools.find(({ name }) => name === "usage_summary");
  expect(usage?.inputSchema.properties?.["ifRevision"]).toMatchObject({ type: "string" });
  expect(usage?.inputSchema.required).not.toContain("ifRevision");
});
