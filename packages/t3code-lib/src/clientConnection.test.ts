// ---
// relationships:
//   verifies: library
// ---
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import environment from "../test/fixtures/environment.json" with { type: "json" };
import { ids, makeShellSnapshot, snapshotItem } from "../test/support/threadFixtures.ts";
import type { WebSocketConstructor } from "./internal/websocket.ts";
import {
  T3Client,
  T3PreconditionError,
  generateDpopKey,
  memoryCredentialStore,
  type BackoffPolicy,
} from "./index.ts";

class FakeSocket extends EventTarget {
  static sockets: FakeSocket[] = [];
  readyState = 0;
  readonly url: URL;
  readonly sent: string[] = [];
  onSend?: (text: string) => void;
  constructor(url: string) {
    super();
    this.url = new URL(url);
    FakeSocket.sockets.push(this);
  }
  send(text: string): void {
    this.sent.push(text);
    this.onSend?.(text);
  }
  open(): void {
    this.readyState = 1;
    this.dispatchEvent(new Event("open"));
  }
  message(value: unknown): void {
    this.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(value) }));
  }
  close(): void {
    this.readyState = 3;
    this.dispatchEvent(new Event("close"));
  }
}

const fetchTicket: typeof fetch = async () =>
  new Response(JSON.stringify({ ticket: "sample-ticket", expiresAt: "2020-01-01T00:00:00.000Z" }));
const backoff: BackoffPolicy = { initialMs: 40, factor: 2, maxMs: 100, jitter: 0.4 };
let client: T3Client | undefined;
const make = (options: Partial<Parameters<typeof T3Client.create>[0]> = {}) => {
  client = T3Client.create({
    baseUrl: "http://127.0.0.1:12345",
    ...(options.credentials === undefined ? { accessToken: "sample-token" } : {}),
    fetch: fetchTicket,
    webSocket: FakeSocket as unknown as WebSocketConstructor,
    ...options,
  });
  return client;
};
const tick = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const socket = () => FakeSocket.sockets.at(-1)!;

afterEach(async () => {
  await client?.close();
  vi.useRealTimers();
  vi.restoreAllMocks();
  FakeSocket.sockets = [];
});

it.each([0, 5, 1.5])("rejects unsupported ackWindow %s", (ackWindow) => {
  expect(() => make({ ackWindow })).toThrow(T3PreconditionError);
});

it.each([
  { requested: 1, advertised: 4, effective: 1 },
  { requested: 2, advertised: 4, effective: 2 },
  { requested: 4, advertised: 3, effective: 3 },
  { requested: 4, advertised: undefined, effective: 1 },
])(
  "uses ackWindow $effective on the socket and stream when requesting $requested with advertised $advertised",
  async ({ requested, advertised, effective }) => {
    vi.useFakeTimers();
    const c = make({
      ackWindow: requested,
      fetch: async (input, init) => {
        if (new URL(new Request(input, init).url).pathname !== "/.well-known/t3/environment") {
          return fetchTicket(input, init);
        }
        return Response.json({ ...environment, capabilities: { wsAckWindow: advertised } });
      },
    });
    const connected = c.connect();
    await tick(0);
    const connection = socket();
    expect(connection.url.searchParams.get("ackWindow")).toBe(
      effective > 1 ? String(effective) : null,
    );
    connection.open();
    await connected;

    const iterator = c.rpc.streamRaw("sample.stream", {})[Symbol.asyncIterator]();
    let next = iterator.next();
    await tick(0);
    const request = JSON.parse(connection.sent[0] ?? "null") as { id: string };
    const ack = JSON.stringify({ _tag: "Ack", requestId: request.id });
    for (let chunk = 1; chunk <= effective * 2 + 1; chunk++) {
      connection.message({ _tag: "Chunk", requestId: request.id, values: [chunk] });
      await expect(next).resolves.toEqual({ value: chunk, done: false });
      expect(connection.sent.filter((message) => message === ack)).toHaveLength(
        Math.floor(chunk / effective),
      );
      next = iterator.next();
    }
    connection.message({
      _tag: "Exit",
      requestId: request.id,
      exit: { _tag: "Success", value: null },
    });
    await expect(next).resolves.toMatchObject({ done: true });
  },
);

it("completes an in-flight command on the same socket after token renewal", async () => {
  vi.useFakeTimers();
  const credentials = memoryCredentialStore({
    accessToken: "initial-token",
    dpopKey: generateDpopKey(),
    sessionMethod: "dpop-access-token",
    scopes: ["orchestration:read", "orchestration:operate"],
  });
  const c = make({
    credentials,
    fetch: async (input, init) => {
      const request = new Request(input, init);
      if (new URL(request.url).pathname !== "/oauth/token") return fetchTicket(input, init);
      return Response.json({
        access_token: "renewed-token",
        issued_token_type: "urn:ietf:params:oauth:token-type:access_token",
        token_type: "DPoP",
        expires_in: 3600,
        scope: "orchestration:operate orchestration:read",
      });
    },
  });
  const connected = c.connect();
  await tick(0);
  const original = socket();
  original.open();
  await connected;

  const command = c.threads.archive(ids.threadId);
  void command.catch(() => {});
  await tick(0);
  const request = JSON.parse(original.sent[0] ?? "null") as { _tag: string; id: string };
  expect(request._tag).toBe("Request");

  await c.auth.renewAccessToken();
  expect(c.auth.credentialsVersion).toBe(1);
  expect((await credentials.load()).accessToken).toBe("renewed-token");
  await tick(0);
  expect(FakeSocket.sockets).toHaveLength(1);
  expect(original.readyState).toBe(1);

  original.message({
    _tag: "Exit",
    requestId: request.id,
    exit: { _tag: "Success", value: { sequence: 1 } },
  });
  await expect(command).resolves.toBeUndefined();
});

describe("public client connection timing", () => {
  it("passes every backoff field through and resets after opening", async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, "random").mockReturnValue(1);
    const c = make({ backoff });
    const connected = c.connect();
    void connected.catch(() => {});
    await tick(0);
    for (const delay of [48, 96, 120]) {
      const count = FakeSocket.sockets.length;
      socket().close();
      await tick(delay - 1);
      expect(FakeSocket.sockets).toHaveLength(count);
      await tick(1);
      expect(FakeSocket.sockets).toHaveLength(count + 1);
    }
    socket().open();
    await connected;
    socket().close();
    await tick(48);
    expect(FakeSocket.sockets).toHaveLength(5);
  });

  it("pings at the given interval and drops after the given missed pong limit", async () => {
    vi.useFakeTimers();
    const connected = make({ pingIntervalMs: 30, missedPongLimit: 2, backoff }).connect();
    await tick(0);
    const first = socket();
    first.open();
    await connected;
    await tick(29);
    expect(first.sent).toEqual([]);
    await tick(1);
    expect(first.sent).toEqual(['{"_tag":"Ping"}']);
    await tick(30);
    expect(first.sent).toHaveLength(2);
    expect(first.readyState).toBe(1);
    await tick(30);
    expect(first.readyState).toBe(3);
  });

  it("abandons a stalled open and retries after backoff, ignoring stale events", async () => {
    vi.useFakeTimers();
    const connected = make({ openTimeoutMs: 50, backoff: { ...backoff, jitter: 0 } }).connect();
    void connected.catch(() => {});
    await tick(0);
    let opened = false;
    void connected.then(
      () => {
        opened = true;
      },
      () => {},
    );
    const first = socket();
    await tick(49);
    expect(first.readyState).toBe(0);
    await tick(1);
    expect(first.readyState).toBe(3);
    first.open();
    first.close();
    await tick(39);
    expect(opened).toBe(false);
    expect(FakeSocket.sockets).toHaveLength(1);
    await tick(1);
    expect(FakeSocket.sockets).toHaveLength(2);
    socket().open();
    await connected;
    await tick(50);
    expect(socket().readyState).toBe(1);
  });

  it.each(["thread", "shell"] as const)(
    "keeps a %s watch waiting through open timeouts until abort",
    async (kind) => {
      vi.useFakeTimers();
      const c = make({ openTimeoutMs: 50, backoff: { ...backoff, jitter: 0 } });
      const controller = new AbortController();
      const iterator = (
        kind === "thread"
          ? c.threads.watch(ids.threadId, { signal: controller.signal })
          : c.shell.watch({ signal: controller.signal })
      )[Symbol.asyncIterator]();
      const next = iterator.next();
      void next.catch(() => {});
      // Three stalled opens, each followed by growing backoff.
      await tick(50 + 40 + 50 + 80 + 50 + 100);
      expect(FakeSocket.sockets).toHaveLength(4);
      socket().onSend = (text) => {
        const request = JSON.parse(text) as { _tag: string; id: string };
        if (request._tag === "Request")
          socket().message({
            _tag: "Chunk",
            requestId: request.id,
            values: [
              kind === "thread"
                ? snapshotItem(10)
                : { kind: "snapshot", snapshot: makeShellSnapshot({ snapshotSequence: 10 }) },
            ],
          });
      };
      socket().open();
      expect((await next).value).toMatchObject({ kind: "snapshot" });
      const pending = iterator.next();
      controller.abort();
      expect(await pending).toMatchObject({ done: true });
    },
  );

  it("clears the pending open timeout when the client closes", async () => {
    vi.useFakeTimers();
    const c = make({ openTimeoutMs: 50 });
    const connected = c.connect();
    const rejected = expect(connected).rejects.toMatchObject({ reason: "closed" });
    await tick(0);
    await c.close();
    await rejected;
    expect(vi.getTimerCount()).toBe(0);
    await tick(60_000);
    expect(FakeSocket.sockets).toHaveLength(1);
  });

  it("clears the old open timeout when credentials request a reconnect", async () => {
    vi.useFakeTimers();
    const c = make({
      openTimeoutMs: 50,
      fetch: async (input) =>
        new Response(
          JSON.stringify(
            String(input).endsWith("/api/auth/session")
              ? {
                  authenticated: true,
                  auth: {
                    policy: "remote-reachable",
                    bootstrapMethods: ["one-time-token"],
                    sessionMethods: ["bearer-access-token"],
                    sessionCookieName: "session",
                  },
                  scopes: ["orchestration:read"],
                }
              : { ticket: "sample-ticket", expiresAt: "2020-01-01T00:00:00.000Z" },
          ),
        ),
    });
    const connected = c.connect();
    void connected.catch(() => {});
    await tick(20);
    const first = socket();
    await c.auth.setAccessToken("replacement-token");
    await tick(0);
    expect(first.readyState).toBe(3);
    expect(FakeSocket.sockets).toHaveLength(2);
    expect(vi.getTimerCount()).toBe(1);
    await tick(30);
    expect(socket().readyState).toBe(0);
    socket().open();
    await connected;
  });

  it("keeps the default backoff, heartbeat, and unbounded open wait", async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    const connected = make().connect();
    await tick(60_000);
    expect(FakeSocket.sockets).toHaveLength(1);
    expect(socket().readyState).toBe(0);
    socket().open();
    await connected;
    const first = socket();
    await tick(4_999);
    expect(first.sent).toEqual([]);
    await tick(10_001);
    expect(first.sent).toHaveLength(3);
    expect(first.readyState).toBe(1);
    await tick(5_000);
    expect(first.readyState).toBe(3);
    await tick(499);
    expect(FakeSocket.sockets).toHaveLength(1);
    await tick(1);
    expect(FakeSocket.sockets).toHaveLength(2);
  });
});
