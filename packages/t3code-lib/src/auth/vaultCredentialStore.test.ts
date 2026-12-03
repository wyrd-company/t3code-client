// ---
// relationships:
//   verifies: library-auth
// ---
import * as NodeFSP from "node:fs/promises";
import * as NodeHTTP from "node:http";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import * as NodeUtil from "node:util";
import { expect, it, vi } from "vite-plus/test";
import type { StoredCredentials } from "./credentialStore.ts";
import { generateDpopKey } from "./dpop.ts";
import { vaultCredentialSource } from "./vaultCredentialStore.ts";

async function withSocket(
  respond: (request: NodeHTTP.IncomingMessage, response: NodeHTTP.ServerResponse) => void,
  run: (address: string) => Promise<void>,
) {
  const directory = await NodeFSP.mkdtemp(NodePath.join(NodeOS.tmpdir(), "t3c-kv-"));
  const socket = NodePath.join(directory, "bao.sock");
  const server = NodeHTTP.createServer(respond);
  try {
    const listening = new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(socket, resolve);
    });
    await listening;
    await run(`unix://${socket}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await NodeFSP.rm(directory, { recursive: true, force: true });
  }
}

const origin = "https://server.example";
const credentials: StoredCredentials = {
  accessToken: "sample-access-token",
  scopes: ["orchestration:read", "newer:scope"],
  expiresAt: "2030-01-01T00:00:00.000Z",
  sessionMethod: "dpop-access-token",
  dpopKey: generateDpopKey(),
};

it("uses origin-form KV v2 requests and isolates profiles, retaining their complete records", async () => {
  const data = new Map<string, unknown>();
  const requests: { method?: string | undefined; url?: string | undefined; token: unknown }[] = [];
  await withSocket(
    (request, response) => {
      requests.push({
        method: request.method,
        url: request.url,
        token: request.headers["x-vault-token"],
      });
      const key = request.url!.split("/").at(-1)!;
      if (request.method === "POST") {
        let body = "";
        request.setEncoding("utf8").on("data", (chunk: string) => {
          body += chunk;
        });
        request.on("end", () => {
          data.set(key, (JSON.parse(body) as { data: unknown }).data);
          response.end(JSON.stringify({ data: { version: 1 } }));
        });
      } else if (request.method === "DELETE") {
        data.delete(key);
        response.writeHead(204).end();
      } else if (data.has(key)) {
        response.end(JSON.stringify({ data: { data: data.get(key), metadata: { version: 1 } } }));
      } else response.writeHead(404).end('{"errors":[]}');
    },
    async (address) => {
      const token = vi.fn(() => "sample-vault-token");
      const source = vaultCredentialSource({
        address,
        mount: "isolated/kv",
        path: "sample/credentials",
        caFile: "/does/not/exist.pem",
        token,
      });
      const name = "../../sample?#";
      const profile = await source({ name, url: origin }, "");
      const other = await source({ name: "other", url: origin }, "");
      expect(await profile.load()).toEqual({});
      await profile.save(credentials);
      await other.save({ accessToken: "sample-other" });
      expect(await profile.load()).toEqual(credentials);
      expect(await other.load()).toEqual({ accessToken: "sample-other" });
      const changed = await source({ name, url: "https://another.example" }, "");
      await expect(changed.load()).rejects.toThrow("belongs to another server");
      await profile.clear();
      await profile.clear();
      expect(await profile.load()).toEqual({});
      expect(await other.load()).toEqual({ accessToken: "sample-other" });
      expect(data.size).toBe(1);
      expect(token).toHaveBeenCalledTimes(requests.length);
      for (const request of requests) {
        const namespace = request.method === "DELETE" ? "metadata" : "data";
        expect(request.url).toMatch(
          new RegExp(`^/v1/isolated/kv/${namespace}/sample/credentials/[a-f0-9]{64}$`),
        );
        expect(request.token).toEqual("sample-vault-token");
      }
    },
  );
});

it("treats KV v2 soft-deletion as absence and rejects other failures with safe diagnostics", async () => {
  const sentinel = "sample-secret-from-untrusted-response";
  let status = 404;
  let body = JSON.stringify({
    data: { data: null, metadata: { version: 3, destroyed: false, deletion_time: "2030-01-01" } },
  });
  await withSocket(
    (_request, response) => response.writeHead(status).end(body),
    async (address) => {
      const store = await vaultCredentialSource({ address })({ name: "name", url: origin }, "");
      expect(await store.load()).toEqual({});
      for (const [code, reply] of [
        [404, { errors: [sentinel] }],
        [403, { errors: [sentinel] }],
        [307, { errors: [sentinel] }],
        [
          200,
          { data: { data: { server: origin, credentials: [sentinel] }, metadata: { version: 1 } } },
        ],
      ] as const) {
        status = code;
        body = JSON.stringify(reply);
        const failure: unknown = await store.load().catch((error: unknown) => error);
        expect(failure).toMatchObject({
          code: "storage",
          message: expect.stringContaining("OpenBao/Vault"),
        });
        expect(NodeUtil.inspect(failure)).not.toContain(sentinel);
      }
      status = 204;
      await expect(store.save(credentials)).rejects.toThrow("credential write failed");
      status = 403;
      await expect(store.clear()).rejects.toThrow("HTTP 403");
    },
  );
});

it("saves a renewal with KV compare-and-set and preserves a concurrent write", async () => {
  const first = { ...credentials, accessToken: "first-renewal" };
  const second = { ...credentials, accessToken: "second-renewal" };
  let version = 1;
  let stored = credentials;
  let replaceBeforeWrite = false;
  const attemptedVersions: number[] = [];
  await withSocket(
    (request, response) => {
      if (request.method === "GET") {
        response.end(
          JSON.stringify({
            data: { data: { server: origin, credentials: stored }, metadata: { version } },
          }),
        );
        return;
      }
      let body = "";
      request.setEncoding("utf8").on("data", (chunk: string) => (body += chunk));
      request.on("end", () => {
        const { options, data } = JSON.parse(body) as {
          options: { cas: number };
          data: { credentials: StoredCredentials };
        };
        attemptedVersions.push(options.cas);
        if (replaceBeforeWrite) {
          ++version;
          stored = { accessToken: "concurrent-pair" };
        }
        if (options.cas !== version) {
          response.writeHead(400).end();
          return;
        }
        stored = data.credentials;
        response.end(JSON.stringify({ data: { version: ++version } }));
      });
    },
    async (address) => {
      const store = await vaultCredentialSource({ address })({ name: "name", url: origin }, "");
      await expect(store.saveRenewal!(credentials, first)).resolves.toBe(true);
      await expect(store.saveRenewal!(credentials, second)).resolves.toBe(false);
      replaceBeforeWrite = true;
      await expect(store.saveRenewal!(first, second)).resolves.toBe(false);
      await expect(store.load()).resolves.toEqual({ accessToken: "concurrent-pair" });
      expect(attemptedVersions).toEqual([1, 2]);
    },
  );
});

it("rejects ambiguous endpoints and reports socket and token source errors as storage failures", async () => {
  for (const address of [
    "http://vault.example",
    "unix://",
    "https://user:secret@vault.example",
    "https://vault.example?secret",
  ]) {
    expect(() => vaultCredentialSource({ address })).toThrow("Vault address must be HTTPS");
  }
  expect(() =>
    vaultCredentialSource({ address: "https://vault.example", path: "sample/../other" }),
  ).toThrow("Vault path");
  const address = "unix:///nonexistent/sample/test.sock";
  const store = await vaultCredentialSource({ address })({ name: "name", url: origin }, "");
  await expect(store.load()).rejects.toThrow("connectivity and TLS");
  const tokenFailure = await vaultCredentialSource({
    address,
    token: () => {
      throw new Error("sample-token-secret");
    },
  })({ name: "name", url: origin }, "");
  await expect(tokenFailure.load()).rejects.toThrow("token source");
  const error: unknown = await tokenFailure.load().catch((failure: unknown) => failure);
  expect(NodeUtil.inspect(error)).not.toContain("sample-token-secret");
});
