// ---
// relationships:
//   implements: library
// ---
import { z } from "zod";
import { McpServerName } from "./agentTools.ts";
import { ProjectId, TrimmedNonEmptyString, forwardCompatibleLiteral } from "./common.ts";
import { SignInUrl } from "./providerSetup.ts";

export const McpGatewayUnavailableReason = forwardCompatibleLiteral([
  "turned-off",
  "labs-off",
  "runs-locally",
  "insecure-address",
]);
export type McpGatewayUnavailableReason = z.infer<typeof McpGatewayUnavailableReason>;

export const McpGatewayServer = z.looseObject({
  unreachableReason: forwardCompatibleLiteral(["untrusted-certificate"]).optional(),
  name: McpServerName,
  summary: z.string(),
  unavailable: McpGatewayUnavailableReason.optional(),
  /** A small data URL for the server's advertised icon or site's favicon. */
  icon: z.string().optional(),
  signIn: forwardCompatibleLiteral(["signed-in", "signed-out", "no-sign-in", "unreachable"]),
});
export type McpGatewayServer = z.infer<typeof McpGatewayServer>;

/** With a project id, reads that project's own servers. */
export const McpGatewayServersInput = z.looseObject({
  projectId: ProjectId.optional(),
});
export type McpGatewayServersInput = z.infer<typeof McpGatewayServersInput>;

/** A scoped response echoes the project id. Older servers may return the environment's servers. */
export const McpGatewayServers = z.looseObject({
  enabled: z.boolean(),
  servers: z.array(McpGatewayServer),
  projectId: ProjectId.optional(),
});
export type McpGatewayServers = z.infer<typeof McpGatewayServers>;

export const McpServerIcons = z.looseObject({ icons: z.record(McpServerName, z.string()) });
export type McpServerIcons = z.infer<typeof McpServerIcons>;

export const McpGatewayServerInput = z.looseObject({
  server: McpServerName,
  projectId: ProjectId.optional(),
});
export type McpGatewayServerInput = z.infer<typeof McpGatewayServerInput>;

export const McpGatewaySignOutInput = McpGatewayServerInput.extend({
  /** When removing a configuration, keep grants shared by other configurations. Use null for the environment. */
  removingFrom: ProjectId.nullable().optional(),
});
export type McpGatewaySignOutInput = z.infer<typeof McpGatewaySignOutInput>;

export const McpGatewaySignInStartResult = z.looseObject({ authorizationUrl: SignInUrl });
export type McpGatewaySignInStartResult = z.infer<typeof McpGatewaySignInStartResult>;

export const McpGatewaySignInCompleteInput = McpGatewayServerInput.extend({
  /** The URL reached after approving the provider's OAuth request. It can carry a one-use code. */
  callbackUrl: TrimmedNonEmptyString.max(16_384),
});
export type McpGatewaySignInCompleteInput = z.infer<typeof McpGatewaySignInCompleteInput>;
