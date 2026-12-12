import * as NodeZlib from "node:zlib";
import { describe, expect, it } from "vite-plus/test";
import { assetUrlParams, attachmentUploadUrlParams } from "../../src/index.ts";
import { connect, hasLiveServer } from "./liveClient.ts";

describe.skipIf(!hasLiveServer)("stock 0.1.16 HTTP wire options", () => {
  it("revalidates signed attachments and submits compressed browser trace JSON", async () => {
    const client = connect();
    const body = new TextEncoder().encode("Sample text");
    const upload = await client.rpc.call("attachments.createUploadUrl", {
      type: "file",
      name: "sample.txt",
      mimeType: "text/plain",
      sizeBytes: body.length,
    });
    try {
      await client.routes.call("attachments.upload", {
        body,
        params: attachmentUploadUrlParams(upload.relativeUrl),
      });
      const read = await client.rpc.call("assets.createUrl", {
        resource: { _tag: "attachment", attachmentId: upload.attachmentId },
      });
      const params = assetUrlParams(read.relativeUrl);
      const head = await client.routes.call("assets.head", { params });
      expect(head).toMatchObject({ status: 200, body: undefined });
      expect(head.headers.get("content-length")).toBe(String(body.length));
      const etag = head.headers.get("etag");
      expect(etag).toMatch(/^W\//u);
      expect(
        await client.routes.call("assets.readConditional", {
          params,
          headers: { "if-none-match": etag ?? "" },
        }),
      ).toMatchObject({ status: 304, body: undefined });
      await expect(
        client.routes.call("observability.uploadBrowserTraces", {
          body: NodeZlib.gzipSync(JSON.stringify({ resourceSpans: [] })),
          headers: { "content-encoding": "gzip" },
        }),
      ).resolves.toBeUndefined();
    } finally {
      await client.rpc.call("attachments.delete", { attachmentId: upload.attachmentId });
      await client.close();
    }
  });

  it("reads local speech metadata and exercises token and sign-in state without outside providers", async () => {
    const client = connect();
    try {
      const catalog = await client.routes.call("voice.synthesisModels", {
        params: { provider: "local" },
      });
      expect(catalog.apiKeyProvider).toBeNull();
      expect(Array.isArray(catalog.models)).toBe(true);
      await expect(
        client.routes.call("voice.synthesisAudio", { query: { token: "sample-invalid-token" } }),
      ).rejects.toMatchObject({ status: 404 });
      const timings = await client.routes.call("voice.synthesisTimings", {
        body: { token: "sample-invalid-token", after: 0 },
      });
      expect(timings).toMatchObject({ done: true, words: [] });
      await expect(
        client.routes.call("voice.speakMath", { body: { formulas: [], language: "en" } }),
      ).resolves.toEqual({ words: [] });
      const signIn = await client.routes.call("voice.startOpenRouterSignIn", {
        body: { callbackUrl: null },
      });
      expect(new URL(signIn.authorizationUrl).hostname).toBe("openrouter.ai");
      expect(
        await client.routes.call("voice.openRouterSignInStatus", { body: { state: signIn.state } }),
      ).toEqual({ status: "pending" });
      await expect(
        client.routes.call("voice.openRouterCallback", {
          query: { state: "sample-invalid-state", code: "sample-invalid-code" },
        }),
      ).rejects.toMatchObject({ status: 400, body: expect.stringContaining("<html") });
    } finally {
      await client.close();
    }
  });
});
