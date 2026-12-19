import { describe, expect, it } from "vite-plus/test";
import { connect, hasLiveServer, modelSelection, refusal } from "./liveClient.ts";
import { isUnknownVariant, type ThreadId } from "../../src/schemas/common.ts";

describe.skipIf(!hasLiveServer)("stock thread groups", () => {
  it("guards edits, groups new threads and snoozes a thread joining an asleep group", async () => {
    const client = connect();
    const group = {
      id: "sample-group",
      name: "Sample Group",
      icon: { kind: "monogram", text: "S", color: "blue" },
    } as const;
    const { projectId } = await client.projects.createNew({ name: "Sample groups" });
    const input = { projectId, title: "Sample group member", modelSelection };
    const ids: ThreadId[] = [];
    const create = async (initialGroup?: Parameters<typeof client.threads.create>[0]["group"]) => {
      const thread = await client.threads.create({
        ...input,
        ...(initialGroup === undefined ? {} : { group: initialGroup }),
      });
      ids.push(thread.id);
      return thread.id;
    };
    const launch = async () => {
      const result = await client.threads.launch({ ...input, group, workspace: { type: "root" } });
      ids.push(result.threadId);
      return result.threadId;
    };
    const toggle = (threadGroupsEnabled: boolean) =>
      client.rpc.call("server.updateSettings", { patch: { threadGroupsEnabled } });
    const projection = (id: ThreadId) => client.threads.projection(id);
    try {
      await toggle(false);
      const ungrouped = await create(group);
      expect((await projection(ungrouped)).thread.group ?? null).toBeNull();
      expect((await projection(await launch())).thread.group ?? null).toBeNull();
      expect(await refusal(client.threads.setGroup(ungrouped, group))).toMatchObject({
        _tag: "OrchestrationV2DispatchCommandError",
        message: expect.stringContaining("Thread groups is off"),
      });

      await toggle(true);
      const existing = await client.threads.launch({
        ...input,
        threadId: ungrouped,
        reuseExistingThread: true,
        group,
        workspace: { type: "root" },
      });
      expect(existing.threadId).toBe(ungrouped);
      expect((await projection(ungrouped)).thread.group ?? null).toBeNull();
      expect((await projection(await launch())).thread.group).toEqual(group);

      const sleepingGroup = {
        id: "sample-sleeping",
        name: "Sample Sleeping Group",
        icon: { kind: "emoji", emoji: "🌙" },
      } as const;
      const asleep = await create(sleepingGroup);
      expect((await projection(asleep)).thread.group).toEqual(sleepingGroup);
      const snoozedUntil = new Date(Date.now() + 3_600_000).toISOString();
      await client.threads.dispatch({
        type: "thread.snooze",
        threadId: asleep,
        commandId: client.threads.dispatcher.newCommandId(),
        snoozedUntil,
      });
      const { snapshotSequence } = await client.threads.detail(ungrouped);
      await client.threads.setGroup(ungrouped, sleepingGroup, { expectedGroup: null });
      const after = (await projection(ungrouped)).thread;
      expect(after.group).toEqual(sleepingGroup);
      expect(after.snoozedUntil).toBe(snoozedUntil);
      const events = client.threads.watch(ungrouped, {
        afterSequence: snapshotSequence,
        signal: AbortSignal.timeout(5_000),
      });
      let observed = false;
      for await (const item of events) {
        if (item.kind === "decode-error") throw item.error;
        if (item.kind !== "event" || isUnknownVariant<"type">(item.event)) continue;
        if (item.event.type === "thread.tags-updated") {
          expect(item.event.payload).toMatchObject({ group: sleepingGroup });
          observed = true;
          break;
        }
      }
      expect(observed).toBe(true);

      expect(
        await refusal(client.threads.setGroup(ungrouped, null, { expectedGroup: group })),
      ).toMatchObject({
        _tag: "OrchestrationV2DispatchCommandError",
        message: expect.stringContaining("thread group changed"),
      });
      const changedIcon = { ...sleepingGroup, icon: group.icon };
      await client.threads.setGroup(ungrouped, changedIcon, { expectedGroup: changedIcon });
      expect((await projection(ungrouped)).thread.group).toEqual(changedIcon);
      await client.threads.setGroup(ungrouped, null, {
        expectedGroup: { id: sleepingGroup.id, name: sleepingGroup.name },
      });
      expect((await projection(ungrouped)).thread.group).toBeNull();
    } finally {
      await toggle(false);
      for (const id of ids) await client.threads.delete(id);
      await client.projects.delete(projectId, { force: true });
      await client.close();
    }
  });
});
