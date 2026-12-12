// ---
// relationships:
//   verifies: request-watch
// ---
/**
 * The request watch on an owned stock server with its own `HOME`. A local stub ACP agent
 * (`stubAcpAgent.mjs`) asks for permission to run a sample command on each prompt, so a thread
 * raises an approval without a real agent or provider credit. The test measures the time from
 * the request's creation to its report, against the five seconds `request-watch` promises.
 */
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import {
  PROVIDER_SEND_TURN_MAX_FILE_BYTES,
  assetUrlParams,
  attachmentUploadUrlParams,
  type RequestWatchItem,
  type T3Client,
} from "../../src/index.ts";
import { ProviderDriverKind, ProviderInstanceId, ProjectId } from "../../src/schemas/common.ts";
import { hasLiveServer, waitFor } from "./liveClient.ts";
import { startScratchServer, type PeerServer } from "./peerServer.ts";

const stubAgent = new URL("./stubAcpAgent.mjs", import.meta.url).pathname;
const agent = ProviderInstanceId.parse("sample-agent");

describe.skipIf(!hasLiveServer)("client.requests.watch on a live server", () => {
  let peer: PeerServer;
  let client: T3Client;
  let projectId: ProjectId;
  let requestLog = "";

  beforeAll(async () => {
    peer = await startScratchServer("t3code-lib-request-watch-", (home) => {
      requestLog = NodePath.join(home, "agent-requests.log");
      NodeFS.writeFileSync(requestLog, "");
      return {};
    });
    client = peer.client;
    await client.rpc.call("server.updateSettings", {
      patch: {
        providerInstances: {
          [agent]: {
            driver: ProviderDriverKind.parse("acpRegistry"),
            displayName: "Sample agent",
            config: {
              source: "local",
              commandPath: process.execPath,
              commandArgs: [stubAgent, requestLog],
            },
          },
        },
      },
    });
    const project = await client.projects.create({
      title: "sample",
      workspaceRoot: (await client.server.getConfig()).cwd,
    });
    projectId = ProjectId.parse(project.id);
    await waitFor(
      async () => {
        const { providers } = await client.server.getConfig();
        const found = providers.find((provider) => provider.instanceId === agent);
        return found?.status === "ready" ? found : undefined;
      },
      "the agent's probe",
      { timeoutMs: 60_000 },
    );
  }, 180_000);
  afterAll(() => peer?.stop());

  it("reports an approval a thread raises, within five seconds of its creation", async () => {
    const controller = new AbortController();
    const items: RequestWatchItem[] = [];
    const reportedAt: number[] = [];
    const watch = (async () => {
      for await (const item of client.requests.watch({ signal: controller.signal })) {
        items.push(item);
        reportedAt.push(Date.now());
      }
    })();
    try {
      await waitFor(async () => items.find((item) => item.kind === "synchronized"), "readiness", {
        timeoutMs: 30_000,
        intervalMs: 50,
      });
      const thread = await client.threads.create({
        projectId,
        title: "Sample thread",
        modelSelection: { instanceId: agent, model: "sample-model" },
        runtimeMode: "approval-required",
        interactionMode: "default",
      });
      await client.threads.startTurn({ threadId: thread.id, text: "Run the sample command." });
      const index = await waitFor(
        async () => {
          const found = items.findIndex((item) => item.kind === "request");
          return found === -1 ? undefined : found;
        },
        "the approval's report",
        { timeoutMs: 60_000, intervalMs: 50 },
      );
      const item = items[index];
      if (item?.kind !== "request") throw new Error("Expected a request.");
      expect(item.request).toMatchObject({
        kind: "approval",
        thread: { id: thread.id, title: "Sample thread" },
        project: { id: projectId, title: "sample" },
        request: { status: "pending" },
      });
      const latency = reportedAt[index]! - Date.parse(item.request.request.createdAt);
      console.info(`request watch latency: ${latency} ms`);
      expect(latency).toBeLessThan(5_000);
      const pending = await client.threads.pendingRequests(thread.id);
      expect(pending.map((request) => request.requestId)).toContain(item.request.requestId);
      await client.threads.stop(thread.id);
    } finally {
      controller.abort();
      await watch;
    }
    expect(items.filter((item) => item.kind === "request")).toHaveLength(1);
  });

  it("round-trips a direct file and reselects a match by context on stock", async () => {
    const sizeBytes = PROVIDER_SEND_TURN_MAX_FILE_BYTES + 1;
    const body = new Uint8Array(sizeBytes);
    body[0] = 17;
    body[body.length - 1] = 42;
    expect(
      (await client.server.getConfig()).environment.capabilities.fileAttachments?.maxUploadBytes,
    ).toBe(2 * 1024 * 1024 * 1024);
    const file = {
      type: "file",
      name: "sample.bin",
      mimeType: "application/octet-stream",
      sizeBytes,
    } as const;
    const { attachmentId, relativeUrl } = await client.rpc.call(
      "attachments.createUploadUrl",
      file,
    );
    const thread = await client.threads.create({
      projectId,
      title: "Sample attachment and search",
      modelSelection: { instanceId: agent, model: "sample-model" },
      runtimeMode: "approval-required",
    });
    try {
      const proxied = await fetch(new URL(relativeUrl, peer.baseUrl), {
        method: "POST",
        headers: { "cf-ray": "sample" },
        body,
      });
      expect(proxied.status).toBe(413);
      await proxied.body?.cancel();

      await client.routes.call("attachments.upload", {
        params: attachmentUploadUrlParams(relativeUrl),
        body,
      });
      const text = "Ask a sample question. First target alpha. Second target omega.";
      const turn = await client.threads.startTurn({
        threadId: thread.id,
        text,
        attachments: [{ ...file, id: attachmentId }],
      });
      const message = await waitFor(
        async () =>
          (await client.threads.projection(thread.id)).messages.find(
            (m) => m.id === turn.messageId,
          ),
        "the message with the large file",
        { timeoutMs: 20_000, intervalMs: 100 },
      );
      expect(message.attachments).toMatchObject([
        {
          ...file,
          id: expect.any(String),
          sizeBytes: PROVIDER_SEND_TURN_MAX_FILE_BYTES,
          fullSizeBytes: sizeBytes,
        },
      ]);
      const saved = message.attachments[0];
      if (!saved) throw new Error("The stock server did not save the file.");
      expect(saved.id).not.toBe(attachmentId);
      const asset = await client.rpc.call("assets.createUrl", {
        resource: { _tag: "attachment", attachmentId: saved.id, fileName: file.name },
      });
      const { bytes } = await client.routes.call("assets.read", {
        params: assetUrlParams(asset.relativeUrl),
      });
      expect([bytes.byteLength, bytes[0], bytes.at(-1)]).toEqual([sizeBytes, 17, 42]);

      const input = { threadId: thread.id, query: "target" };
      const first = await waitFor(
        async () => {
          const result = await client.threads.searchContent(input);
          return result.match ?? undefined;
        },
        "the searchable message",
        { timeoutMs: 15_000, intervalMs: 100 },
      );
      expect(first.occurrence).toBe(0);
      const start = { entryId: first.entryId, occurrence: 0 };
      expect((await client.threads.searchContent({ ...input, start })).match?.occurrence).toBe(0);
      const matched = await client.threads.searchContent({
        ...input,
        start: { ...start, near: { before: "Second ", after: " omega." } },
      });
      expect(matched.match).toMatchObject({ entryId: first.entryId, occurrence: 1 });

      const request = await waitFor(
        async () =>
          (await client.threads.projection(thread.id)).runtimeRequests.find(
            (row) => row.status === "pending" && row.kind === "user_input",
          ),
        "the stub agent's question",
        { timeoutMs: 25_000, intervalMs: 100 },
      );
      await client.threads.dispatch({
        type: "runtime-request.respond",
        threadId: thread.id,
        commandId: client.threads.dispatcher.newCommandId(),
        requestId: request.id,
        answers: { color: "Blue" },
        createdBy: "system",
        creationSource: "mobile",
      });
      const answer = await waitFor(
        async () => {
          const projection = await client.threads.projection(thread.id);
          return projection.messages.find((row) => row.id === `async-answer:${request.id}`);
        },
        "the attributed answer",
        { timeoutMs: 10_000, intervalMs: 100 },
      );
      expect(answer).toMatchObject({
        text: expect.stringContaining("Blue"),
        createdBy: "user",
        creationSource: "mobile",
      });
    } finally {
      await client.threads.stopThread(thread.id);
      await client.threads.delete(thread.id);
      await client.rpc.call("attachments.delete", { attachmentId });
    }
  });
});
