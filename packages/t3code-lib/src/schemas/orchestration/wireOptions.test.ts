import { expect, it } from "vite-plus/test";
import { makeProjection } from "../../../test/support/threadFixtures.ts";
import { OrchestrationV2ShellStreamItem } from "./shell.ts";
import { OrchestrationV2ShellHttpSnapshot } from "./shellHttp.ts";
import { OrchestrationV2ThreadHistoryWirePage } from "./projection.ts";
import {
  OrchestrationV2GetThreadProjectionInput,
  OrchestrationV2ThreadStreamItem,
  OrchestrationV2SubscribeThreadInput,
} from "./stream.ts";

const time = "2030-01-02T03:04:05.000Z";

it("restores compact shell rows and preserves the original wire frame", () => {
  const frame = {
    compactShell: true,
    ids: ["sample-thread", "sample-project", "sample-provider", "sample-model"],
    schemaVersion: 2,
    snapshotSequence: 7,
    threads: [
      {
        id: 0,
        projectId: 1,
        title: "Sample",
        modelSelection: { instanceId: 2, model: 3 },
        createdAt: time,
      },
    ],
  };
  const decoded = OrchestrationV2ShellHttpSnapshot.parse(frame);
  expect(decoded).toMatchObject({ projects: [], archivedThreads: [] });
  expect(decoded.threads[0]).toMatchObject({
    id: "sample-thread",
    projectId: "sample-project",
    title: "Sample",
    providerInstanceId: "sample-provider",
    modelSelection: { instanceId: "sample-provider", model: "sample-model" },
    lineage: { rootThreadId: "sample-thread", parentThreadId: null, relationshipToParent: null },
    createdAt: time,
    updatedAt: time,
    branch: null,
    status: "idle",
    itemCount: 0,
    visibleItemCount: 0,
  });
  expect(frame.threads[0]?.id).toBe(0);
  expect(OrchestrationV2ShellHttpSnapshot.safeParse({ ...frame, ids: ["sample"] }).success).toBe(
    false,
  );
  expect(
    OrchestrationV2ShellHttpSnapshot.safeParse({ ...frame, compactShell: false }).success,
  ).toBe(false);
});

it("keeps sparse shell changes sparse and checks sequence cursors", () => {
  const patch = {
    kind: "thread.patched",
    sequence: 9,
    location: "active",
    threadId: "sample",
    patch: { title: "Renamed" },
  };
  expect(OrchestrationV2ShellStreamItem.parse(patch)).toEqual(patch);
  expect(OrchestrationV2ShellStreamItem.parse({ kind: "cursor", sequence: 9 })).toEqual({
    kind: "cursor",
    sequence: 9,
  });
  expect(OrchestrationV2ShellStreamItem.safeParse({ ...patch, patch: { title: 9 } }).success).toBe(
    false,
  );
});

it("normalizes thread ID tables and types deferred history and incremental text", () => {
  const projection = makeProjection();
  const frame = {
    kind: "snapshot",
    snapshotSequence: 7,
    ids: [projection.thread.id, projection.thread.projectId],
    projection: { ...projection, thread: { ...projection.thread, id: 0, projectId: 1 } },
  };
  expect(OrchestrationV2ThreadStreamItem.parse(frame)).toMatchObject({ projection });
  expect(OrchestrationV2ThreadStreamItem.safeParse({ ...frame, ids: [] }).success).toBe(false);
  const deferred = {
    snapshotSequence: 8,
    items: [],
    nextCursor: null,
    hasMoreHistory: false,
    deferredTurn: true,
    messages: [],
  };
  expect(OrchestrationV2ThreadHistoryWirePage.parse({ ...deferred, ids: [] })).toEqual(deferred);
  const delta = {
    kind: "text-delta",
    sequence: 9,
    id: "sample",
    offset: 0,
    chunk: "Sample",
    occurredAt: time,
  };
  for (const target of ["message", "turn-item", "plan"]) {
    expect(OrchestrationV2ThreadStreamItem.parse({ ...delta, target })).toEqual({
      ...delta,
      target,
    });
  }
  expect(
    OrchestrationV2ThreadStreamItem.safeParse({ ...delta, target: "message", offset: -1 }).success,
  ).toBe(false);
  const request = {
    threadId: "sample",
    fields: ["subagents", "checkpoints"],
    subagentId: "sample-agent",
    omitCheckpointFiles: true,
    acceptPrunedOffWindowMessages: true,
  };
  expect(OrchestrationV2GetThreadProjectionInput.parse(request)).toEqual(request);
  expect(
    OrchestrationV2GetThreadProjectionInput.safeParse({ ...request, fields: ["unknown"] }).success,
  ).toBe(false);
  const subscription = {
    threadId: "sample",
    acceptDeferredTurns: true,
    acceptTextDeltas: true,
    acceptCompactItemBodies: true,
    acceptPrunedOffWindowMessages: true,
  };
  expect(OrchestrationV2SubscribeThreadInput.parse(subscription)).toEqual(subscription);
});
