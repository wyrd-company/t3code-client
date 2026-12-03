// ---
// relationships:
//   verifies: command-line
// ---
import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { fileCredentialStore, T3Client } from "@wyrd-company/t3code-lib";
import { auth, authHarness, expiry } from "../test/support/authHarness.ts";
import { exitCodeFor, failureFor } from "./errors.ts";

const signedToken = (claims: object, label: string) =>
  `${Buffer.from(JSON.stringify(claims)).toString("base64url")}.${label}`;
const renewableToken = (label: string) => signedToken({ kind: "session", rnw: 1 }, label);
const original = renewableToken("sample-original-signature");
const renewed = renewableToken("sample-renewed-signature");
const pairingToken = "sample-pairing-token";
let h: Awaited<ReturnType<typeof authHarness>>;

beforeEach(async () => {
  h = await authHarness();
});
afterEach(async () => {
  await h.close();
});

async function pair(token = original, seconds = 0) {
  h.server.routes.route("POST /oauth/token", () => issued(token, seconds));
  const pairing = await h.invoke([
    "auth",
    "pair",
    `${h.server.httpUrl}/pair#token=${pairingToken}`,
    "--renewable",
  ]);
  expect(pairing.code).toBe(0);
  return pairing;
}

function issued(accessToken: string, seconds: number) {
  return {
    status: 200,
    body: {
      access_token: accessToken,
      issued_token_type: "urn:ietf:params:oauth:token-type:access_token",
      token_type: "DPoP",
      expires_in: seconds,
      scope: "orchestration:read",
    },
  };
}

function requireRenewedCredential() {
  h.server.routes.route("GET /api/auth/session", (request) => ({
    status: 200,
    body: {
      auth,
      authenticated:
        request.headers["authorization"] === `DPoP ${renewed}` && Boolean(request.headers["dpop"]),
      expiresAt: expiry,
    },
  }));
}

function gate() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

it.each([0, 30])(
  "renews a proof-bound profile with %i seconds left and uses the saved renewal on later invocations",
  async (seconds) => {
    const pairing = await pair(original, seconds);
    const config = await NodeFSP.readFile(NodePath.join(h.directory, "config.json"), "utf8");
    const profile = await h.profiles.getCurrent();
    const store = (await h.profiles.resolveProfile(profile!.name)).credentials;
    const first = await store.load();
    expect(first).toMatchObject({ accessToken: original, dpopKey: { kty: "EC" } });
    h.server.routes.route("POST /oauth/token", (request) => {
      expect(request.body).toMatchObject({
        subject_token: original,
        subject_token_type: "urn:ietf:params:oauth:token-type:access_token",
      });
      const proof = request.headers["dpop"];
      expect(proof).toBeTruthy();
      const header = JSON.parse(Buffer.from(proof!.split(".")[0]!, "base64url").toString("utf8"));
      expect(header.jwk).toMatchObject({ x: first.dpopKey!.x, y: first.dpopKey!.y });
      expect(header.jwk).not.toHaveProperty("d");
      return issued(renewed, 3600);
    });
    requireRenewedCredential();

    const next = await h.invoke(["auth", "status"]);
    const later = await h.invoke(["auth", "status"]);
    expect(next.code).toBe(0);
    expect(later.code).toBe(0);
    expect(next.result.data.effective.authenticated).toBe(true);
    expect(await store.load()).toMatchObject({
      accessToken: renewed,
      dpopKey: first.dpopKey,
    });
    const credentialDir = NodePath.join(h.directory, "credentials");
    const files = await NodeFSP.readdir(credentialDir);
    expect(files).toHaveLength(1);
    expect((await NodeFSP.stat(NodePath.join(credentialDir, files[0]!))).mode & 0o777).toBe(0o600);
    expect(
      h.server.routes.requests.filter((request) => request.path === "/oauth/token"),
    ).toHaveLength(2);
    const output =
      config + [pairing, next, later].map(({ stdout, stderr }) => stdout + stderr).join("");
    for (const secret of [pairingToken, original, renewed, first.dpopKey!.d]) {
      expect(output).not.toContain(secret);
    }
  },
);

it.each(["expired_credential", "invalid_credential"])(
  "asks the user to re-pair after renewal is denied with %s and attempts only once",
  async (reason) => {
    await pair();
    h.server.routes.route("POST /oauth/token", () => ({
      status: 401,
      body: { reason, access_token: original, detail: pairingToken },
    }));
    const status = await h.invoke(["auth", "status"]);
    expect(status.code).toBe(9);
    expect(status.result.error).toMatchObject({
      code: "auth_invalid",
      message: expect.stringContaining("t3c auth pair --renewable"),
    });
    expect(
      h.server.routes.requests.filter((request) => request.path === "/oauth/token"),
    ).toHaveLength(2);
    expect(status.stdout + status.stderr).not.toContain(original);
    expect(status.stdout + status.stderr).not.toContain(pairingToken);
  },
);

it.each([{ kind: "session" }, { kind: "other", rnw: 1 }])(
  "skips renewal for a proof-bound token with claims %j",
  async (claims) => {
    const token = signedToken(claims, "sample-nonrenewable-signature");
    await pair(token);
    const status = await h.invoke(["auth", "status"]);
    expect(status.code).toBe(0);
    expect(
      h.server.routes.requests.filter((request) => request.path === "/oauth/token"),
    ).toHaveLength(1);
    const session = h.server.routes.requests.find(
      (request) => request.path === "/api/auth/session",
    );
    expect(session?.headers["authorization"]).toBe(`DPoP ${token}`);
  },
);

it.each([false, true])(
  "keeps the server's bearer credential with --renewable %s",
  async (renew) => {
    const result = await h.invoke([
      "auth",
      "pair",
      `${h.server.httpUrl}/pair#token=${pairingToken}`,
      ...(renew ? ["--renewable"] : []),
    ]);
    expect(result.code).toBe(0);
    const resolved = await h.profiles.resolve();
    const stored = await resolved.credentials.load();
    expect(stored.accessToken).toBe("paired-token");
    expect(stored.dpopKey).toBeUndefined();
    expect(Boolean(h.server.routes.requests[0]?.headers["dpop"])).toBe(renew);
    expect((await h.invoke(["auth", "status"])).code).toBe(0);
  },
);

it("uses credential overrides as supplied on an authenticated project command", async () => {
  await pair();
  const profile = (await h.profiles.resolve()).credentials;
  const stored = await profile.load();
  const path = NodePath.join(h.directory, "override.json");
  await fileCredentialStore(path).save(stored);
  const originalFile = await NodeFSP.readFile(path, "utf8");
  h.server.routes.route("GET /api/orchestration/shell", () => ({
    status: 200,
    body: { schemaVersion: 1, snapshotSequence: 1, projects: [], threads: [], archivedThreads: [] },
  }));
  expect((await h.invoke(["project", "list", "--credentials", path])).code).toBe(0);
  vi.stubEnv("T3_TOKEN", "sample-bearer-override");
  expect((await h.invoke(["project", "list"])).code).toBe(0);
  const requests = h.server.routes.requests;
  expect(requests.filter((request) => request.path === "/oauth/token")).toHaveLength(1);
  expect(
    requests
      .filter((request) => request.path === "/api/orchestration/shell")
      .map((request) => request.headers["authorization"]),
  ).toEqual([`DPoP ${original}`, "Bearer sample-bearer-override"]);
  expect(await NodeFSP.readFile(path, "utf8")).toBe(originalFile);
  expect(await profile.load()).toEqual(stored);

  await h.profiles.logout();
  vi.stubEnv("T3_TOKEN", "");
  const status = await h.invoke([
    "auth",
    "status",
    "--server",
    h.server.httpUrl,
    "--credentials",
    path,
  ]);
  expect(status.code).toBe(0);
  expect(requests.filter((request) => request.path === "/oauth/token")).toHaveLength(1);
  expect(await NodeFSP.readFile(path, "utf8")).toBe(originalFile);
});

it("gives re-pair instructions when a rejected WebSocket ticket prevents connection", async () => {
  await h.register();
  h.server.routes.route("POST /api/auth/websocket-ticket", () => ({
    status: 401,
    body: { reason: "invalid_credential", token: "sample-private-token" },
  }));
  const client = T3Client.create(await h.profiles.resolve());
  try {
    const error: unknown = await client.connect().catch((cause: unknown) => cause);
    expect(error).toMatchObject({ code: "connection", cause: { code: "auth_invalid" } });
    expect(exitCodeFor(error)).toBe(9);
    const failure = failureFor(error);
    expect(failure).toMatchObject({
      code: "auth_invalid",
      message: expect.stringContaining("t3c auth pair"),
    });
    expect(failure.message).not.toContain("sample-private-token");
  } finally {
    await client.close();
  }
});

it("keeps the saved credential when two CLI invocations renew the same profile", async () => {
  await pair();
  requireRenewedCredential();
  let requests = 0;
  const firstRequest = gate();
  const secondRequest = gate();
  const firstReply = gate();
  const secondReply = gate();
  h.server.routes.route("POST /oauth/token", async () => {
    if (++requests === 1) {
      firstRequest.resolve();
      await firstReply.promise;
      return issued(renewed, 3600);
    }
    secondRequest.resolve();
    await secondReply.promise;
    return issued(renewableToken("late-renewal-signature"), 3600);
  });
  const first = h.invoke(["auth", "status"]);
  await firstRequest.promise;
  const second = h.invoke(["auth", "status"]);
  await secondRequest.promise;
  firstReply.resolve();
  const firstStatus = await first;
  secondReply.resolve();
  const secondStatus = await second;
  expect([firstStatus.code, secondStatus.code]).toEqual([0, 0]);
  expect((await (await h.profiles.resolve()).credentials.load()).accessToken).toBe(renewed);
  expect((await h.invoke(["auth", "status"])).code).toBe(0);
  expect(requests).toBe(2);
});
