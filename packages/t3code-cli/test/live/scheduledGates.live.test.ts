// ---
// relationships:
//   verifies: command-line
//   references: automation-capabilities, testing
// ---
import { randomUUID } from "node:crypto";
import {
  commandId,
  messageId,
  schemas,
  TARGET_T3_CODE_VERSION,
  type ScheduledTaskId,
} from "@wyrd-company/t3code-lib";
import { expect, it } from "vite-plus/test";
import { liveCatalogSelection } from "../support/liveCatalog.ts";
import {
  cli,
  client,
  directory,
  issuer,
  ownedProjects,
  ownedThreads,
  useDispatchHarness,
} from "./dispatchHarness.ts";

useDispatchHarness("scheduled-gates");

async function json(args: string[], input = "") {
  const result = await cli([...args, "--json"], input);
  expect(result.exit, result.stderr).toBe(0);
  expect(result.stdout.trim().split("\n")).toHaveLength(1);
  const value = JSON.parse(result.stdout) as { data: unknown; exitCode: number };
  expect(value.exitCode).toBe(0);
  return schemas.scheduledTask.ScheduledTask.parse(value.data);
}

it("applies paired CLI gates to timed occurrences, preserving and clearing the stored command", async () => {
  const selection = await liveCatalogSelection(issuer);
  const projectId = (
    await client.projects.ensure({
      workspaceRoot: directory,
      title: "Sample gated schedule",
    })
  ).id;
  ownedProjects.add(projectId);
  const descriptor = await client.server.environment();
  expect(descriptor.serverVersion).toBe(TARGET_T3_CODE_VERSION);
  expect(descriptor.capabilities?.scheduledTaskGateScripts).toBe(true);
  const thread = await client.threads.create({
    projectId,
    title: "Sample gated run",
    modelSelection: selection,
  });
  ownedThreads.add(thread.id);
  let id: ScheduledTaskId | undefined;
  try {
    // The preparing run keeps the scheduled message queued without invoking a provider.
    await client.threads.dispatch({
      type: "message.dispatch",
      commandId: commandId(randomUUID()),
      messageId: messageId(randomUUID()),
      threadId: thread.id,
      createdBy: "user",
      creationSource: "web",
      text: "Keep this sample run deferred.",
      attachments: [],
      dispatchMode: { type: "defer_start" },
    });
    const nextOccurrence = () => ({
      type: "once",
      runAt: new Date(Date.now() + 4_000).toISOString(),
    });
    const prompt = "Reply with SAMPLE only.";
    const created = await json(
      ["schedule", "create", "--input", "-", "--mode", "approval-required", "--disabled"],
      JSON.stringify({
        title: "Sample gates",
        prompt,
        projectId,
        threadId: thread.id,
        modelSelection: selection,
        schedule: nextOccurrence(),
        gateScript: "exit 1",
      }),
    );
    id = created.id;
    const taskId = id;
    expect((await cli(["schedule", "show", id])).stdout).toContain('gateScript\t"exit 1"\n');
    const timedUpdate = (patch: object) =>
      json(
        ["schedule", "update", taskId, "--input", "-"],
        JSON.stringify({ enabled: true, schedule: nextOccurrence(), ...patch }),
      );
    const unchanged = await timedUpdate({ title: "Sample timed skip" });
    expect(unchanged).toMatchObject({ gateScript: "exit 1", nextRunAt: expect.any(String) });
    await expect
      .poll(() => client.scheduledTasks.get(taskId), { timeout: 30_000, interval: 250 })
      .toMatchObject({ nextRunAt: null, runCount: 0, lastRunStatus: "never", lastRunError: null });
    const before = await client.threads.projection(thread.id);
    expect(before.runs.map((run) => run.status)).toEqual(["preparing"]);

    const changed = await timedUpdate({ gateScript: "exit 0" });
    expect(changed).toMatchObject({ gateScript: "exit 0", nextRunAt: expect.any(String) });
    await expect
      .poll(() => client.scheduledTasks.get(taskId), { timeout: 30_000, interval: 250 })
      .toMatchObject({ runCount: 1, lastRunStatus: "succeeded" });
    const after = await client.threads.projection(thread.id);
    expect(after.runs.map((run) => run.status)).toEqual(["preparing", "queued"]);
    expect(after.providerTurns).toEqual([]);
    expect(after.messages).toContainEqual(expect.objectContaining({ text: prompt }));

    expect((await json(["schedule", "show", id])).gateScript).toBe("exit 0");
    const clear = await json(["schedule", "update", id, "--input", "-"], '{"gateScript":null}');
    expect(clear).not.toHaveProperty("gateScript");
    expect(await json(["schedule", "show", id])).not.toHaveProperty("gateScript");
  } finally {
    if (id) await client.scheduledTasks.delete(id);
  }
}, 75_000);
