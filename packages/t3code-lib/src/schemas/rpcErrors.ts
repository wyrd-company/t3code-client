// ---
// relationships:
//   implements: library
// ---
/**
 * The tagged failures the server's RPC methods declare in their `error`
 * schemas (`packages/contracts/src/rpc.ts`), as they arrive in an `Exit`
 * `Fail` cause. Each schema mirrors the contracts' `Schema.TaggedError`
 * fields. An error whose class overrides `message` with a getter does not
 * send `message` on the wire; only errors that declare it as a field carry it.
 *
 * `Schema.Defect()` fields (`cause`) encode whatever the server threw and
 * have no stable shape, so they stay `z.unknown()`.
 */
import type { z } from "zod";
import { isUnknownVariant, taggedUnionWithUnknown, type UnknownVariant } from "./common.ts";
import {
  ProjectListEntriesError,
  ProjectMutationError,
  ProjectReadFileError,
  ProjectSearchContentsError,
  ProjectSearchEntriesError,
  ProjectWriteFileError,
} from "./rpcErrors/projects.ts";
import {
  AuthAccessStreamError,
  EnvironmentAuthorizationError,
  KeybindingsConfigError,
  ProviderSetupError,
  AcpRegistryOperationError,
  ProviderUploadFeedbackError,
  ProviderMcpSignInError,
  AgentFeedbackRequestError,
  SecretRequestError,
  ServerNpmReleaseError,
  ServerPrepareTriageError,
  RelayClientInstallFailedError,
  ServerProviderUpdateError,
  ServerSelfUpdateError,
  ServerSettingsError,
  TelemetryLockedError,
  WrappedReadError,
  DatabaseReclaimError,
  TextGeneratorError,
  UsageLimitSourceError,
} from "./rpcErrors/server.ts";
import {
  TerminalCwdNotDirectoryError,
  TerminalCwdNotFoundError,
  TerminalCwdStatError,
  TerminalHistoryError,
  TerminalNotRunningError,
  TerminalProcessChangedError,
  TerminalProviderEnvironmentError,
  TerminalProviderInstanceNotFoundError,
  TerminalResizeError,
  TerminalSessionLookupError,
  TerminalWriteError,
} from "./rpcErrors/terminal.ts";
import {
  GitCommandError,
  GitManagerError,
  GitPullRequestMaterializationError,
  SourceControlProviderError,
  TextGenerationError,
  vcsRpcErrors,
} from "./rpcErrors/vcs.ts";
import {
  OrchestrationDispatchCommandError,
  OrchestrationGetFullThreadDiffError,
  OrchestrationGetTurnDiffError,
  OrchestrationGetWorkflowScriptError,
  OrchestrationSearchThreadsError,
  OrchestrationV2CommandOutputError,
  OrchestrationV2DispatchCommandError,
  OrchestrationV2ForceStopThreadError,
  OrchestrationV2GetNativeChildWorkError,
  OrchestrationV2GetShellSnapshotError,
  OrchestrationV2GetThreadProjectionError,
  OrchestrationV2SearchThreadError,
  OrchestrationV2StopWorkflowError,
  OrchestrationV2ThreadLaunchError,
} from "./rpcErrors/orchestration.ts";
import {
  GuestShareCreateError,
  PeerLinkError,
  PeerLinkRequestError,
  PeerLinkThreadReadError,
  ThreadHandoffError,
} from "./rpcErrors/links.ts";
import { workspaceRpcErrors } from "./rpcErrors/workspace.ts";
import { fileRpcErrors } from "./rpcErrors/files.ts";
import { messageAndCause, taggedError } from "./rpcErrors/shared.ts";
import { McpAppRequestError } from "./rpcErrors/mcpApps.ts";
import { deviceRpcErrors } from "./rpcErrors/device.ts";
import { previewRpcErrors } from "./rpcErrors/preview.ts";
import { issueRpcErrors } from "./rpcErrors/issues.ts";
import { pullRequestRpcErrors } from "./rpcErrors/pullRequests.ts";
import { sourceControlRpcErrors } from "./rpcErrors/sourceControl.ts";
import {
  HomeWidgetError,
  ScheduledTaskError,
  UsageReadError,
  WorkflowRequestError,
} from "./rpcErrors/automation.ts";

export * from "./rpcErrors/server.ts";
export * from "./rpcErrors/issues.ts";
export * from "./rpcErrors/projects.ts";
export * from "./rpcErrors/terminal.ts";
export * from "./rpcErrors/vcs.ts";
export * from "./rpcErrors/orchestration.ts";
export * from "./rpcErrors/links.ts";
export * from "./rpcErrors/files.ts";
export * from "./rpcErrors/mcpApps.ts";
export * from "./rpcErrors/device.ts";
export * from "./rpcErrors/preview.ts";
export * from "./rpcErrors/pullRequests.ts";
export * from "./rpcErrors/sourceControl.ts";
export * from "./rpcErrors/automation.ts";
export * from "./rpcErrors/workspace.ts";

const AgentToolsListError = taggedError("AgentToolsListError", messageAndCause);

/**
 * Every tagged failure a registered RPC method declares. A failure with an
 * unrecognised `_tag` decodes as `{ unknown: true, raw }`. Use
 * `decodeRpcErrorRecord` to decode without ever failing.
 */
export const RpcErrorRecord = taggedUnionWithUnknown("_tag", [
  EnvironmentAuthorizationError,
  AuthAccessStreamError,
  GitCommandError,
  GitManagerError,
  GitPullRequestMaterializationError,
  SourceControlProviderError,
  ...previewRpcErrors,
  ...deviceRpcErrors,
  ...pullRequestRpcErrors,
  ...issueRpcErrors,
  ...sourceControlRpcErrors,
  TextGenerationError,
  ...vcsRpcErrors,
  TerminalCwdNotFoundError,
  TerminalCwdNotDirectoryError,
  TerminalCwdStatError,
  TerminalHistoryError,
  TerminalSessionLookupError,
  TerminalProviderInstanceNotFoundError,
  TerminalProviderEnvironmentError,
  TerminalNotRunningError,
  TerminalProcessChangedError,
  TerminalWriteError,
  TerminalResizeError,
  KeybindingsConfigError,
  ServerSettingsError,
  ProviderSetupError,
  AcpRegistryOperationError,
  ProviderUploadFeedbackError,
  ProviderMcpSignInError,
  AgentFeedbackRequestError,
  UsageLimitSourceError,
  ServerNpmReleaseError,
  ServerPrepareTriageError,
  TelemetryLockedError,
  WrappedReadError,
  ServerProviderUpdateError,
  ServerSelfUpdateError,
  DatabaseReclaimError,
  TextGeneratorError,
  RelayClientInstallFailedError,
  SecretRequestError,
  PeerLinkError,
  PeerLinkRequestError,
  PeerLinkThreadReadError,
  ThreadHandoffError,
  GuestShareCreateError,
  ...workspaceRpcErrors,
  ProjectListEntriesError,
  ProjectSearchEntriesError,
  ProjectSearchContentsError,
  ProjectReadFileError,
  ProjectWriteFileError,
  ProjectMutationError,
  OrchestrationDispatchCommandError,
  OrchestrationV2DispatchCommandError,
  OrchestrationV2GetThreadProjectionError,
  OrchestrationV2GetShellSnapshotError,
  OrchestrationV2ThreadLaunchError,
  OrchestrationGetTurnDiffError,
  OrchestrationGetFullThreadDiffError,
  OrchestrationSearchThreadsError,
  OrchestrationGetWorkflowScriptError,
  OrchestrationV2StopWorkflowError,
  OrchestrationV2ForceStopThreadError,
  OrchestrationV2GetNativeChildWorkError,
  OrchestrationV2CommandOutputError,
  OrchestrationV2SearchThreadError,
  McpAppRequestError,
  AgentToolsListError,
  ...fileRpcErrors,
  ScheduledTaskError,
  HomeWidgetError,
  UsageReadError,
  WorkflowRequestError,
]);
export type RpcErrorRecord = z.infer<typeof RpcErrorRecord>;
export type UnknownRpcErrorRecord = UnknownVariant<"_tag">;
export type KnownRpcErrorRecord = Exclude<RpcErrorRecord, UnknownRpcErrorRecord>;
export type RpcErrorTag = KnownRpcErrorRecord["_tag"];
export type RpcErrorOfTag<Tag extends RpcErrorTag> = Extract<KnownRpcErrorRecord, { _tag: Tag }>;

/**
 * Decode a failure record. Never throws: an unrecognised tag, or a recognised
 * tag whose fields do not match its schema, yields `{ unknown: true, raw }`.
 */
export function decodeRpcErrorRecord(
  raw: { readonly _tag: string } & Record<string, unknown>,
): RpcErrorRecord {
  const decoded = RpcErrorRecord.safeParse(raw);
  return decoded.success ? decoded.data : { unknown: true, raw: { ...raw } };
}

/** Narrow a decoded RPC failure to a recognized tagged error. */
export function isRpcErrorOfTag<const Tag extends RpcErrorTag>(
  record: RpcErrorRecord,
  tag: Tag,
): record is RpcErrorOfTag<Tag> {
  return !isUnknownVariant<"_tag">(record) && record._tag === tag;
}
