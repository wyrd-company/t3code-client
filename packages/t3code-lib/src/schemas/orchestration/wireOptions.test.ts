import { expect, it } from "vite-plus/test";
import { ids, items, makeProjection, makeTurnItem } from "../../../test/support/threadFixtures.ts";
import { OrchestrationV2ArchivedShellSnapshot, OrchestrationV2ShellStreamItem } from "./shell.ts";
import { OrchestrationV2ShellHttpSnapshot } from "./shellHttp.ts";
import {
  OrchestrationV2OlderSettledThreadsPage,
  OrchestrationV2ThreadFamily,
} from "./shellOmittedRows.ts";
import {
  OrchestrationV2ThreadBoundedSnapshot,
  OrchestrationV2ThreadHistoryWirePage,
} from "./projection.ts";
import {
  OrchestrationV2GetThreadProjectionInput,
  OrchestrationV2ThreadStreamItem,
  OrchestrationV2SubscribeThreadInput,
} from "./stream.ts";

const time = "2030-01-02T03:04:05.000Z";

it("expands compact thread.updated rows on the shell stream", () => {
  const thread = {
    id: "sample-thread",
    projectId: "sample-project",
    title: "Sample thread",
    modelSelection: { instanceId: "sample-provider", model: "sample-model" },
    createdAt: time,
    settledAt: "2030-01-03T03:04:05.000Z",
    itemCount: 3,
  };
  const frame = { compactShell: true, kind: "thread.updated", sequence: 7, location: "active" };
  expect(OrchestrationV2ShellStreamItem.parse({ ...frame, thread })).toMatchObject({
    thread: {
      ...thread,
      branch: null,
      status: "idle",
      providerInstanceId: "sample-provider",
      visibleItemCount: 3,
      updatedAt: thread.settledAt,
      lineage: { rootThreadId: thread.id, parentThreadId: null, relationshipToParent: null },
    },
  });
});

it("keeps a compact thread row with a future group icon", () => {
  const group = { id: "sample-group", name: "Sample group" };
  const thread = {
    id: "sample-thread",
    projectId: "sample-project",
    title: "Sample thread",
    modelSelection: { instanceId: "sample-provider", model: "sample-model" },
    createdAt: time,
    group: { ...group, icon: { kind: "sample-future-icon" } },
  };
  const frame = {
    compactShell: true,
    kind: "thread.updated",
    sequence: 7,
    location: "active",
    thread,
  };
  expect(OrchestrationV2ShellStreamItem.parse(frame)).toMatchObject({
    thread: { id: thread.id, group: { ...group, icon: null } },
  });
});

it("expands compact project.updated rows on the shell stream", () => {
  const project = {
    id: "sample-project",
    title: "Sample project",
    workspaceRoot: "/srv/sample",
    createdAt: time,
  };
  expect(
    OrchestrationV2ShellStreamItem.parse({
      kind: "project.updated",
      compactShell: true,
      sequence: 7,
      project,
    }),
  ).toEqual({
    kind: "project.updated",
    sequence: 7,
    project: { ...project, defaultModelSelection: null, scripts: [], updatedAt: time },
  });
});

it("resolves the shell stream snapshot ID table from the enclosing frame", () => {
  const project = { id: 0, title: "Sample project", workspaceRoot: 1, createdAt: time };
  expect(
    OrchestrationV2ShellStreamItem.parse({
      kind: "snapshot",
      compactShell: true,
      ids: ["sample-project", "/srv/sample"],
      snapshot: { schemaVersion: 2, snapshotSequence: 7, projects: [project] },
    }),
  ).toEqual({
    kind: "snapshot",
    snapshot: {
      schemaVersion: 2,
      snapshotSequence: 7,
      threads: [],
      archivedThreads: [],
      projects: [
        {
          ...project,
          id: "sample-project",
          workspaceRoot: "/srv/sample",
          defaultModelSelection: null,
          scripts: [],
          updatedAt: time,
        },
      ],
    },
  });
});

it("fills only the arrays defined by each compact shell reply", () => {
  const frame = { compactShell: true, snapshotSequence: 7 };
  expect(OrchestrationV2ThreadFamily.parse(frame)).toEqual({ snapshotSequence: 7, threads: [] });
  expect(OrchestrationV2OlderSettledThreadsPage.parse(frame)).toEqual({
    snapshotSequence: 7,
    threads: [],
    counts: [],
  });
  expect(OrchestrationV2ArchivedShellSnapshot.parse({ ...frame, schemaVersion: 2 })).toEqual({
    schemaVersion: 2,
    snapshotSequence: 7,
    projects: [],
    threads: [],
  });
});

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

it("expands nested item IDs and ID lists in compact thread history and bounded snapshots", () => {
  const idTable = [ids.itemId, ids.messageId, "sample-provider-thread", "sample-next-thread"];
  const row = { visibility: "local", sourceThreadId: ids.threadId };
  const message = items.assistantMessage("Sample message", false, { id: 0, messageId: 1 });
  const handoff = makeTurnItem("handoff", {
    id: "sample-handoff-item",
    contextHandoffId: "sample-handoff",
    fromProviderThreadIds: [2, 3],
    toProviderThreadId: 3,
    fromProviderInstanceIds: ["sample-provider"],
    toProviderInstanceId: "sample-provider",
    strategy: "full_thread_summary",
  });
  const rows = [
    { ...row, position: 0, sourceItemId: 0, item: message },
    { ...row, position: 1, sourceItemId: "sample-handoff-item", item: handoff },
  ];
  const expected = [
    {
      ...rows[0],
      sourceItemId: ids.itemId,
      item: { ...message, id: ids.itemId, messageId: ids.messageId },
    },
    {
      ...rows[1],
      item: {
        ...handoff,
        fromProviderThreadIds: ["sample-provider-thread", "sample-next-thread"],
        toProviderThreadId: "sample-next-thread",
      },
    },
  ];
  const page = {
    ids: idTable,
    snapshotSequence: 7,
    items: rows,
    nextCursor: null,
    hasMoreHistory: false,
  };
  expect(OrchestrationV2ThreadHistoryWirePage.parse(page).items).toMatchObject(expected);
  const snapshot = {
    ids: idTable,
    snapshotSequence: 7,
    historyCursor: null,
    hasMoreHistory: false,
    latestLocalTurnOrdinal: null,
    projection: { ...makeProjection(), visibleTurnItems: rows },
  };
  expect(
    OrchestrationV2ThreadBoundedSnapshot.parse(snapshot).projection.visibleTurnItems,
  ).toMatchObject(expected);
  const badRow = { ...rows[0], item: { ...message, messageId: idTable.length } };
  expect(OrchestrationV2ThreadHistoryWirePage.safeParse({ ...page, items: [badRow] }).success).toBe(
    false,
  );
});
