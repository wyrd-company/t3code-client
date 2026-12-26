import { expect, it, vi } from "vite-plus/test";
import { FakeSocket, fakeWebSocket } from "../test/support/fakeSocket.ts";
import { T3Client, T3PreconditionError, type T3ClientOptions } from "./index.ts";

function create(options: Pick<T3ClientOptions, "clientLabs" | "socketAuth"> = {}) {
  return T3Client.create({
    baseUrl: "https://sample.invalid",
    accessToken: "sample-token",
    fetch: async (input, init) =>
      new URL(new Request(input, init).url).pathname === "/api/auth/session"
        ? Response.json({
            authenticated: true,
            auth: {
              policy: "remote-reachable",
              bootstrapMethods: ["one-time-token"],
              sessionMethods: ["bearer-access-token"],
              sessionCookieName: "sample-session",
            },
          })
        : Response.json({ ticket: "sample-ticket", expiresAt: "2026-01-01T00:00:00.000Z" }),
    webSocket: fakeWebSocket,
    ...options,
  });
}

it.each([
  [{}, null],
  [{ clientLabs: [] }, null],
  [
    { clientLabs: ["boringSidebarMultilineRows", "keepRunningInTray"] },
    "boringSidebarMultilineRows,keepRunningInTray",
  ],
  [
    { clientLabs: ["sidebarThreadGroupTint"], socketAuth: "bearer-header" },
    "sidebarThreadGroupTint",
  ],
] as const)("sends only opted-in Labs names on the RPC upgrade (%j)", async (options, expected) => {
  vi.useFakeTimers();
  const client = create(options);
  const connected = client.connect();
  try {
    await vi.advanceTimersByTimeAsync(0);
    const connection = FakeSocket.last;
    expect(connection?.readyState).toBe(0);
    connection.open();
    await connected;
    const url = new URL(connection.url);
    expect(url.pathname).toBe("/ws");
    expect(url.searchParams.get("clientLabs")).toBe(expected);
    expect(url.searchParams.get("orchestrationProtocol")).toBe("2");
    expect(url.searchParams.get("wsTicket")).toBe("socketAuth" in options ? null : "sample-ticket");
  } finally {
    await client.close();
    await connected.catch(() => undefined);
    vi.useRealTimers();
  }
});

it("rejects names outside the Labs allowlist before opening a socket", () => {
  const fromJavaScript = ["keepRunningInTray=true"] as unknown as NonNullable<
    T3ClientOptions["clientLabs"]
  >;
  expect(() => create({ clientLabs: fromJavaScript })).toThrow(T3PreconditionError);
});
