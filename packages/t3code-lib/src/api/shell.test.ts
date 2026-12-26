import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { FakeT3Server } from "../../test/support/fakeServer.ts";
import {
  makeShellProject,
  makeShellSnapshot,
  makeShellThread,
} from "../../test/support/threadFixtures.ts";
import { T3PreconditionError } from "../errors.ts";
import { schemas } from "../index.ts";
import { RpcClient } from "../rpc/client.ts";
import type { ThreadId } from "../schemas/common.ts";
import { rpcMethods } from "../rpc/registry.ts";
import { HttpTransport } from "../transport/http.ts";
import { RpcConnection } from "../transport/rpcConnection.ts";
import { SocketTransport } from "../transport/socket.ts";
import { ShellApi, type ShellWatchItem } from "./shell.ts";

const threadUpdated = (sequence: number, location = "active") => ({
  kind: "thread.updated",
  sequence,
  location,
  thread: makeShellThread(),
});
const archivedSnapshot = () => ({
  schemaVersion: 1,
  snapshotSequence: 3,
  projects: [makeShellProject()],
  threads: [makeShellThread({ id: "thread-archived", archivedAt: "2020-01-02T00:00:00.000Z" })],
});

describe("ShellApi", () => {
  let server: FakeT3Server;
  let connection: RpcConnection;
  let shell: ShellApi;

  beforeEach(async () => {
    server = await FakeT3Server.start();
    connection = new RpcConnection(
      new SocketTransport({
        url: async () => server.wsUrl,
        backoff: { initialMs: 10, factor: 1, maxMs: 10 },
      }),
    );
    const http = new HttpTransport({
      baseUrl: server.httpUrl,
      fetch: server.fetch,
      getAccessToken: async () => "token-1",
    });
    shell = new ShellApi(http, new RpcClient(connection, rpcMethods));
  });
  afterEach(async () => {
    await connection.close();
    await server.close();
  });

  it("asks the snapshot route to omit rows only when told to", async () => {
    server.routes.route("GET /api/orchestration/shell", () => ({
      status: 200,
      body: {
        ...makeShellSnapshot({}),
        olderSettled: {
          before: "2020-01-02T00:00:00.000Z",
          asOfSequence: 4,
          counts: [{ projectId: "project-1", count: 2 }],
        },
      },
    }));
    const omitted = await shell.snapshot(undefined, {
      omitIdleSubagents: true,
      omitOlderSettled: true,
    });
    expect(omitted.olderSettled?.counts).toEqual([{ projectId: "project-1", count: 2 }]);
    await shell.snapshot();
    const queries = server.routes.requests.map((request) => request.query.toString());
    expect(queries).toEqual(["omitIdleSubagents=1&omitOlderSettled=1", ""]);
  });

  it("keeps the omit options when the watch resubscribes", async () => {
    const payloads: Record<string, unknown>[] = [];
    server.handle("orchestration.subscribeShell", (payload, context) => {
      payloads.push(payload as Record<string, unknown>);
      if (payloads.length > 1) return { kind: "stream", chunks: [[{ kind: "synchronized" }]] };
      context.connection.send({
        _tag: "Chunk",
        requestId: context.requestId,
        values: [threadUpdated(7)],
      });
      return { kind: "hang" };
    });
    const omit = { omitIdleSubagents: true, omitOlderSettled: false };
    for await (const item of shell.watch(omit)) {
      if (item.kind === "thread.updated") server.connections[0]?.drop();
    }
    expect(payloads).toEqual([
      { requestCompletionMarker: true, ...omit },
      { requestCompletionMarker: true, afterSequence: 7, ...omit },
    ]);
  });

  it("exposes the new runtime schemas through the public schema namespace", () => {
    expect(
      schemas.orchestrationShellOmittedRows.OrchestrationV2ThreadFamily.safeParse({
        snapshotSequence: 1,
        threads: [],
      }).success,
    ).toBe(true);
    expect(
      schemas.orchestrationThreadForceStop.OrchestrationV2ForceStopThreadResult.parse({
        outcome: "released",
        sharedWithThreadIds: [],
      }).outcome,
    ).toBe("released");
  });

  it("reads the rows a snapshot leaves out over RPC", async () => {
    const page = { snapshotSequence: 5, threads: [makeShellThread()], counts: [] };
    server.respond("orchestration.getThreadFamily", {
      snapshotSequence: 5,
      threads: [makeShellThread({ id: "thread-child" })],
    });
    server.respond("orchestration.getWorktreeThreadIds", { threadIds: ["thread-child"] });
    server.respond("orchestration.getOlderSettledThreads", page);
    const family = await shell.threadFamily("thread-1" as ThreadId);
    expect(family.threads.map((thread) => thread.id)).toEqual(["thread-child"]);
    expect(await shell.worktreeThreadIds("/sample/worktree")).toEqual(["thread-child"]);
    const older = await shell.olderSettledThreads({
      before: { settledAt: "2020-01-02T00:00:00.000Z" },
      limit: 1,
    });
    expect(older.threads).toHaveLength(1);
    await expect(
      shell.olderSettledThreads({ before: { settledAt: "2020-01-02T00:00:00.000Z" }, limit: 51 }),
    ).rejects.toBeInstanceOf(T3PreconditionError);
  });

  it("reads the snapshot over HTTP with the protocol header", async () => {
    server.routes.route("GET /api/orchestration/shell", () => ({
      status: 200,
      body: makeShellSnapshot({
        projects: [makeShellProject()],
        archivedThreads: [makeShellThread({ id: "thread-archived" })],
        snapshotSequence: 4,
      }),
    }));
    const snapshot = await shell.snapshot();
    expect(snapshot.snapshotSequence).toBe(4);
    expect(snapshot.projects[0]?.id).toBe("project-1");
    expect(snapshot.archivedThreads.map((t) => t.id)).toEqual(["thread-archived"]);
    expect(server.routes.requests[0]).toMatchObject({
      method: "GET",
      path: "/api/orchestration/shell",
      headers: { "x-t3-orchestration-protocol": "2", authorization: "Bearer token-1" },
    });
  });

  it("reads the archived snapshot over RPC", async () => {
    const payloads: unknown[] = [];
    server.handle("orchestration.getArchivedShellSnapshot", (payload) => {
      payloads.push(payload);
      return { kind: "value", value: archivedSnapshot() };
    });
    const snapshot = await shell.archivedSnapshot();
    expect(payloads).toEqual([{}]);
    expect(snapshot.threads.map((t) => t.id)).toEqual(["thread-archived"]);
    expect(snapshot.projects).toHaveLength(1);
  });

  it("resumes a restored shell using the replacement snapshot's sequence and log ID", async () => {
    const payloads: unknown[] = [];
    server.handle("orchestration.subscribeShell", (input, context) => {
      payloads.push(input);
      if (payloads.length === 2) {
        return { kind: "stream", chunks: [[threadUpdated(3)]] };
      }
      context.connection.send({
        _tag: "Chunk",
        requestId: context.requestId,
        values: [
          {
            kind: "snapshot",
            snapshot: { ...makeShellSnapshot({ snapshotSequence: 2 }), eventLogId: "restored-log" },
          },
        ],
      });
      return { kind: "hang" };
    });
    const items: ShellWatchItem[] = [];
    for await (const item of shell.watch({ afterSequence: 10, eventLogId: "old-log" })) {
      items.push(item);
      if (item.kind === "snapshot") server.connections[0]?.drop();
    }
    expect(payloads).toMatchObject([
      { afterSequence: 10, eventLogId: "old-log" },
      { afterSequence: 2, eventLogId: "restored-log" },
    ]);
    expect(items).toMatchObject([
      { kind: "snapshot", snapshot: { eventLogId: "restored-log", snapshotSequence: 2 } },
      { kind: "reconnected", afterSequence: 2 },
      { kind: "thread.updated", sequence: 3 },
    ]);
  });

  it("watches, resumes after a drop with afterSequence, and skips replayed items", async () => {
    const payloads: Record<string, unknown>[] = [];
    server.handle("orchestration.subscribeShell", (payload, context) => {
      payloads.push(payload as Record<string, unknown>);
      const send = (values: unknown[]) =>
        context.connection.send({ _tag: "Chunk", requestId: context.requestId, values });
      if (payloads.length === 1) {
        send([
          { kind: "snapshot", snapshot: makeShellSnapshot({ snapshotSequence: 5 }) },
          { kind: "synchronized", eventLogId: "run-1" },
        ]);
        send([
          { kind: "project.updated", sequence: 6, project: makeShellProject() },
          threadUpdated(7),
          { kind: "something-new", sequence: 8 },
        ]);
        return { kind: "hang" };
      }
      return {
        kind: "stream",
        chunks: [
          [threadUpdated(7)],
          [{ kind: "synchronized" }],
          [{ kind: "thread.removed", sequence: 9, location: "archive", threadId: "thread-1" }],
          [{ kind: "project.removed", sequence: 10, projectId: "project-1" }],
        ],
      };
    });
    const items: ShellWatchItem[] = [];
    for await (const item of shell.watch()) {
      items.push(item);
      if (item.kind === "thread.updated" && payloads.length === 1) server.connections[0]?.drop();
    }
    expect(payloads[0]).toEqual({ requestCompletionMarker: true });
    expect(payloads[1]).toEqual({
      requestCompletionMarker: true,
      afterSequence: 7,
      eventLogId: "run-1",
    });
    expect(items.map((i) => i.kind)).toEqual([
      "snapshot",
      "synchronized",
      "project.updated",
      "thread.updated",
      "reconnected",
      "synchronized",
      "thread.removed",
      "project.removed",
    ]);
    expect(items[3]).toMatchObject({ kind: "thread.updated", location: "active" });
    expect(items[4]).toEqual({ kind: "reconnected", afterSequence: 7 });
    expect(items[6]).toMatchObject({ location: "archive", threadId: "thread-1" });
  });

  it("resumes through a verified replay even when the server filtered out its events", async () => {
    const payloads: unknown[] = [];
    server.handle("orchestration.subscribeShell", (payload, context) => {
      payloads.push(payload);
      if (payloads.length > 1) {
        return { kind: "stream", chunks: [[{ kind: "synchronized" }]] };
      }
      context.connection.send({
        _tag: "Chunk",
        requestId: context.requestId,
        values: [{ kind: "synchronized", throughSequence: 10 }],
      });
      return { kind: "hang" };
    });

    const items: ShellWatchItem[] = [];
    for await (const item of shell.watch({ afterSequence: 7 })) {
      items.push(item);
      if (items.length === 1) server.connections[0]?.drop();
    }
    expect(payloads).toEqual([
      { requestCompletionMarker: true, afterSequence: 7 },
      { requestCompletionMarker: true, afterSequence: 10 },
    ]);
    expect(items).toEqual([
      { kind: "synchronized", throughSequence: 10 },
      { kind: "reconnected", afterSequence: 10 },
      { kind: "synchronized" },
    ]);
  });

  it("keeps the cursor at a marked snapshot, which only refreshes project identities", async () => {
    server.handle("orchestration.subscribeShell", () => {
      return {
        kind: "stream",
        chunks: [
          [
            { kind: "snapshot", snapshot: makeShellSnapshot({ snapshotSequence: 1 }) },
            {
              kind: "snapshot",
              snapshot: makeShellSnapshot({ projects: [makeShellProject()], snapshotSequence: 3 }),
              resolvedRepositoryIdentityRoots: ["/srv/sample"],
            },
            threadUpdated(3),
          ],
        ],
      };
    });
    const items: ShellWatchItem[] = [];
    for await (const item of shell.watch()) items.push(item);
    expect(items.map((item) => item.kind)).toEqual(["snapshot", "snapshot", "thread.updated"]);
  });

  it("replays the rows after a resumed subscription's marked snapshot at the head", async () => {
    const payloads: Record<string, unknown>[] = [];
    const marked = {
      kind: "snapshot",
      snapshot: makeShellSnapshot({ projects: [makeShellProject()], snapshotSequence: 9 }),
      resolvedRepositoryIdentityRoots: ["/srv/sample"],
    };
    server.handle("orchestration.subscribeShell", (payload, context) => {
      payloads.push(payload as Record<string, unknown>);
      if (payloads.length > 1) {
        // A resume opens with the marked snapshot at the head, then replays what the client missed.
        return {
          kind: "stream",
          chunks: [[marked, threadUpdated(6), threadUpdated(8), threadUpdated(9)]],
        };
      }
      context.connection.send({
        _tag: "Chunk",
        requestId: context.requestId,
        values: [{ kind: "snapshot", snapshot: makeShellSnapshot({ snapshotSequence: 5 }) }],
      });
      return { kind: "hang" };
    });
    const items: ShellWatchItem[] = [];
    for await (const item of shell.watch()) {
      items.push(item);
      if (item.kind === "snapshot" && payloads.length === 1) server.connections[0]?.drop();
    }
    expect(payloads[1]).toEqual({ requestCompletionMarker: true, afterSequence: 5 });
    expect(
      items.map((item) => (item.kind === "thread.updated" ? item.sequence : item.kind)),
    ).toEqual(["snapshot", "reconnected", "snapshot", 6, 8, 9]);
  });

  it("starts from a given afterSequence and drops items at or below it", async () => {
    let payload: unknown;
    server.handle("orchestration.subscribeShell", (input) => {
      payload = input;
      return {
        kind: "stream",
        chunks: [[threadUpdated(11), threadUpdated(12), threadUpdated(13)]],
      };
    });
    const sequences: number[] = [];
    for await (const item of shell.watch({ afterSequence: 12 })) {
      if (item.kind === "thread.updated") sequences.push(item.sequence);
    }
    expect(payload).toMatchObject({ afterSequence: 12 });
    expect(sequences).toEqual([13]);
  });

  it("asks for the HTTP snapshot fallback only with a cursor and yields snapshot-required", async () => {
    const payloads: Record<string, unknown>[] = [];
    server.handle("orchestration.subscribeShell", (payload, context) => {
      payloads.push(payload as Record<string, unknown>);
      if (payloads.length > 1) return { kind: "stream", chunks: [[{ kind: "snapshot-required" }]] };
      context.connection.send({
        _tag: "Chunk",
        requestId: context.requestId,
        values: [threadUpdated(7)],
      });
      return { kind: "hang" };
    });
    const kinds: string[] = [];
    for await (const item of shell.watch({ httpSnapshotFallback: true })) {
      kinds.push(item.kind);
      if (item.kind === "thread.updated") server.connections[0]?.drop();
    }
    expect(payloads).toEqual([
      { requestCompletionMarker: true },
      { requestCompletionMarker: true, afterSequence: 7, httpSnapshotFallback: true },
    ]);
    expect(kinds).toEqual(["thread.updated", "reconnected", "snapshot-required"]);
  });

  it("returns silently on abort", async () => {
    server.handle("orchestration.subscribeShell", (_payload, context) => {
      context.connection.send({
        _tag: "Chunk",
        requestId: context.requestId,
        values: [{ kind: "snapshot", snapshot: makeShellSnapshot({}) }],
      });
      return { kind: "hang" };
    });
    const controller = new AbortController();
    const kinds: string[] = [];
    for await (const item of shell.watch({ signal: controller.signal })) {
      kinds.push(item.kind);
      controller.abort();
    }
    expect(kinds).toEqual(["snapshot"]);
  });
});
