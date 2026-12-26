// ---
// relationships:
//   verifies: command-line
// ---
import { activeRun, threadId } from "@wyrd-company/t3code-lib";
import { expect, it } from "vite-plus/test";
import { waitFor } from "../../../t3code-lib/test/live/liveClient.ts";
import {
  cli,
  cliResult,
  commandEvents,
  peer,
  projectId,
  prompt,
  start,
  startArgs,
  type Completed,
} from "./callerIdsFixture.ts";

it("starts and sends with the named IDs and replays the original results", async () => {
  const id = threadId("sample-thread");
  const startArgs = [
    "--thread-id",
    id,
    "--command-id",
    "sample-start",
    "--message-id",
    "sample-first",
  ];
  const started = await start(...startArgs);
  expect(started).toMatchObject({ exitCode: 0, data: { threadId: id, runId: expect.any(String) } });
  const { runId: firstRun } = started.data;
  await waitFor(
    async () =>
      (await peer.client.threads.projection(id)).runs.find(
        (run) => run.id === firstRun && run.status === "completed",
      ),
    "the first run to finish",
    { timeoutMs: 30_000 },
  );

  const sendArgs = [
    "thread",
    "send",
    id,
    "Reply READY again.",
    "--command-id",
    "sample-send",
    "--message-id",
    "sample-second",
  ];
  const sent = await cli<Completed>(sendArgs);
  expect(sent).toMatchObject({
    exitCode: 0,
    threadId: id,
    state: "completed",
    assistantMessage: "READY",
  });
  const repeatedSend = await cli<Completed>(sendArgs);
  expect(repeatedSend).toEqual({ ...sent, durationMs: expect.any(Number) });
  // Retry the start after a second turn exists to verify that it still returns the first run.
  expect(await start(...startArgs)).toEqual(started);

  const projection = await peer.client.threads.projection(id);
  expect(projection.thread.id).toBe(id);
  expect(projection.messages.filter((message) => message.role === "user")).toMatchObject([
    { id: "sample-first", runId: firstRun, text: prompt },
    { id: "sample-second", runId: sent.runId, text: "Reply READY again." },
  ]);
  expect(projection.runs).toMatchObject([
    { id: firstRun, userMessageId: "sample-first" },
    { id: sent.runId, userMessageId: "sample-second" },
  ]);
  expect(commandEvents("sample-start")).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ event_type: "thread.created", thread_id: id, id }),
      expect.objectContaining({ event_type: "message.updated", thread_id: id, id: "sample-first" }),
      expect.objectContaining({ event_type: "run.created", thread_id: id, id: firstRun }),
    ]),
  );
  expect(commandEvents("sample-send")).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        event_type: "message.updated",
        thread_id: id,
        id: "sample-second",
      }),
      expect.objectContaining({ event_type: "run.created", thread_id: id, id: sent.runId }),
    ]),
  );
  expect((await peer.client.threads.list({ projectId })).map((thread) => thread.id)).toEqual([id]);
});

it("reuses the command ID for omitted IDs and supports concurrent start retries", async () => {
  const key = "sample-retry";
  const [first, second] = await Promise.all([
    start("--command-id", key),
    start("--command-id", key),
  ]);
  expect(first).toMatchObject({ exitCode: 0, data: { threadId: key, runId: expect.any(String) } });
  expect(second).toEqual(first);
  const id = threadId(key);
  const projection = await peer.client.threads.projection(id);
  expect(projection.messages.filter((message) => message.role === "user")).toMatchObject([
    { id: key, runId: first.data.runId },
  ]);
  expect(projection.runs).toHaveLength(1);

  expect(await cli<Completed>(["thread", "wait", id])).toMatchObject({
    exitCode: 0,
    runId: first.data.runId,
  });
  const sendKey = "sample-retry-send";
  const sendArgs = ["thread", "send", id, prompt, "--command-id", sendKey];
  const sent = await cli<Completed>(sendArgs);
  expect(await cli<Completed>(sendArgs)).toEqual({ ...sent, durationMs: expect.any(Number) });
  const afterSend = await peer.client.threads.projection(id);
  expect(afterSend.messages.filter((message) => message.role === "user")).toMatchObject([
    { id: key, runId: first.data.runId },
    { id: sendKey, runId: sent.runId },
  ]);
  expect(afterSend.runs).toHaveLength(2);
});

it("returns the original send and start after 11 later user turns", async () => {
  const startArgs = ["--command-id", "sample-long-start"];
  const started = await start(...startArgs);
  const id = threadId(started.data.threadId);
  await cli<Completed>(["thread", "wait", id]);

  const sendArgs = [
    "thread",
    "send",
    id,
    prompt,
    "--command-id",
    "sample-long-send",
    "--message-id",
    "sample-long-message",
  ];
  const sent = await cli<Completed>(sendArgs);
  for (let index = 0; index < 11; index += 1) {
    const later = await peer.client.threads.startTurn({ threadId: id, text: prompt });
    expect((await later.completion).state).toBe("completed");
  }

  const repeated = await cliResult(sendArgs);
  expect(repeated.exit, repeated.stdout).toBe(0);
  expect(JSON.parse(repeated.stdout)).toEqual({ ...sent, durationMs: expect.any(Number) });
  expect(await start(...startArgs)).toEqual(started);
  const { projection } = await peer.client.threads.detail(id);
  expect(projection.runs).toHaveLength(13);
});

it("generates fresh IDs for starts and sends without options", async () => {
  const first = await start();
  expect(first.exitCode).toBe(0);
  const id = threadId(first.data.threadId);
  const result = await cli<Completed>(["thread", "wait", id]);
  expect(result).toMatchObject({ exitCode: 0, runId: first.data.runId, state: "completed" });
  const args = ["thread", "send", id, prompt];
  const firstSend = await cli<Completed>(args);
  const secondSend = await cli<Completed>(args);
  expect(firstSend).toMatchObject({ exitCode: 0, threadId: id, state: "completed" });
  expect(secondSend).toMatchObject({ exitCode: 0, threadId: id, state: "completed" });
  const projection = await peer.client.threads.projection(id);
  const users = projection.messages.filter((message) => message.role === "user");
  expect(projection.runs.map((run) => run.id)).toEqual([
    first.data.runId,
    firstSend.runId,
    secondSend.runId,
  ]);
  expect(users).toHaveLength(3);
  expect(users.map((message) => message.text)).toEqual([prompt, prompt, prompt]);
  expect(new Set(users.map((message) => message.id)).size).toBe(3);
  const second = await start();
  expect(second.exitCode).toBe(0);
  expect(second.data.threadId).not.toBe(first.data.threadId);
});

it("refuses message IDs without command IDs before either command dispatches", async () => {
  const { data } = await start();
  const id = threadId(data.threadId);
  const before = await peer.client.threads.list({ projectId });
  for (const args of [
    startArgs("--message-id", "start-without-command"),
    ["thread", "send", id, prompt, "--message-id", "send-without-command"],
  ]) {
    const result = await cliResult(args);
    expect(result.exit).toBe(2);
    expect(JSON.parse(result.stdout)).toMatchObject({ exitCode: 2 });
  }
  const after = await peer.client.threads.list({ projectId });
  expect(after.map((thread) => thread.id).sort()).toEqual(before.map((thread) => thread.id).sort());
  const projection = await peer.client.threads.projection(id);
  expect(projection.runs.map((run) => run.id)).toEqual([data.runId]);
});

it("refuses a send replay with a new message ID and leaves an unrelated run active", async () => {
  const { data } = await start();
  const id = threadId(data.threadId);
  await cli<Completed>(["thread", "wait", id]);
  const command = ["--command-id", "accepted-send"];
  await cli<Completed>(["thread", "send", id, prompt, ...command, "--message-id", "original-send"]);

  const unrelated = await peer.client.threads.startTurn({
    threadId: id,
    text: "Ask a sample question.",
  });
  const active = await waitFor(
    async () => {
      const run = activeRun(await peer.client.threads.projection(id));
      return run?.userMessageId === unrelated.messageId ? run : undefined;
    },
    "the unrelated run to become active",
    { timeoutMs: 30_000 },
  );

  const result = await cliResult([
    "thread",
    "send",
    id,
    prompt,
    ...command,
    "--message-id",
    "new-send",
    "--timeout",
    "2",
  ]);
  expect(result.exit).toBe(11);
  expect(JSON.parse(result.stdout)).toMatchObject({
    exitCode: 11,
    runId: null,
    error: { code: "id_conflict", message: expect.stringContaining("different message ID") },
  });
  const projection = await peer.client.threads.projection(id);
  expect(projection.runs).toHaveLength(3);
  expect(activeRun(projection)?.id).toBe(active.id);
  expect(projection.messages.some((message) => message.id === "new-send")).toBe(false);
});

it("reports taken and previously used IDs with their own exit code and diagnostic", async () => {
  const id = threadId("sample-original-thread");
  const command = "--command-id";
  const initial = [
    "--thread-id",
    id,
    command,
    "sample-original-command",
    "--message-id",
    "sample-original-message",
  ];
  const { data } = await start(...initial);
  const taken = startArgs("--thread-id", id, command, "sample-rejected-command");
  for (const args of [
    startArgs("--thread-id", id),
    taken,
    taken,
    startArgs("--thread-id", "sample-other-thread", ...initial.slice(2)),
    startArgs(...initial.slice(0, -1), "sample-different-message"),
  ]) {
    const result = await cliResult(args);
    expect(result.exit, result.stdout).toBe(11);
    expect(JSON.parse(result.stdout)).toMatchObject({
      exitCode: 11,
      data: { runId: null },
      error: { code: "id_conflict", message: expect.stringMatching(/fresh IDs/i) },
    });
  }
  expect(await peer.client.threads.get(threadId("sample-other-thread"))).toBeUndefined();
  expect((await peer.client.threads.projection(id)).runs.map((run) => run.id)).toEqual([
    data.runId,
  ]);

  const other = await start();
  const result = await cliResult([
    "thread",
    "send",
    other.data.threadId,
    prompt,
    command,
    "sample-original-command",
    "--message-id",
    "sample-other-message",
  ]);
  expect(result.exit, result.stdout).toBe(11);
  expect(JSON.parse(result.stdout)).toMatchObject({ exitCode: 11, error: { code: "id_conflict" } });
  expect(
    (await peer.client.threads.projection(threadId(other.data.threadId))).runs.map((run) => run.id),
  ).toEqual([other.data.runId]);
});

it("refuses continuation combined with a new thread ID before dispatch", async () => {
  const { data } = await start();
  const id = threadId(data.threadId);
  const result = await cliResult([
    "thread",
    "start",
    "--thread",
    id,
    "--thread-id",
    "sample-new-thread",
    prompt,
  ]);
  expect(result.exit).toBe(2);
  expect(JSON.parse(result.stdout)).toMatchObject({ exitCode: 2 });
  expect(await peer.client.threads.get(threadId("sample-new-thread"))).toBeUndefined();
  expect((await peer.client.threads.projection(id)).runs.map((run) => run.id)).toEqual([
    data.runId,
  ]);
});
