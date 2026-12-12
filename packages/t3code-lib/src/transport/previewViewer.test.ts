// ---
// relationships:
//   verifies: library-wire
// ---
import { describe, expect, it } from "vite-plus/test";
import { memoryCredentialStore } from "../auth/credentialStore.ts";
import { T3Client } from "../client.ts";
import { T3AuthError, T3ConnectionError, T3PreconditionError } from "../errors.ts";
import type { AuthGrantedScope } from "../schemas/auth.ts";
import { threadId } from "../schemas/common.ts";
import { FakeSocket, fakeWebSocket as webSocket } from "../../test/support/fakeSocket.ts";
import { connectPreviewViewer } from "./previewViewer.ts";

const url = new URL("ws://127.0.0.1:1/api/preview-stream/ws?wsTicket=sample-ticket");

async function opened() {
  const pending = connectPreviewViewer(webSocket, url);
  FakeSocket.last.open();
  return { viewer: await pending, socket: FakeSocket.last };
}

describe("PreviewViewer", () => {
  it("asks for array buffers and yields frames and messages in order", async () => {
    const { viewer, socket } = await opened();
    expect(socket.binaryType).toBe("arraybuffer");
    socket.message(new Uint8Array([1, 2]).buffer);
    socket.message(Buffer.from([3]));
    socket.message(JSON.stringify({ type: "clipboard", text: "sample" }));
    const iterator = viewer[Symbol.asyncIterator]();
    expect(await iterator.next()).toMatchObject({
      value: { kind: "item", value: { type: "frame", bytes: new Uint8Array([1, 2]) } },
    });
    expect(await iterator.next()).toMatchObject({
      value: { kind: "item", value: { type: "frame", bytes: new Uint8Array([3]) } },
    });
    expect(await iterator.next()).toMatchObject({
      value: { kind: "item", value: { type: "clipboard", text: "sample" } },
    });
  });

  it("acknowledges a frame only when the consumer asks for more", async () => {
    const { viewer, socket } = await opened();
    socket.message(new Uint8Array([1]).buffer);
    socket.message(JSON.stringify({ type: "clipboard", text: "sample" }));
    const iterator = viewer[Symbol.asyncIterator]();
    await iterator.next();
    expect(socket.sent).toEqual([]);
    await iterator.next();
    expect(socket.sent).toEqual([JSON.stringify({ type: "ack" })]);
    socket.message(JSON.stringify({ type: "clipboard", text: "sample" }));
    await iterator.next();
    expect(socket.sent).toHaveLength(1);
  });

  it("acknowledges an empty latency probe immediately and yields the image only", async () => {
    const { viewer, socket } = await opened();
    socket.message(new ArrayBuffer(0));
    expect(socket.sent).toEqual([JSON.stringify({ type: "ack" })]);
    socket.message(new Uint8Array([0xff, 0xd8]).buffer);
    const iterator = viewer[Symbol.asyncIterator]();
    expect(await iterator.next()).toMatchObject({
      value: { kind: "item", value: { type: "frame", bytes: new Uint8Array([0xff, 0xd8]) } },
    });
    expect(socket.sent).toHaveLength(1);
    socket.message(JSON.stringify({ type: "clipboard", text: "sample" }));
    await iterator.next();
    expect(socket.sent).toEqual([JSON.stringify({ type: "ack" }), JSON.stringify({ type: "ack" })]);
  });

  it("sends frame pause and resume without taking tab control", async () => {
    const { viewer, socket } = await opened();
    viewer.send({ type: "pause" });
    viewer.send({ type: "resume" });
    expect(socket.sent.map((frame) => JSON.parse(String(frame)))).toEqual([
      { type: "pause" },
      { type: "resume" },
    ]);
  });

  it("uses the full host setup command sent before the compact close reason", async () => {
    const { viewer, socket } = await opened();
    const hostSetup = { need: "libraries", command: "sample command with details" };
    socket.message(JSON.stringify({ type: "hostSetup", ...hostSetup }));
    socket.drop(4503, JSON.stringify({ need: "libraries", command: "sample command" }));
    expect(await viewer.closed).toMatchObject({ hostSetup });
  });

  it("reports why an unavailable browser closed the viewer", async () => {
    const { viewer, socket } = await opened();
    const message = "Sample browser is unavailable.";
    socket.message(JSON.stringify({ type: "unavailable", message }));
    socket.drop(4500, "Browser unavailable");
    expect(await viewer.closed).toMatchObject({ code: 4500, unavailable: message });
  });

  it("yields a decode error for text that is not a message", async () => {
    const { viewer, socket } = await opened();
    socket.message("not json");
    socket.message(JSON.stringify({ type: "probe" }));
    const iterator = viewer[Symbol.asyncIterator]();
    expect((await iterator.next()).value).toMatchObject({ kind: "decode-error" });
    expect((await iterator.next()).value).toMatchObject({ kind: "decode-error" });
  });

  it("validates an input, and refuses it after the socket ends", async () => {
    const { viewer, socket } = await opened();
    viewer.send({ type: "takeControl" });
    expect(socket.sent).toEqual([JSON.stringify({ type: "takeControl" })]);
    expect(() => viewer.send({ type: "ack" } as never)).toThrow(T3PreconditionError);
    socket.drop(1006, "");
    expect(() => viewer.send({ type: "takeControl" })).toThrow(T3ConnectionError);
  });

  it("names each kind of close", async () => {
    const closeWith = async (code: number, reason: string) => {
      const { viewer, socket } = await opened();
      socket.drop(code, reason);
      return viewer.closed;
    };
    expect(await closeWith(4404, "tab closed")).toMatchObject({ tabGone: true, reconnect: false });
    expect(await closeWith(1012, "reconnect")).toMatchObject({ tabGone: false, reconnect: true });
    expect(
      await closeWith(4503, JSON.stringify({ need: "libraries", command: "sample setup" })),
    ).toMatchObject({ hostSetup: { need: "libraries", command: "sample setup" } });
    expect(await closeWith(4503, "not json")).not.toHaveProperty("hostSetup");
  });

  it("ends the iteration on close, and a break closes the socket", async () => {
    const { viewer, socket } = await opened();
    const iterator = viewer[Symbol.asyncIterator]();
    const waiting = iterator.next();
    socket.drop(1000, "");
    expect(await waiting).toMatchObject({ done: true });

    const second = await opened();
    second.socket.message(JSON.stringify({ type: "clipboard", text: "sample" }));
    for await (const _ of second.viewer) break;
    expect(second.socket.readyState).toBe(3);
  });

  it("answers every waiting call of the iterator", async () => {
    const { viewer, socket } = await opened();
    const iterator = viewer[Symbol.asyncIterator]();
    const first = iterator.next();
    const second = iterator.next();
    const third = iterator.next();
    socket.message(JSON.stringify({ type: "clipboard", text: "first" }));
    socket.message(JSON.stringify({ type: "clipboard", text: "second" }));
    expect((await first).value).toMatchObject({ value: { text: "first" } });
    expect((await second).value).toMatchObject({ value: { text: "second" } });
    socket.drop(1000, "");
    expect(await third).toMatchObject({ done: true });
  });

  it("acknowledges a frame for a call that already waits", async () => {
    const { viewer, socket } = await opened();
    const iterator = viewer[Symbol.asyncIterator]();
    const first = iterator.next();
    const second = iterator.next();
    socket.message(new Uint8Array([1]).buffer);
    await first;
    await expect.poll(() => socket.sent).toEqual([JSON.stringify({ type: "ack" })]);
    socket.message(JSON.stringify({ type: "clipboard", text: "sample" }));
    expect((await second).value).toMatchObject({ value: { text: "sample" } });
  });

  it("rejects without the address when the socket does not open", async () => {
    const pending = connectPreviewViewer(webSocket, url);
    FakeSocket.last.drop(1006, "");
    const error = await pending.catch((cause: unknown) => cause);
    expect(error).toBeInstanceOf(T3ConnectionError);
    expect(String(error)).not.toContain("sample-ticket");
  });

  it("stops opening when the signal aborts", async () => {
    const controller = new AbortController();
    const pending = connectPreviewViewer(webSocket, url, controller.signal);
    controller.abort();
    await expect(pending).rejects.toMatchObject({ code: "interrupted" });
    await expect(connectPreviewViewer(webSocket, url, controller.signal)).rejects.toMatchObject({
      code: "interrupted",
    });
  });
});

describe("T3Client.openPreviewViewer", () => {
  const target = { threadId: threadId("thread-1"), tabId: "tab-1", maxWidth: 800 };
  const client = (scopes?: AuthGrantedScope[]) => {
    const requests: Request[] = [];
    const fetchStub: typeof fetch = async (input, init) => {
      requests.push(new Request(input, init));
      return Response.json({ ticket: "sample-ticket", expiresAt: "2030-01-01T00:00:00.000Z" });
    };
    const t3 = T3Client.create({
      baseUrl: "https://sample.invalid",
      credentials: memoryCredentialStore({
        accessToken: "sample-token",
        ...(scopes === undefined ? {} : { scopes }),
      }),
      fetch: fetchStub,
      webSocket,
    });
    return { t3, requests };
  };

  it("uses a media ticket and the target in the address of the socket", async () => {
    const { t3, requests } = client();
    const pending = t3.openPreviewViewer(target);
    await expect.poll(() => requests.length).toBeGreaterThan(0);
    await expect.poll(() => FakeSocket.last.url).toContain("sample-ticket");
    const address = new URL(FakeSocket.last.url);
    expect(requests[0]?.url).toContain("/api/auth/websocket-ticket/media");
    expect(address.protocol).toBe("wss:");
    expect(address.pathname).toBe("/api/preview-stream/ws");
    expect(Object.fromEntries(address.searchParams)).toEqual({
      threadId: "thread-1",
      tabId: "tab-1",
      maxWidth: "800",
      wsTicket: "sample-ticket",
    });
    FakeSocket.last.open();
    await (await pending).close();
  });

  it("refuses a target outside the schema, and a session without the scope", async () => {
    const { t3 } = client();
    await expect(t3.openPreviewViewer({ ...target, quality: 0 })).rejects.toBeInstanceOf(
      T3PreconditionError,
    );
    const scoped = client(["terminal:read"]).t3;
    await expect(scoped.openPreviewViewer(target)).rejects.toBeInstanceOf(T3AuthError);
  });
});
