import * as NodeZlib from "node:zlib";
import { describe, expect, it } from "vite-plus/test";
import {
  assetUrlParams,
  attachmentUploadUrlParams,
  encodeSpeechPcmRequest,
} from "../../src/index.ts";
import { connect, hasLiveServer } from "./liveClient.ts";
import { startScratchServer } from "./peerServer.ts";

describe.skipIf(!hasLiveServer)("stock 0.1.17 HTTP wire options", () => {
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

describe.skipIf(!hasLiveServer)("stock 0.1.18 HTTP media opt-ins", () => {
  it("serves the signed HTML selection variant with its own ETag", async () => {
    const client = connect();
    const html = "<p>Sample selection.</p>";
    const body = new TextEncoder().encode(html);
    const upload = await client.rpc.call("attachments.createUploadUrl", {
      type: "file",
      name: "sample.html",
      mimeType: "text/html",
      sizeBytes: body.byteLength,
    });
    try {
      await client.routes.call("attachments.upload", {
        body,
        params: attachmentUploadUrlParams(upload.relativeUrl),
      });
      const { relativeUrl } = await client.rpc.call("assets.createUrl", {
        resource: {
          _tag: "attachment",
          attachmentId: upload.attachmentId,
          fileName: "sample.html",
          mimeType: "text/html",
          disposition: "inline",
        },
      });
      const params = assetUrlParams(relativeUrl);
      const plain = await client.routes.call("assets.readConditional", { params });
      expect(plain.status).toBe(200);
      expect(new TextDecoder().decode(plain.body?.bytes)).toBe(html);
      const plainEtag = plain.headers.get("etag");
      expect(plainEtag).toMatch(/^W\//u);

      const query = { "t3-selection": "" } as const;
      const withSelection = await client.routes.call("assets.readConditional", {
        params,
        query,
        headers: { "if-none-match": plainEtag ?? "" },
      });
      expect(withSelection.status).toBe(200);
      expect(new TextDecoder().decode(withSelection.body?.bytes)).toContain(
        "t3/notifications/selection",
      );
      const selectionEtag = withSelection.headers.get("etag");
      expect(selectionEtag).toMatch(/^W\//u);
      expect(selectionEtag).not.toBe(plainEtag);
      const head = await client.routes.call("assets.head", { params, query });
      expect(head.headers.get("etag")).toBe(selectionEtag);
      await expect(
        client.routes.call("assets.readConditional", {
          params,
          query,
          headers: { "if-none-match": selectionEtag ?? "" },
        }),
      ).resolves.toMatchObject({ status: 304, body: undefined });
    } finally {
      await client.rpc.call("attachments.delete", { attachmentId: upload.attachmentId });
      await client.close();
    }
  });

  it("recognizes the M4A HTTP encoding before looking for a cloud provider key", async () => {
    const server = await startScratchServer("t3code-lib-m4a-");
    try {
      const { client } = server;
      const { capabilities } = await client.server.environment();
      expect(["passthrough", "decode"]).toContain(capabilities.voiceM4a);
      expect(capabilities.cloudMintKeyManifests).toBe(true);
      await expect(client.routes.call("voice.cloudKeys")).resolves.toMatchObject({ openai: false });
      const params = { provider: "openai" } as const;
      // The ISO-BMFF file type box is enough to reach the credential check without uploading audio.
      const m4a = new Uint8Array([0, 0, 0, 12, 102, 116, 121, 112, 77, 52, 65, 32]);
      await expect(
        client.routes.call("voice.transcribeCloud", {
          params,
          body: encodeSpeechPcmRequest({ m4a }),
        }),
      ).rejects.toMatchObject({ status: 422, tag: "CloudSpeechError", reason: "missing-key" });
      await expect(
        client.routes.call("voice.transcribeCloud", {
          params,
          body: encodeSpeechPcmRequest({ m4a: new Uint8Array([1, 2, 3]) }),
        }),
      ).rejects.toMatchObject({ reason: "invalid_audio" });
    } finally {
      await server.stop();
    }
  });
});
