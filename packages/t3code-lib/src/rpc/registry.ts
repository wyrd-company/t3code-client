// ---
// relationships:
//   implements: library
// ---
import { agentToolsMethods } from "./methods/agentTools.ts";
import { threadWorkspaceMethods } from "./methods/threadWorkspace.ts";
import { orchestrationMethods } from "./methods/orchestration.ts";
import { serverMethods } from "./methods/server.ts";
import { vcsMethods } from "./methods/vcs.ts";
import { projectsMethods } from "./methods/projects.ts";
import { terminalMethods } from "./methods/terminal.ts";
import { authAccessMethods } from "./methods/authAccess.ts";
import { peerLinksMethods } from "./methods/peerLinks.ts";
import { guestShareMethods } from "./methods/guestShare.ts";
import { homeWidgetsMethods } from "./methods/homeWidgets.ts";
import { mcpAppsMethods } from "./methods/mcpApps.ts";
import { deviceMethods } from "./methods/device.ts";
import { previewMethods } from "./methods/preview.ts";
import { scheduledTasksMethods } from "./methods/scheduledTasks.ts";
import { filesMethods } from "./methods/files.ts";
import { gitMethods } from "./methods/git.ts";
import { diagnosticsMethods } from "./methods/diagnostics.ts";
import { providerAuthMethods } from "./methods/providerAuth.ts";
import { providerInstallMethods } from "./methods/providerInstall.ts";
import { acpRegistryMethods } from "./methods/acpRegistry.ts";
import { sourceControlMethods } from "./methods/sourceControl.ts";
import { agentSessionsMethods } from "./methods/agentSessions.ts";
import { pullRequestsMethods } from "./methods/pullRequests.ts";

import { issueMethods } from "./methods/issues.ts";
import { workspaceMethods } from "./methods/workspace.ts";
import { workflowsMethods } from "./methods/workflows.ts";

/**
 * The registry's type, named by family so that its declaration stays within what the compiler
 * serializes: one inferred object type of every method is too long to emit.
 */
export type RpcMethods = typeof orchestrationMethods &
  typeof serverMethods &
  typeof vcsMethods &
  typeof projectsMethods &
  typeof terminalMethods &
  typeof authAccessMethods &
  typeof peerLinksMethods &
  typeof guestShareMethods &
  typeof homeWidgetsMethods &
  typeof mcpAppsMethods &
  typeof previewMethods &
  typeof deviceMethods &
  typeof scheduledTasksMethods &
  typeof filesMethods &
  typeof gitMethods &
  typeof diagnosticsMethods &
  typeof providerAuthMethods &
  typeof providerInstallMethods &
  typeof acpRegistryMethods &
  typeof sourceControlMethods &
  typeof agentSessionsMethods &
  typeof pullRequestsMethods &
  typeof issueMethods &
  typeof workspaceMethods &
  typeof workflowsMethods &
  typeof threadWorkspaceMethods &
  typeof agentToolsMethods;
export const rpcMethods: RpcMethods = {
  ...orchestrationMethods,
  ...serverMethods,
  ...vcsMethods,
  ...projectsMethods,
  ...terminalMethods,
  ...authAccessMethods,
  ...peerLinksMethods,
  ...guestShareMethods,
  ...homeWidgetsMethods,
  ...mcpAppsMethods,
  ...previewMethods,
  ...deviceMethods,
  ...scheduledTasksMethods,
  ...filesMethods,
  ...gitMethods,
  ...diagnosticsMethods,
  ...providerAuthMethods,
  ...providerInstallMethods,
  ...acpRegistryMethods,
  ...sourceControlMethods,
  ...agentSessionsMethods,
  ...pullRequestsMethods,
  ...issueMethods,
  ...workspaceMethods,
  ...workflowsMethods,
  ...threadWorkspaceMethods,
  ...agentToolsMethods,
};
export type RpcMethodName = keyof RpcMethods;
