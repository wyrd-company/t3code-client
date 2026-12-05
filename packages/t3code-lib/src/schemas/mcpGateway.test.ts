import { expect, it } from "vite-plus/test";
import { rpcMethods } from "../rpc/registry.ts";
import { decodeRpcErrorRecord } from "./rpcErrors.ts";

const input = { server: "sample" };

it("validates gateway status and cached icons", () => {
  const status = rpcMethods["mcpGateway.servers"];
  const icons = rpcMethods["mcpGateway.serverIcons"];
  expect(status.payload.parse({})).toEqual({});
  expect(icons.payload.parse({})).toEqual({});
  const icon = "data:image/png;base64,cG5n";
  const result = {
    enabled: true,
    servers: [
      {
        name: "sample",
        summary: "sample command",
        unavailable: "runs-locally",
        icon,
        signIn: "no-sign-in",
      },
    ],
  };
  expect(status.success.parse(result)).toEqual(result);
  expect(status.success.safeParse({ ...result, enabled: "true" }).success).toBe(false);
  expect(icons.success.parse({ icons: { sample: icon } })).toEqual({ icons: { sample: icon } });
  expect(icons.success.safeParse({ icons: { sample: false } }).success).toBe(false);
});

it("validates gateway start, callback, sign-out and tagged sign-in refusals", () => {
  const start = rpcMethods["mcpGateway.signIn.start"];
  const complete = rpcMethods["mcpGateway.signIn.complete"];
  const signOut = rpcMethods["mcpGateway.signOut"];
  expect(start.payload.parse(input)).toEqual(input);
  expect(start.payload.safeParse({ server: "t3-code-direct" }).success).toBe(false);
  const authorizationUrl = "https://auth.invalid/authorize";
  expect(start.success.parse({ authorizationUrl })).toEqual({ authorizationUrl });
  expect(start.success.safeParse({ authorizationUrl: "javascript:void(0)" }).success).toBe(false);
  const callbackUrl = "http://localhost:1/callback?code=sample";
  expect(complete.payload.parse({ ...input, callbackUrl })).toEqual({ ...input, callbackUrl });
  expect(complete.payload.safeParse({ ...input, callbackUrl: "x".repeat(16_385) }).success).toBe(
    false,
  );
  const signedInAt = "2026-01-01T00:00:00Z";
  expect(complete.success.parse({ signedInAt })).toEqual({ signedInAt });
  expect(signOut.payload.parse(input)).toEqual(input);
  expect(signOut.success.parse(null)).toBeUndefined();
  const refusal = { _tag: "ProviderMcpSignInError", server: "sample", detail: "Sample refusal" };
  expect(decodeRpcErrorRecord(refusal)).toEqual(refusal);
});
