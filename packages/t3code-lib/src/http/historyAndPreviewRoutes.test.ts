// ---
// relationships:
//   verifies: library-wire
// ---
import { expect, it } from "vite-plus/test";
import { makeProjection } from "../../test/support/threadFixtures.ts";
import { T3PreconditionError } from "../errors.ts";
import type { AuthGrantedScope } from "../schemas/auth.ts";
import { threadId } from "../schemas/common.ts";
import { HttpTransport } from "../transport/http.ts";
import { HttpRouteClient } from "./client.ts";
import { httpRoutes } from "./registry.ts";

function setup(answer: () => Response, scopes?: AuthGrantedScope[]) {
  const requests: Request[] = [];
  const http = new HttpTransport({
    baseUrl: "https://host.invalid",
    fetch: async (input, init) => {
      requests.push(new Request(input, init));
      return answer();
    },
    getAccessToken: async () => "sample-session",
  });
  return { requests, routes: new HttpRouteClient(http, httpRoutes, { getScopes: () => scopes }) };
}

const id = threadId("sample-thread");

it("opts into history gaps on bounded reads and decodes the separate cursor", async () => {
  const snapshot = {
    snapshotSequence: 3,
    projection: makeProjection(),
    historyCursor: "older-page",
    historyGapCursor: "gap-page",
    hasMoreHistory: true,
    latestLocalTurnOrdinal: 1,
  };
  const { requests, routes } = setup(() => Response.json(snapshot), ["orchestration:read"]);
  const input = { params: { threadId: id }, query: { historyGap: "1" } } as const;
  await expect(routes.call("orchestration.threadBoundedSnapshot", input)).resolves.toMatchObject({
    historyCursor: "older-page",
    historyGapCursor: "gap-page",
  });
  await expect(
    routes.call("orchestration.threadBoundedSnapshotConditional", input),
  ).resolves.toMatchObject({ status: 200, body: { historyGapCursor: "gap-page" } });
  expect(requests.map(({ url }) => new URL(url).search)).toEqual([
    "?historyGap=1",
    "?historyGap=1",
  ]);
  expect(requests[0]?.headers.get("x-t3-orchestration-protocol")).toBe("2");
});

it("uses the owner's bearer and decodes a direct linked-stream cache hit", async () => {
  const { requests, routes } = setup(
    () =>
      new Response('data: {"kind":"synchronized"}\n\n', {
        headers: { "content-type": "text/event-stream" },
      }),
  );
  const query = {
    thread: id,
    ifSnapshotMatches: "a".repeat(64),
    textDeltas: "1",
    compactItemBodies: "1",
  } as const;
  const stream = routes.stream("peerLinks.threadStream", {
    headers: { authorization: "Bearer sample-link" },
    query,
  });
  try {
    await expect(stream.next()).resolves.toMatchObject({
      value: { kind: "item", value: { kind: "synchronized" } },
    });
  } finally {
    await stream.return(undefined);
  }
  expect(Object.fromEntries(new URL(requests[0]?.url ?? "").searchParams)).toEqual(query);
  expect(requests[0]?.headers.get("authorization")).toBe("Bearer sample-link");
  expect(requests[0]?.headers.get("origin")).toBeNull();
});

it.each(["app", "system"])("opens an HTTP(S) link and decodes the %s target", async (target) => {
  const { requests, routes } = setup(() => Response.json({ target }), ["preview:operate"]);
  const body = { threadId: id, url: "https://sample.invalid/page" };
  await expect(routes.call("preview.open", { body })).resolves.toEqual({ target });
  const request = requests[0];
  expect(request?.url).toBe("https://host.invalid/api/preview/open");
  expect(request?.method).toBe("POST");
  expect(request?.headers.get("authorization")).toBe("Bearer sample-session");
  expect(await request?.json()).toEqual(body);
  await expect(
    routes.call("preview.open", { body: { ...body, url: "file:///sample.txt" } }),
  ).rejects.toBeInstanceOf(T3PreconditionError);
  expect(requests).toHaveLength(1);
});

it("checks preview:operate and preserves the server's typed open failure", async () => {
  const failure = {
    _tag: "EnvironmentInternalError",
    code: "internal_error",
    reason: "preview_open_failed",
    traceId: "sample-trace",
  };
  const answer = () => Response.json(failure, { status: 500 });
  const reader = setup(answer, ["orchestration:read"]);
  const operator = setup(answer, ["preview:operate"]);
  const body = { threadId: id, url: "https://sample.invalid" };
  await expect(reader.routes.call("preview.open", { body })).rejects.toMatchObject({
    code: "insufficient_scope",
    requiredScope: "preview:operate",
  });
  expect(reader.requests).toEqual([]);
  await expect(operator.routes.call("preview.open", { body })).rejects.toMatchObject({
    status: 500,
    reason: "preview_open_failed",
    body: failure,
  });
});
