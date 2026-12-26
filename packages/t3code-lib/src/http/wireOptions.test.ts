import { expect, it, vi } from "vite-plus/test";
import { T3HttpError, T3PreconditionError } from "../errors.ts";
import type { AuthEnvironmentScope } from "../schemas/auth.ts";
import { HttpTransport } from "../transport/http.ts";
import { HttpRouteClient } from "./client.ts";
import { httpRoutes } from "./registry.ts";
import { RelayAgentActivityPublishRateLimitedError } from "../schemas/relay.ts";
import {
  RelayHostRequestError,
  RelayHostRequestCreateProofPayload,
} from "../schemas/relayHostRequests.ts";
import { EnvironmentId, threadId } from "../schemas/common.ts";

function setup(answer: () => Response, scopes?: AuthEnvironmentScope[]) {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => answer());
  const http = new HttpTransport({
    baseUrl: "https://example.invalid",
    getAccessToken: async () => "environment-token",
    fetch,
  });
  return { fetch, routes: new HttpRouteClient(http, httpRoutes, { getScopes: () => scopes }) };
}

it("preserves conditional status, range and validators without attaching an environment token", async () => {
  const etag = 'W/"sample"';
  const { fetch, routes } = setup(() => new Response(null, { status: 304, headers: { etag } }));
  const params = { token: "sample.signature", path: "example.txt" };
  const answer = await routes.call("assets.readConditional", {
    params,
    headers: { "if-none-match": etag, range: "bytes=0-3" },
  });
  expect(answer).toMatchObject({ status: 304, body: undefined });
  expect(answer.headers.get("etag")).toBe(etag);
  const request = new Request(...fetch.mock.calls[0]!);
  expect(request.headers.get("if-none-match")).toBe(etag);
  expect(request.headers.get("range")).toBe("bytes=0-3");
  expect(request.headers.has("authorization")).toBe(false);
  await routes.call("assets.head", { params });
  expect(fetch.mock.calls[1]?.[1]?.method).toBe("HEAD");
});

it("sets the signed HTML selection flag only on opted-in reads", async () => {
  const { fetch, routes } = setup(() => new Response(null, { status: 200 }));
  const params = { token: "sample.signature", path: "sample.html" };
  const query = { "t3-selection": "" } as const;
  await routes.call("assets.read", { params });
  await routes.call("assets.read", { params, query });
  await routes.call("assets.readConditional", { params, query });
  await routes.call("assets.head", { params, query });
  const requests = fetch.mock.calls.map((args) => new Request(...args));
  expect(requests.map((request) => new URL(request.url).search)).toEqual([
    "",
    "?t3-selection=",
    "?t3-selection=",
    "?t3-selection=",
  ]);
  expect(requests.map((request) => request.headers.has("authorization"))).toEqual([
    false,
    false,
    false,
    false,
  ]);
});

it("opens synthesis audio before its response body finishes", async () => {
  const readable = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array([1, 2]));
    },
  });
  const { fetch, routes } = setup(
    () => new Response(readable, { headers: { "content-type": "audio/mpeg" } }),
  );
  const answer = await routes.call("voice.synthesisAudio", {
    query: { token: "sample-playback", at: 1.5 },
  });
  expect(answer.contentType).toBe("audio/mpeg");
  const reader = answer.body.getReader();
  try {
    expect(await reader.read()).toEqual({ done: false, value: new Uint8Array([1, 2]) });
    const request = new Request(...fetch.mock.calls[0]!);
    expect(new URL(request.url).searchParams.get("at")).toBe("1.5");
    expect(request.headers.has("authorization")).toBe(false);
  } finally {
    await reader.cancel();
  }
});

it("validates synthesis and OpenRouter inputs and scopes before requesting them", async () => {
  const { fetch, routes } = setup(() => Response.json({}), ["settings:write"]);
  await expect(
    routes.call("voice.linkSynthesisModels", { body: { path: "/sample/model" } }),
  ).rejects.toMatchObject({ requiredScope: "filesystem:read" });
  await expect(
    routes.call("voice.synthesisModels", { params: { provider: "local" } }),
  ).rejects.toMatchObject({ requiredScope: "orchestration:operate" });
  await expect(
    routes.call("voice.finishOpenRouterSignIn", { body: { state: "", code: "sample" } }),
  ).rejects.toBeInstanceOf(T3PreconditionError);
  expect(fetch).not.toHaveBeenCalled();
});

it("validates relay metadata and retains typed conflicts and rate-limit responses", async () => {
  const env = EnvironmentId.parse("sample-environment");
  expect(
    RelayHostRequestCreateProofPayload.safeParse({
      iss: "sample",
      aud: "sample",
      sub: "sample",
      jti: "sample",
      iat: 1,
      exp: 2,
      environmentId: env,
      environmentPublicKey: "sample",
      action: "create",
      address: "sample@example.invalid",
      managedTunnelsEnabled: false,
      reported: { hostName: "sample", platform: "linux", arch: "x64", version: "0.1.15" },
    }).success,
  ).toBe(true);
  expect(
    RelayHostRequestError.safeParse({
      _tag: "RelayHostRequestConflictError",
      code: "host_request_conflict",
      status: "approved",
      traceId: "sample",
    }).success,
  ).toBe(true);
  const limited = {
    _tag: "RelayAgentActivityPublishRateLimitedError",
    code: "agent_activity_publish_rate_limited",
    retryAfterSeconds: 20,
    traceId: "sample",
  };
  const { fetch, routes } = setup(() =>
    Response.json(limited, { status: 429, headers: { "retry-after": "20" } }),
  );
  const error = await routes
    .call("relay.publishAgentActivity", {
      params: { environmentId: env, threadId: threadId("sample-thread") },
      headers: { authorization: "Bearer relay-token" },
      body: { state: null, proof: "sample-proof" },
    })
    .catch((failure: unknown) => failure);
  expect(error).toBeInstanceOf(T3HttpError);
  if (!(error instanceof T3HttpError)) throw new Error("Expected a relay HTTP error");
  expect(RelayAgentActivityPublishRateLimitedError.parse(error.body)).toEqual(limited);
  expect(error.retryAfter).toBe("20");
  const request = new Request(...fetch.mock.calls[0]!);
  expect(request.headers.get("authorization")).toBe("Bearer relay-token");
  expect(await request.json()).toEqual({ state: null, proof: "sample-proof" });
});
