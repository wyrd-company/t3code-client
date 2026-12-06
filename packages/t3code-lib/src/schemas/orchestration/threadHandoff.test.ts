import { expect, it } from "vite-plus/test";
import {
  makeAppThread,
  makeShellThread,
  makeTurnItem,
} from "../../../test/support/threadFixtures.ts";
import { rpcMethods } from "../../rpc/registry.ts";
import { decodeRpcErrorRecord } from "../rpcErrors.ts";
import { OrchestrationV2ThreadShell } from "./shell.ts";
import { OrchestrationV2AppThread } from "./thread.ts";
import { OrchestrationV2TurnItems } from "./turnItems.ts";

const thread = { threadId: "thread-1" };
const destination = { environmentId: "environment-1", label: "Sample" };
const handoff = { ...destination, handoffId: "handoff-1" };

it("types handoff options and project choices", () => {
  const spec = rpcMethods["threadHandoff.options"];
  expect(spec.payload.parse(thread)).toEqual(thread);
  const options = [
    {
      ...destination,
      projectId: null,
      reason: null,
      projectSelectionRequired: true,
      projectChoices: [{ id: "project-1", title: "Sample", workspaceRoot: "/sample" }],
    },
  ];
  expect(spec.success.parse({ options })).toEqual({ options });
  expect(spec.success.safeParse({ options: [{ ...options[0], projectId: 1 }] }).success).toBe(
    false,
  );
});

it("validates handoff start and each transfer state", () => {
  const spec = rpcMethods["threadHandoff.start"];
  const { environmentId } = destination;
  const input = { ...thread, environmentId, projectId: "project-1", turnItemId: "item-1" };
  expect(spec.payload.parse(input)).toEqual(input);
  expect(spec.payload.safeParse(thread).success).toBe(false);
  for (const state of [
    { state: "pending", acceptedAt: "2026-01-01T00:00:00Z" },
    { state: "departing", confirmingImport: true },
    { state: "departed", threadId: "thread:import:sample" },
    { state: "failed", lastError: "Sample refusal" },
  ]) {
    expect(spec.success.parse({ ...handoff, ...state })).toEqual({ ...handoff, ...state });
  }
  expect(spec.success.safeParse({ ...handoff, state: "departed" }).success).toBe(false);
  const future = { ...handoff, state: "future" };
  expect(spec.success.parse(future)).toEqual({ unknown: true, raw: future });
});

it("accepts cancel with or without a request and adopts by thread ID", () => {
  const cancel = rpcMethods["threadHandoff.cancel"];
  const adopt = rpcMethods["threadHandoff.adopt"];
  expect(cancel.payload.parse(thread)).toEqual(thread);
  expect(cancel.payload.parse({ ...thread, turnItemId: "item-1" })).toMatchObject({
    turnItemId: "item-1",
  });
  expect(adopt.payload.parse(thread)).toEqual(thread);
  expect(cancel.success.parse({})).toEqual({});
  expect(adopt.success.parse({})).toEqual({});
  expect(adopt.success.safeParse(null).success).toBe(false);
  const failure = {
    _tag: "ThreadHandoffError",
    reason: "project_required",
    message: "Pick a project",
  };
  expect(decodeRpcErrorRecord(failure)).toEqual(failure);
});

it("retains handoff state and adoption in detail and shell, and preserves request items", () => {
  const fields = {
    handoff: { ...handoff, state: "departed", threadId: "thread:import:sample" },
    linkOrigin: {
      sessionId: "session-1",
      label: "Sample",
      access: "approval-required",
      adopted: true,
    },
  };
  expect(OrchestrationV2AppThread.parse(makeAppThread(fields))).toMatchObject(fields);
  expect(OrchestrationV2ThreadShell.parse(makeShellThread(fields))).toMatchObject(fields);
  const request = makeTurnItem("handoff_request", {
    ...destination,
    handoffStatus: "accepted",
    acceptedEnvironmentId: "environment-2",
    acceptedLabel: "Sample destination",
  });
  expect(OrchestrationV2TurnItems.parse([request])).toEqual([request]);
  expect(OrchestrationV2TurnItems.safeParse([{ ...request, handoffStatus: 1 }]).success).toBe(
    false,
  );
});
