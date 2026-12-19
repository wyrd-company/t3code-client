import { afterEach, beforeEach, expect, it } from "vite-plus/test";
import { FakeT3Server } from "../../test/support/fakeServer.ts";
import {
  makeProjection,
  makeShellSnapshot,
  makeShellThread,
  modelSelection as sampleModel,
} from "../../test/support/threadFixtures.ts";
import { T3Client, commandId, messageId, projectId, runId, schemas, threadId } from "../index.ts";

const group = { id: "sample-group", name: "Sample group" };
const modelSelection = schemas.orchestrationModel.ModelSelection.parse(sampleModel);
const id = threadId("sample-thread");
const stamp = { threadId: id, commandId: commandId("sample-command") };

let server: FakeT3Server;
let client: T3Client;
let commands: unknown[];

beforeEach(async () => {
  server = await FakeT3Server.start();
  server.routes.route("POST /api/auth/websocket-ticket", () => ({
    status: 200,
    body: { ticket: server.issueTicket(), expiresAt: "2030-01-01T00:00:00.000Z" },
  }));
  client = T3Client.create({
    baseUrl: server.httpUrl,
    accessToken: "sample-token",
    fetch: server.fetch,
  });
  commands = [];
  server.handle("orchestration.dispatchCommand", (payload) => {
    commands.push(payload);
    return { kind: "value", value: { sequence: commands.length } };
  });
});

afterEach(async () => {
  await client.close();
  await server.close();
});

it("keeps known group icons and omits unfamiliar received icons on every facade write", async () => {
  const shell = makeShellSnapshot({ threads: [makeShellThread({ id })] });
  server.routes.route("GET /api/orchestration/shell", () => ({
    status: 200,
    body: {
      ...shell,
      threads: shell.threads.map((row) => ({
        ...row,
        group: { ...group, icon: { kind: "sample-future" } },
      })),
    },
  }));
  const received = (await client.threads.get(id))?.group;
  expect(received).toEqual({ ...group, icon: null });
  if (!received) throw new Error("Expected the decoded group.");
  const known = { ...group, icon: { kind: "emoji", emoji: "🌙" } } as const;
  await client.threads.create({
    threadId: id,
    projectId: projectId("project-1"),
    title: "Sample",
    modelSelection,
    group: received,
  });
  await client.threads.setGroup(id, known, { expectedGroup: received });
  await client.threads.setGroup(id, received, { expectedGroup: known });
  expect(commands).toMatchObject([
    { type: "thread.create", group },
    { type: "thread.group.set", group: known, expectedGroup: group },
    { type: "thread.group.set", group, expectedGroup: known },
  ]);
  expect(commands[0]).toHaveProperty("group", group);
  expect(commands[1]).toHaveProperty("expectedGroup", group);
  expect(commands[2]).toHaveProperty("group", group);
  expect(schemas.orchestrationThread.ThreadGroupInput.safeParse(received).success).toBe(false);

  const workspace = {
    type: "worktree",
    plainProjectBaseRef: "sample-base",
    repositories: [{ path: "/sample/repository" }],
    discoveredOptional: true,
  } as const;
  server.handle("orchestration.launchThread", (payload) => {
    expect(payload).toHaveProperty("group", group);
    expect(payload).toHaveProperty("workspaceStrategy", workspace);
    return { kind: "value", value: { threadId: id, projection: makeProjection(), resumed: false } };
  });
  await expect(
    client.threads.launch({
      projectId: projectId("project-1"),
      title: "Sample",
      modelSelection,
      group: received,
      workspace: { ...workspace, repositories: [...workspace.repositories] },
    }),
  ).resolves.toMatchObject({ threadId: id });
  expect(
    schemas.scheduledTask.ScheduledTaskUpsertInput.shape.workspaceStrategy.safeParse(workspace)
      .success,
  ).toBe(false);
});

it("dispatches resume, unattended promotion and message-mode model options", async () => {
  const continuation = { messageId: messageId("sample-message"), resumeRunId: runId("sample-run") };
  await client.threads.update(id, { branch: "sample-branch", continuation });
  await client.threads.dispatch({
    ...stamp,
    type: "queued-message.promote-to-steer",
    queuedRunId: runId("sample-queued-run"),
    targetRunId: runId("sample-active-run"),
    unattended: true,
  });
  await client.threads.respondToUserInput({
    threadId: id,
    requestId: schemas.common.RuntimeRequestId.parse("sample-request"),
    answers: { sample: "Sample answer" },
    modelSelection,
  });
  expect(commands).toMatchObject([
    { type: "thread.metadata.update", branch: "sample-branch", continuation },
    { type: "queued-message.promote-to-steer", unattended: true },
    { type: "runtime-request.respond", modelSelection },
  ]);
});
