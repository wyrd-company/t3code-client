// ---
// relationships:
//   verifies: library
// ---
import { afterEach, expect, it, vi } from "vite-plus/test";
import environment from "../test/fixtures/environment.json" with { type: "json" };
import { FakeSocket, fakeWebSocket } from "../test/support/fakeSocket.ts";
import { T3Client, T3PreconditionError, type T3ClientOptions } from "./index.ts";

const fetchTicket: typeof fetch = async () =>
  Response.json({ ticket: "sample-ticket", expiresAt: "2020-01-01T00:00:00.000Z" });

let client: T3Client | undefined;
function make(options: Pick<T3ClientOptions, "ackWindow" | "fetch">): T3Client {
  client = T3Client.create({
    baseUrl: "http://127.0.0.1:12345",
    accessToken: "sample-token",
    fetch: fetchTicket,
    webSocket: fakeWebSocket,
    ...options,
  });
  return client;
}

const tick = () => vi.advanceTimersByTimeAsync(0);

afterEach(async () => {
  await client?.close();
  vi.useRealTimers();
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
    await tick();
    const connection = FakeSocket.last;
    expect(new URL(connection.url).searchParams.get("ackWindow")).toBe(
      effective > 1 ? String(effective) : null,
    );
    connection.open();
    await connected;

    const iterator = c.rpc.streamRaw("sample.stream", {})[Symbol.asyncIterator]();
    let next = iterator.next();
    await tick();
    const request = JSON.parse(String(connection.sent[0] ?? "null")) as { id: string };
    const ack = JSON.stringify({ _tag: "Ack", requestId: request.id });
    for (let chunk = 1; chunk <= effective * 2 + 1; chunk++) {
      connection.message(JSON.stringify({ _tag: "Chunk", requestId: request.id, values: [chunk] }));
      await expect(next).resolves.toEqual({ value: chunk, done: false });
      expect(connection.sent.filter((message) => message === ack)).toHaveLength(
        Math.floor(chunk / effective),
      );
      next = iterator.next();
    }
    connection.message(
      JSON.stringify({
        _tag: "Exit",
        requestId: request.id,
        exit: { _tag: "Success", value: null },
      }),
    );
    await expect(next).resolves.toMatchObject({ done: true });
  },
);
