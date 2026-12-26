import { expect, it } from "vite-plus/test";
import { FakeT3Server } from "../../test/support/fakeServer.ts";
import { commandId, runId, runtimeRequestId, threadId } from "../schemas/common.ts";
import { RpcConnection } from "../transport/rpcConnection.ts";
import { SocketTransport } from "../transport/socket.ts";
import { RpcClient } from "./client.ts";
import { rpcMethods } from "./registry.ts";

async function withWire(
  exercise: (rpc: RpcClient<typeof rpcMethods>, server: FakeT3Server) => Promise<void>,
) {
  const server = await FakeT3Server.start();
  const connection = new RpcConnection(new SocketTransport({ url: async () => server.wsUrl }));
  try {
    await exercise(new RpcClient(connection, rpcMethods), server);
  } finally {
    await connection.close();
    await server.close();
  }
}

function sent(server: FakeT3Server, method: string) {
  return server.lastConnection.received
    .filter((frame) => frame["tag"] === method)
    .map((frame) => frame["payload"]);
}

it("keeps the default worktree and project-file requests and sends their opt-ins", async () => {
  await withWire(async (rpc, server) => {
    const worktree = { cwd: "/sample", refName: "main", path: null };
    const ahead = { ...worktree, ahead: true, startFromOrigin: true };
    const created = { worktree: { path: "/sample-worktree", refName: "main" } };
    server.respond("vcs.createWorktree", created);
    await expect(rpc.call("vcs.createWorktree", worktree)).resolves.toEqual(created);
    await expect(rpc.call("vcs.createWorktree", ahead)).resolves.toEqual(created);
    expect(sent(server, "vcs.createWorktree")).toEqual([worktree, ahead]);

    const file = { cwd: "/sample", relativePath: "notes.txt" };
    const base64 = { ...file, encoding: "base64" } as const;
    const read = { relativePath: file.relativePath, byteLength: 2, truncated: false };
    server.respond("projects.readFile", { ...read, contents: "ok" });
    await expect(rpc.call("projects.readFile", file)).resolves.toEqual({ ...read, contents: "ok" });
    server.respond("projects.readFile", { ...read, contents: "AP8=" });
    await expect(rpc.call("projects.readFile", base64)).resolves.toEqual({
      ...read,
      contents: "AP8=",
    });
    expect(sent(server, "projects.readFile")).toEqual([file, base64]);

    const write = { ...file, contents: "ok" };
    const guarded = { ...base64, contents: "AP8=", ifRevisions: ["sample-revision"] };
    server.respond("projects.writeFile", { relativePath: file.relativePath });
    await expect(rpc.call("projects.writeFile", write)).resolves.toEqual({
      relativePath: file.relativePath,
    });
    server.handle("projects.writeFile", () => ({
      kind: "fail",
      error: { _tag: "ProjectWriteFileError", failure: "changed_on_disk", message: "File changed" },
    }));
    await expect(rpc.call("projects.writeFile", guarded)).rejects.toMatchObject({
      detail: { _tag: "ProjectWriteFileError", failure: "changed_on_disk" },
    });
    expect(sent(server, "projects.writeFile")).toEqual([write, guarded]);
  });
});

it("sends one grouped review request and retains the single-file request", async () => {
  await withWire(async (rpc, server) => {
    const file = { path: "first.txt", previousPath: null, sourceKind: "working-tree" } as const;
    const input = { cwd: "/sample", file };
    const files = [file, { ...file, path: "second.txt", changeType: "change" as const }];
    const grouped = { cwd: input.cwd, files };
    const result = { cwd: input.cwd, generatedAt: "2030-01-01T00:00:00.000Z", sources: [] };
    server.respond("review.getDiffPreview", result);
    await expect(rpc.call("review.getDiffPreview", input)).resolves.toEqual(result);
    await expect(rpc.call("review.getDiffPreview", grouped)).resolves.toEqual(result);
    expect(sent(server, "review.getDiffPreview")).toEqual([input, grouped]);
    const schema = rpcMethods["review.getDiffPreview"].payload;
    expect(schema.safeParse({ cwd: input.cwd, files: [] }).success).toBe(false);
    const candidates = Array.from({ length: 33 }, (_, index) => ({
      ...file,
      path: `sample-${index}.txt`,
    }));
    expect(schema.safeParse({ cwd: input.cwd, files: candidates.slice(0, 32) }).success).toBe(true);
    expect(schema.safeParse({ cwd: input.cwd, files: candidates }).success).toBe(false);
  });
});

it("sends an optional translated label on both within-thread find entry points", async () => {
  await withWire(async (rpc, server) => {
    const input = { threadId: threadId("sample"), query: "sample" };
    const translated = { ...input, noneSelectedLabel: "Aucune sélection" };
    const result = { snapshotSequence: 1, totalMatches: 0, activeIndex: 0, match: null };
    server.respond("orchestration.searchThread", result);
    server.handle("orchestration.searchThreadStream", () => ({
      kind: "stream",
      chunks: [[result]],
    }));
    for (const request of [input, translated]) {
      await expect(rpc.call("orchestration.searchThread", request)).resolves.toEqual(result);
      for await (const item of rpc.stream("orchestration.searchThreadStream", request)) {
        expect(item).toEqual({ kind: "item", value: result });
      }
    }
    expect(sent(server, "orchestration.searchThread")).toEqual([input, translated]);
    expect(sent(server, "orchestration.searchThreadStream")).toEqual([input, translated]);
    expect(
      rpcMethods["orchestration.searchThread"].payload.safeParse({
        ...input,
        noneSelectedLabel: "x".repeat(201),
      }).success,
    ).toBe(false);
  });
});

it("sends optional attribution for stops, interrupts and answers", async () => {
  await withWire(async (rpc, server) => {
    const method = "orchestration.dispatchCommand";
    const target = { threadId: threadId("target"), commandId: commandId("sample-command") };
    const source = { threadId: threadId("origin"), title: "Sample origin" };
    const stop = { ...target, type: "thread.stop" } as const;
    const interrupt = { ...target, type: "run.interrupt", runId: runId("sample-run") } as const;
    const answer = {
      ...target,
      type: "runtime-request.respond",
      requestId: runtimeRequestId("sample-request"),
    } as const;
    const requests = [
      stop,
      { ...stop, stoppedBy: source },
      interrupt,
      { ...interrupt, stoppedBy: source },
      answer,
      { ...answer, answeredBy: source },
    ];
    server.respond(method, { sequence: 1 });
    for (const request of requests) {
      await expect(rpc.call(method, request)).resolves.toEqual({ sequence: 1 });
    }
    expect(sent(server, method)).toEqual(requests);
    expect(
      rpcMethods[method].payload.safeParse({ ...stop, stoppedBy: { threadId: 1 } }).success,
    ).toBe(false);
  });
});

it("sends a secret value or reference and checks the scopes for each", async () => {
  const server = await FakeT3Server.start();
  const connection = new RpcConnection(new SocketTransport({ url: async () => server.wsUrl }));
  let scopes: readonly string[] = ["orchestration:operate"];
  const rpc = new RpcClient(connection, rpcMethods, { getScopes: () => scopes });
  const method = "secrets.storePasted";
  const value = { threadId: threadId("sample"), value: "sample-value" };
  const reference = {
    threadId: value.threadId,
    reference: { provider: "sample-provider", reference: "sample-secret" },
  };
  const result = { file: "/sample/secret" };
  server.respond(method, result);
  try {
    await expect(rpc.call(method, value)).resolves.toEqual(result);
    await expect(rpc.call(method, reference)).rejects.toMatchObject({
      requiredScope: "providers:manage",
    });
    scopes = ["providers:manage"];
    await expect(rpc.call(method, reference)).rejects.toMatchObject({
      requiredScope: "orchestration:operate",
    });
    scopes = ["orchestration:operate", "providers:manage"];
    await expect(rpc.call(method, reference)).resolves.toEqual(result);
    expect(sent(server, method)).toEqual([value, reference]);
    expect(rpcMethods[method].payload.safeParse({ ...value, ...reference }).success).toBe(false);
  } finally {
    await connection.close();
    await server.close();
  }
});
