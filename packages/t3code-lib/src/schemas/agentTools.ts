// ---
// relationships:
//   implements: library
// ---
/** Environment, project and thread tool settings and the inventory seen by agent sessions. */
import { z } from "zod";
import {
  ProjectId,
  ProviderDriverKind,
  ProviderInstanceId,
  ThreadId,
  TrimmedNonEmptyString,
  forwardCompatibleArray,
  forwardCompatibleLiteral,
} from "./common.ts";

export const McpServerName = TrimmedNonEmptyString.max(48)
  .regex(/^[a-z][a-z0-9_-]*$/)
  .refine((name) => name !== "t3-code" && name !== "t3-code-direct", "Reserved MCP server name");
export type McpServerName = z.infer<typeof McpServerName>;

const secretValue = {
  value: z.string().optional(),
  sensitive: z.boolean().optional(),
  valueRedacted: z.boolean().optional(),
};

export const McpServerVariable = z.looseObject({
  name: TrimmedNonEmptyString,
  ...secretValue,
  /** The saved key to move when a variable or server is renamed. */
  storedAs: z
    .looseObject({
      server: TrimmedNonEmptyString,
      variable: TrimmedNonEmptyString,
    })
    .optional(),
});
export type McpServerVariable = z.infer<typeof McpServerVariable>;

export const McpServerOAuth = z.looseObject({
  clientId: TrimmedNonEmptyString,
  issuer: TrimmedNonEmptyString.optional(),
  tokenEndpoint: TrimmedNonEmptyString.optional(),
  clientSecret: z
    .looseObject({
      ...secretValue,
      storedAs: z.looseObject({ server: TrimmedNonEmptyString }).optional(),
    })
    .optional(),
});
export type McpServerOAuth = z.infer<typeof McpServerOAuth>;

export const McpStdioTransport = z.looseObject({
  type: z.literal("stdio"),
  command: TrimmedNonEmptyString,
  args: z.array(z.string()).optional(),
  env: z.array(McpServerVariable).optional(),
});
export type McpStdioTransport = z.infer<typeof McpStdioTransport>;

export const McpHttpTransport = z.looseObject({
  type: z.literal("http"),
  url: TrimmedNonEmptyString,
  headers: z.array(McpServerVariable).optional(),
  oauth: McpServerOAuth.optional(),
});
export type McpHttpTransport = z.infer<typeof McpHttpTransport>;

export const McpServerTransport = z.discriminatedUnion("type", [
  McpStdioTransport,
  McpHttpTransport,
]);
export type McpServerTransport = z.infer<typeof McpServerTransport>;

export const McpServerConfig = z.looseObject({
  /** Defaults to true on the server. */
  enabled: z.boolean().optional(),
  transport: McpServerTransport,
});
export type McpServerConfig = z.infer<typeof McpServerConfig>;

export const McpServerProjectOverride = z.looseObject({
  enabled: z.boolean().optional(),
  /** Adds or replaces a server. Omit this to switch an inherited server on or off. */
  transport: McpServerTransport.optional(),
  /** Start this project's command server with each session. Omission follows `eagerMcpServers`. */
  eager: z.boolean().optional(),
});
export type McpServerProjectOverride = z.infer<typeof McpServerProjectOverride>;

export const McpServers = z.record(McpServerName, McpServerConfig);
export type McpServers = z.infer<typeof McpServers>;

export const McpServerProjectOverrides = z.record(McpServerName, McpServerProjectOverride);
export type McpServerProjectOverrides = z.infer<typeof McpServerProjectOverrides>;

export const DisabledSkills = forwardCompatibleArray(TrimmedNonEmptyString);
export type DisabledSkills = z.infer<typeof DisabledSkills>;

// True disables the skill for this project. False enables it again.
export const DisabledSkillsProjectOverride = z.record(TrimmedNonEmptyString, z.boolean());
export type DisabledSkillsProjectOverride = z.infer<typeof DisabledSkillsProjectOverride>;

// True enables the tool for this thread. False disables it. Missing names inherit settings.
export const ThreadToolOverrides = z.looseObject({
  mcpServers: z.record(TrimmedNonEmptyString, z.boolean()).optional(),
  skills: z.record(TrimmedNonEmptyString, z.boolean()).optional(),
});
export type ThreadToolOverrides = z.infer<typeof ThreadToolOverrides>;

export const AgentToolsListInput = z.looseObject({
  // Use this thread's project and overrides when present.
  threadId: ThreadId.optional(),
  // Read the project defaults if no thread is named.
  projectId: ProjectId.optional(),
});
export type AgentToolsListInput = z.input<typeof AgentToolsListInput>;

export const AgentToolsMcpServer = z.looseObject({
  name: McpServerName,
  summary: z.string(),
  definedBy: forwardCompatibleLiteral(["settings", "project"]),
  settingsEnabled: z.boolean(),
  enabled: z.boolean(),
});
export type AgentToolsMcpServer = z.infer<typeof AgentToolsMcpServer>;

export const AgentToolsSkill = z.looseObject({
  name: z.string(),
  description: z.string().optional(),
  providers: z.array(ProviderInstanceId),
  settingsEnabled: z.boolean(),
  enabled: z.boolean(),
});
export type AgentToolsSkill = z.infer<typeof AgentToolsSkill>;

export const AgentToolsList = z.looseObject({
  mcpServers: z.array(AgentToolsMcpServer),
  skills: z.array(AgentToolsSkill),
});
export type AgentToolsList = z.infer<typeof AgentToolsList>;

export const AgentMcpServerSource = z.looseObject({
  agent: z.string(),
  driver: ProviderDriverKind,
  file: z.string(),
  project: z.string().optional(),
  disabled: z.boolean().optional(),
});
export type AgentMcpServerSource = z.infer<typeof AgentMcpServerSource>;

export const AgentMcpServer = z.looseObject({
  /** The source agent's server name, which may need changing before saving it in T3. */
  name: z.string(),
  transport: McpServerTransport.optional(),
  unsupported: forwardCompatibleLiteral(["sse"]).optional(),
  valuesToEnter: z.array(z.string()),
  dropped: z.array(z.string()),
  sources: z.array(AgentMcpServerSource),
  icon: z.string().optional(),
});
export type AgentMcpServer = z.infer<typeof AgentMcpServer>;

export const AgentMcpServers = z.looseObject({ servers: z.array(AgentMcpServer) });
export type AgentMcpServers = z.infer<typeof AgentMcpServers>;
