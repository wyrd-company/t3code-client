// ---
// relationships:
//   implements: command-line
// ---
import * as NodeCrypto from "node:crypto";
import {
  T3AuthError,
  T3InterruptedError,
  T3PreconditionError,
  commandId,
  ensureScopes,
  grantedScopes,
  messageId,
  schemas,
  threadId,
} from "@wyrd-company/t3code-lib";
import type { SignalScope } from "./signals.ts";
import type { Invocation } from "../context.ts";
import type { FollowTarget } from "./followTarget.ts";
import { DispatchIdConflictError, SafePreconditionError } from "../errors.ts";
import {
  missingResource,
  selectModel,
  selectProject,
  validateDispatchOptions,
  type DispatchOptions,
} from "./selection.ts";
import { changesModelOptions } from "./modelOptions.ts";
import { selectWorkspace } from "./workspace.ts";

export interface DispatchTarget extends FollowTarget {
  readonly runtimeMode: string | null;
}

/** Resolve all selections and permissions before the first thread mutation. */
export async function dispatchPrompt(
  invocation: Invocation,
  text: string,
  options: DispatchOptions,
  remember: (target: DispatchTarget) => void = () => {},
  signals?: SignalScope,
): Promise<DispatchTarget> {
  validateDispatchOptions(options);
  const preflight = <T>(operation: Promise<T>): Promise<T> =>
    signals === undefined ? operation : signals.until(operation);
  const client = await preflight(invocation.client());
  invocation.errorContext = "connection";
  const session = await preflight(client.auth.sessionState());
  if (!session.authenticated)
    throw new T3AuthError("Authentication required.", {
      code: "auth_invalid",
      status: 401,
      method: "GET",
      path: "/api/auth/session",
      body: undefined,
    });
  ensureScopes(grantedScopes(session), ["orchestration:read", "orchestration:operate"]);
  if (options.freshContext) {
    const { capabilities } = await preflight(client.server.environment());
    if (capabilities?.freshContext !== true)
      throw new SafePreconditionError(
        "The selected server does not advertise freshContext. It cannot start a fresh session.",
      );
  }
  const config = await preflight(client.server.getConfig());
  const existing =
    options.thread === undefined
      ? undefined
      : await preflight(client.threads.get(threadId(options.thread)));
  if (options.thread !== undefined && !existing) throw missingResource("thread");
  const command = options.commandId?.trim();
  // Keep omitted IDs stable when the caller supplies a retry key.
  const message = options.messageId?.trim() ?? command;
  if (existing !== undefined && options.freshContext) {
    const openRequests = await preflight(client.threads.pendingRequests(existing.id));
    if (openRequests.length > 0) {
      const isAcceptedRetry =
        message !== undefined &&
        (await preflight(client.threads.detail(existing.id))).projection.messages.some(
          (candidate) => candidate.id === message,
        );
      if (!isAcceptedRetry)
        throw new SafePreconditionError(
          "Cannot start a fresh session while the thread has a pending request. Respond to or interrupt the active run first.",
        );
    }
  }
  const project =
    existing === undefined
      ? await preflight(selectProject(client, options))
      : await preflight(client.projects.get(existing.projectId));
  if (!project) throw missingResource("project");
  const settings =
    existing === undefined ? await preflight(client.server.getSettings()) : config.settings;
  const modelSelection = selectModel(
    config.providers,
    options,
    existing?.modelSelection ?? project.defaultModelSelection,
    settings["defaultModelSelection"],
  );
  const workspace =
    existing === undefined
      ? await preflight(selectWorkspace(client, project, options, signals?.signal))
      : undefined;
  const advertisedMode =
    options.mode === undefined && existing === undefined
      ? settings["defaultRuntimeMode"]
      : undefined;
  const serverMode =
    advertisedMode == null
      ? undefined
      : schemas.orchestrationModel.RuntimeMode.parse(advertisedMode);
  const sentMode = options.mode ?? serverMode;
  const runtimeMode = sentMode ?? null;
  const mode = sentMode === undefined ? {} : { runtimeMode: sentMode };
  const messageIdentity = message === undefined ? {} : { messageId: messageId(message) };
  const commandIdentity = command === undefined ? {} : { commandId: commandId(command) };
  if (signals?.interrupted) throw new T3InterruptedError("Operation interrupted.");
  // Retain each sent mutation receipt; a signal prevents the next mutation.
  invocation.errorContext = "dispatch";
  if (existing !== undefined) {
    let target: DispatchTarget = { threadId: existing.id, runtimeMode: null };
    remember(target);
    if (options.title !== undefined) {
      await client.threads.update(existing.id, { title: options.title });
      if (signals?.interrupted) throw new T3InterruptedError("Operation interrupted.");
    }
    target = { ...target, runtimeMode };
    remember(target);
    const turn = await client.threads.startTurn({
      threadId: existing.id,
      text,
      ...commandIdentity,
      ...messageIdentity,
      ...mode,
      ...(options.freshContext ? { freshContext: true } : {}),
      ...(options.provider === undefined &&
      options.model === undefined &&
      !changesModelOptions(options)
        ? {}
        : { modelSelection }),
    });
    if (command !== undefined) {
      // A replay acknowledges the old command even when the new message ID
      // was never stored. Read the full thread so a late replay can find its message.
      const { projection } = await client.threads.detail(existing.id);
      if (!projection.messages.some((candidate) => candidate.id === turn.messageId))
        throw new DispatchIdConflictError();
    }
    const followed = { ...target, turn };
    remember(followed);
    return followed;
  }
  const id = threadId(options.threadId?.trim() ?? command ?? NodeCrypto.randomUUID());
  remember({ threadId: id, runtimeMode });
  const creation = {
    threadId: id,
    projectId: project.id,
    title: options.title ?? "New thread",
    modelSelection,
    ...mode,
  };
  if (workspace !== undefined || command !== undefined) {
    const launched = await client.threads.launch({
      ...creation,
      ...commandIdentity,
      workspace: workspace ?? { type: "root" },
      initialMessage: { text, ...messageIdentity },
    });
    remember({ threadId: launched.threadId, runtimeMode });
    // A replay can return a thread that has already processed follow-up messages.
    const initialMessage = launched.projection.messages.find((candidate) =>
      message === undefined ? candidate.role === "user" : candidate.id === message,
    );
    const linkedRun =
      initialMessage?.runId ??
      launched.projection.runs.find((run) => run.userMessageId === (message ?? initialMessage?.id))
        ?.id;
    if (linkedRun === undefined || linkedRun === null) {
      if (command !== undefined && initialMessage === undefined)
        throw new DispatchIdConflictError();
      throw new T3PreconditionError("Launch returned no linked run.");
    }
    const target = { threadId: launched.threadId, runId: linkedRun, runtimeMode };
    remember(target);
    return target;
  }
  // Root creation binds the selected project root without asynchronous workspace
  // preparation; startTurn supplies the server-linked TurnHandle.
  const created = await client.threads.create(creation);
  remember({ threadId: created.id, runtimeMode });
  if (signals?.interrupted) throw new T3InterruptedError("Operation interrupted.");
  const turn = await client.threads.startTurn({ threadId: created.id, text, ...messageIdentity });
  const target = { threadId: created.id, turn, runtimeMode };
  remember(target);
  return target;
}

/** For nonwaiting start, wait only until the dispatched message has a run. */
export async function dispatchedRunId(target: FollowTarget): Promise<string> {
  if (target.runId !== undefined) return target.runId;
  if (target.turn === undefined) throw new T3PreconditionError("Missing dispatch handle.");
  if (target.turn.runId !== undefined) return target.turn.runId;
  for await (const _item of target.turn.events()) {
    if (target.turn.runId !== undefined) return target.turn.runId;
  }
  // The final event may settle before the consumer observes the updated handle.
  return (await target.turn.completion).runId;
}
