// ---
// relationships:
//   implements: library
// ---
import { z } from "zod";
import {
  DisabledSkills,
  DisabledSkillsProjectOverride,
  McpServerProjectOverrides,
  McpServers,
} from "./agentTools.ts";
import { ServerAuthDescriptor } from "./auth.ts";
import {
  IsoDateTime,
  ProjectId,
  ProviderInstanceId,
  NonNegativeInt,
  PositiveInt,
  TrimmedNonEmptyString,
  forwardCompatibleArray,
  forwardCompatibleLiteral,
  taggedUnionWithUnknown,
} from "./common.ts";
import { EditorId } from "./editor.ts";
import { EnvironmentName, ExecutionEnvironmentDescriptor } from "./environment.ts";
import { ResolvedKeybindingsConfig } from "./keybindings.ts";
import { ManagedPolicySummary } from "./managedPolicy.ts";
import { HostPressure } from "./hostPressure.ts";
import { ModelCapabilityProfiles, ServerProviders } from "./provider.ts";
import { ServerConfigProviderStatusDeltasPayload } from "./providerDelta.ts";
import {
  SparseServerSettings,
  SparseServerSettingsReply,
  ServerProviderCheckStamp,
  ServerConfigStreamCheckStampsUpdatedEvent,
  ServerConfigStreamSettingsPatchedEvent,
} from "./settingsWire.ts";
import { TelemetryTier, TelemetryStatusFields } from "./telemetry.ts";
export {
  ClientErrorSource,
  ServerReportClientErrorInput,
  ServerSetTelemetryTierInput,
  ServerTelemetryStatus,
  TelemetryLockSource,
  TelemetryTier,
} from "./telemetry.ts";
export * from "./settingsWire.ts";
import { UsageModelFilter } from "./usage.ts";
import { UsageLimitSourceSnapshots } from "./usageLimitSources.ts";

export * from "./usageLimitSources.ts";

export { EditorId };
const EnvironmentThemeVariantColors = z.record(
  z.string().regex(/^[a-zA-Z][a-zA-Z0-9]{0,63}$/),
  TrimmedNonEmptyString.max(64),
);
export const THEME_CSS_MAX_LENGTH = 100_000;
export const EnvironmentTheme = z.looseObject({
  variants: z
    .looseObject({
      light: EnvironmentThemeVariantColors.optional(),
      dark: EnvironmentThemeVariantColors.optional(),
    })
    .optional(),
  colors: z
    .record(z.string().regex(/^[a-zA-Z][a-zA-Z0-9]{0,63}$/), TrimmedNonEmptyString.max(64))
    .optional(),
  version: z.literal(1).optional(),
  accent: z
    .string()
    .regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)
    .optional(),
  canvas: z
    .string()
    .regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)
    .optional(),
  id: z.string(),
  name: z.string(),
  appearance: forwardCompatibleLiteral(["light", "dark"]),
  /** Custom styles for web and desktop clients. */
  css: z.string().max(THEME_CSS_MAX_LENGTH).optional(),
  /** Revision of the image published beside the theme (`environment-theme-background` asset). */
  background: TrimmedNonEmptyString.max(64).optional(),
});
export type EnvironmentTheme = z.infer<typeof EnvironmentTheme>;
export const FileManagerRevealKind = forwardCompatibleLiteral(["finder", "file-explorer", "files"]);
export type FileManagerRevealKind = z.infer<typeof FileManagerRevealKind>;
export const RemoteOpenTargetKind = forwardCompatibleLiteral(["tailscale", "mdns"]);
export type RemoteOpenTargetKind = z.infer<typeof RemoteOpenTargetKind>;
export const RemoteOpenTarget = z.looseObject({
  kind: RemoteOpenTargetKind,
  host: TrimmedNonEmptyString,
  username: TrimmedNonEmptyString.optional(),
});
export type RemoteOpenTarget = z.infer<typeof RemoteOpenTarget>;
export { ResolvedKeybindingsConfig };
const KeybindingsMalformedConfigIssue = z.looseObject({
  kind: z.literal("keybindings.malformed-config"),
  message: TrimmedNonEmptyString,
});
const KeybindingsInvalidEntryIssue = z.looseObject({
  kind: z.literal("keybindings.invalid-entry"),
  message: TrimmedNonEmptyString,
  index: z.number(),
});
/** A configuration problem the server reports; unknown kinds decode as `{ unknown: true, raw }`. */
export const ServerConfigIssue = taggedUnionWithUnknown("kind", [
  KeybindingsMalformedConfigIssue,
  KeybindingsInvalidEntryIssue,
]);
export type ServerConfigIssue = z.infer<typeof ServerConfigIssue>;
export const ServerConfigIssues = forwardCompatibleArray(ServerConfigIssue);
export type ServerConfigIssues = z.infer<typeof ServerConfigIssues>;
export const OtlpEndpointSource = forwardCompatibleLiteral([
  "environment",
  "bootstrap",
  "settings",
]);
export type OtlpEndpointSource = z.infer<typeof OtlpEndpointSource>;
export const ServerObservability = z.looseObject({
  logsDirectoryPath: TrimmedNonEmptyString.optional(),
  localTracingEnabled: z.boolean().optional(),
  otlpTracesEnabled: z.boolean().optional(),
  otlpMetricsEnabled: z.boolean().optional(),
  otlpLogsEnabled: z.boolean().optional(),
  otlpTracesUrl: TrimmedNonEmptyString.optional(),
  otlpMetricsUrl: TrimmedNonEmptyString.optional(),
  otlpLogsUrl: TrimmedNonEmptyString.optional(),
  /** Where each endpoint comes from. A 0.1.6 server sends a null variable for a settings endpoint. */
  otlpTracesSource: OtlpEndpointSource.optional(),
  otlpTracesVariable: TrimmedNonEmptyString.nullable().optional(),
  otlpMetricsSource: OtlpEndpointSource.optional(),
  otlpMetricsVariable: TrimmedNonEmptyString.nullable().optional(),
  otlpLogsSource: OtlpEndpointSource.optional(),
  otlpLogsVariable: TrimmedNonEmptyString.nullable().optional(),
  ...TelemetryStatusFields,
  browserTraceUpload: z
    .looseObject({ gzip: z.boolean(), sampleRoutineSpans: z.boolean() })
    .optional(),
});
export type ServerObservability = z.infer<typeof ServerObservability>;
/** `on-request`: agents report only when the user asks. `auto`: they also report on their own. */
export const AgentFeedbackMode = forwardCompatibleLiteral(["off", "on-request", "auto"]);
export type AgentFeedbackMode = z.infer<typeof AgentFeedbackMode>;
export const DEFAULT_WORKFLOW_SKIPPED_RUNS_KEPT = 500;
export const MAX_WORKFLOW_SKIPPED_RUNS_KEPT = 10_000;
export const CodexMcpToolApproval = z.looseObject({
  projectId: ProjectId,
  instanceId: ProviderInstanceId,
  server: forwardCompatibleLiteral(["t3-code", "t3-code-direct"]),
  tool: TrimmedNonEmptyString,
});
export type CodexMcpToolApproval = z.infer<typeof CodexMcpToolApproval>;

export const ServerSettings = z.looseObject({
  /** Stock 0.1.16 enables suggestions by default. Full replies from older servers may omit this field. */
  promptSuggestionsEnabled: z.boolean().optional(),
  threadGroupsEnabled: z.boolean().optional(),
  backgroundCompactionEnabled: z.boolean().optional(),
  dismissedMcpSignIns: z.array(z.string()).optional(),
  disabledAgentMcpServers: z.array(z.string()).optional(),
  /** Gateway switch reported by older servers. Read the effective state with `mcpGateway.servers`. */
  mcpGatewayEnabled: z.boolean().optional(),
  mcpServers: McpServers.optional(),
  codexMcpToolApprovals: z.array(CodexMcpToolApproval).optional(),
  autoUpdateProviders: z.boolean().optional(),
  disabledSkills: DisabledSkills.optional(),
  projectSettingsOverrides: z
    .record(
      TrimmedNonEmptyString,
      z.looseObject({
        mcpServers: z
          .record(
            McpServerProjectOverrides.keyType,
            McpServerProjectOverrides.valueType.extend({ eager: z.boolean().optional() }),
          )
          .optional(),
        disabledSkills: DisabledSkillsProjectOverride.optional(),
      }),
    )
    .optional(),
  providerDisplayNamesMigrated: z.boolean().optional(),
  githubStarPromptDismissed: z.boolean().optional(),
  idleCompaction: forwardCompatibleLiteral(["onReturn", "beforeCacheExpires", "off"]).optional(),
  /** Clients hide threads with these tags while `hideTaggedThreads` is on. Non-string entries drop alone. */
  hiddenThreadTags: z
    .array(z.unknown())
    .transform((values) => values.filter((value): value is string => typeof value === "string"))
    .optional(),
  hideTaggedThreads: z.boolean().optional(),
  /** Pass it as `modelFilter` to `server.getUsageSummary`. An invalid value reads as absent. */
  usageModelFilter: UsageModelFilter.optional().catch(undefined),
  /** Hold an OS sleep inhibitor while any run is active. Absent from older servers. */
  keepAwakeWhileAgentsWork: z.boolean().optional(),
  /** New T3 Connect device keys wait for approval. Absent from older servers. */
  requireConnectDeviceApproval: z.boolean().optional(),
  enablePreviewTunnel: z.boolean().optional(),
  environmentName: EnvironmentName.optional(),
  usageHistoryRetentionDays: z.union([PositiveInt, z.literal("unlimited")]).optional(),
  /** The appearance clients apply once per `defaultAppearanceSetAt`; empty sets none. */
  defaultAppearance: forwardCompatibleLiteral(["", "light", "dark", "system"]).optional(),
  defaultAppearanceSetAt: z.string().max(64).optional(),
  /** Sidebar layout clients adopt once per set. Empty uses the stock layout. */
  defaultSidebarRowLayout: z.record(z.string(), z.array(z.string())).optional(),
  defaultSidebarRowLayoutSetAt: z.string().max(64).optional(),
  /** Hosts the add and publish project pickers offer, by kind. */
  offeredSourceControlProviders: z.record(z.string(), z.boolean()).optional(),
  /** When agents report feedback to the T3 team. Absent from older servers; reads as `off` there. */
  agentFeedback: z.looseObject({ mode: AgentFeedbackMode }).optional(),
  deleteOldToolCalls: z.boolean().optional(),
  eagerMcpServers: z.array(z.string()).optional(),
  telemetryTier: TelemetryTier.optional(),
  telemetryTierUpdatedAt: IsoDateTime.optional(),
  /** Beta: durable workflows from the T3 home's workflows folder run only while this is on. */
  workflowsEnabled: z.boolean().optional(),
  /** Skipped top-level runs kept per workflow; older ones are deleted. */
  workflowSkippedRunsKept: NonNegativeInt.optional(),
});
export type ServerSettings = z.infer<typeof ServerSettings>;
const FullServerSettingsUpdateResult = ServerSettings.refine(
  (settings) => settings["_tag"] !== "SparseServerSettings",
  { message: "Expected a full settings reply." },
);
export { FullServerSettingsUpdateResult };
export const ServerSettingsUpdateResult = z.union([
  SparseServerSettingsReply,
  FullServerSettingsUpdateResult,
]);
export type ServerSettingsUpdateResult = z.infer<typeof ServerSettingsUpdateResult>;

/** The boolean `T3CODE_FEATURE_FLAGS` a server started with. Unset flags are off. */
export const ServerFeatureFlags = z.looseObject({
  secretProviders: z.boolean().optional(),
  /** Renderer selection reported by older servers. */
  tanstackSource: z.boolean().optional(),
});
export type ServerFeatureFlags = z.infer<typeof ServerFeatureFlags>;
export const ServerDirectEndpointKind = forwardCompatibleLiteral(["lan", "tailnet"]);
export type ServerDirectEndpointKind = z.infer<typeof ServerDirectEndpointKind>;
export const ServerDirectEndpoint = z.looseObject({
  kind: ServerDirectEndpointKind,
  httpBaseUrl: TrimmedNonEmptyString,
});
export type ServerDirectEndpoint = z.infer<typeof ServerDirectEndpoint>;
export const ServerEventLoopStall = z.looseObject({
  detectedAt: IsoDateTime,
  durationMs: NonNegativeInt,
  loadAverage: z.number().optional(),
  cpuCount: PositiveInt,
});
export type ServerEventLoopStall = z.infer<typeof ServerEventLoopStall>;
export const ServerConfig = z.looseObject({
  /** Present on the config stream when the subscriber asks for host pressure. */
  hostPressure: HostPressure.optional(),
  environment: ExecutionEnvironmentDescriptor,
  auth: ServerAuthDescriptor,
  cwd: TrimmedNonEmptyString,
  /** The machine's own name, which file URIs from its shells may carry. Older servers omit it. */
  hostname: z.string().optional(),
  /** The server user's home folder for file links beginning with `~/`. */
  homeDirectory: z.string().optional(),
  keybindingsConfigPath: TrimmedNonEmptyString,
  keybindings: ResolvedKeybindingsConfig,
  issues: ServerConfigIssues,
  providers: ServerProviders,
  availableEditors: forwardCompatibleArray(EditorId),
  remoteOpenTargets: forwardCompatibleArray(RemoteOpenTarget).optional(),
  directEndpoints: forwardCompatibleArray(ServerDirectEndpoint).optional(),
  observability: ServerObservability,
  settings: ServerSettings,
  shellResumeCompletionMarker: z.boolean().optional(),
  /**
   * The shell can leave idle subagent children out of snapshots, and
   * `orchestration.getThreadFamily` and `orchestration.getWorktreeThreadIds` serve those rows.
   */
  shellThreadFamilies: z.boolean().optional(),
  /** The server answers `orchestration.getThreadLinkMetadata`. */
  threadLinkMetadata: z.boolean().optional(),
  /**
   * The shell can leave older settled threads out of snapshots, and
   * `orchestration.getOlderSettledThreads` serves them.
   */
  shellOlderSettled: z.boolean().optional(),
  shellRevealInFileManager: z.boolean().optional(),
  shellRevealInFileManagerKind: FileManagerRevealKind.optional(),
  threadResumeCompletionMarker: z.boolean().optional(),
  threadSnapshotPagination: z.boolean().optional(),
  /** The server answers `orchestration.searchThread`; progressive adds its streaming form. */
  threadFind: z.boolean().optional(),
  threadFindProgressive: z.boolean().optional(),
  /** The server supplies skill labels when the caller omits them from thread search. */
  threadFindServerSkills: z.boolean().optional(),
  featureFlags: ServerFeatureFlags.optional(),
  /** Settings patches may carry `secretProviders`. Older servers drop the key without an error. */
  secretProviderSettings: z.boolean().optional(),
  /** Secret settings may point at a secret provider. Older servers drop the reference. */
  secretReferences: z.boolean().optional(),
  /** A secret request may be answered with a secret provider reference. */
  secretRequestReferences: z.boolean().optional(),
  /** The server supports keeping pasted secrets out of the conversation. */
  pastedSecretFiles: z.boolean().optional(),
  pastedSecretReferences: z.boolean().optional(),
  /**
   * Folder behind the environment's Scratch project. Present only when the
   * server answers `projects.ensureScratch` and its data directory is outside
   * a Git checkout.
   */
  scratchWorkspaceRoot: TrimmedNonEmptyString.optional(),
  /** Folder that holds projects started from just a name (`projects.createNew`). */
  newProjectsRoot: TrimmedNonEmptyString.optional(),
  lastEventLoopStall: ServerEventLoopStall.optional(),
  /**
   * The host's clock when it built the config, for elapsed times against host timestamps. Only
   * a subscription's first snapshot is fresh; later snapshots may repeat it.
   */
  serverTime: IsoDateTime.optional(),
  environmentThemes: z.array(EnvironmentTheme).optional(),
  usageLimitSources: UsageLimitSourceSnapshots.optional(),
  /** Present when an administrator's policy file manages the environment. */
  managedPolicy: ManagedPolicySummary.optional(),
});
export type ServerConfig = z.infer<typeof ServerConfig>;
export const ServerConfigEnvironmentThemesUpdatedPayload = z.looseObject({
  themes: z.array(EnvironmentTheme),
});
export type ServerConfigEnvironmentThemesUpdatedPayload = z.infer<
  typeof ServerConfigEnvironmentThemesUpdatedPayload
>;
export const ServerConfigStreamEnvironmentThemesUpdatedEvent = z.looseObject({
  version: z.literal(1),
  type: z.literal("environmentThemesUpdated"),
  payload: ServerConfigEnvironmentThemesUpdatedPayload,
});
export type ServerConfigStreamEnvironmentThemesUpdatedEvent = z.infer<
  typeof ServerConfigStreamEnvironmentThemesUpdatedEvent
>;
export const ServerConfigKeybindingsUpdatedPayload = z.looseObject({
  keybindings: ResolvedKeybindingsConfig,
  issues: ServerConfigIssues,
  overridesOnly: z.literal(true).optional(),
});
export type ServerConfigKeybindingsUpdatedPayload = z.infer<
  typeof ServerConfigKeybindingsUpdatedPayload
>;
export const ServerConfigStreamKeybindingsUpdatedEvent = z.looseObject({
  version: z.literal(1),
  type: z.literal("keybindingsUpdated"),
  payload: ServerConfigKeybindingsUpdatedPayload,
});
export type ServerConfigStreamKeybindingsUpdatedEvent = z.infer<
  typeof ServerConfigStreamKeybindingsUpdatedEvent
>;
export const ServerConfigProviderStatusesPayload = z.looseObject({
  providers: ServerProviders,
  modelCapabilityProfiles: ModelCapabilityProfiles.optional(),
});
export type ServerConfigProviderStatusesPayload = z.infer<
  typeof ServerConfigProviderStatusesPayload
>;
export const ServerConfigStreamProviderStatusesEvent = z.looseObject({
  version: z.literal(1),
  type: z.literal("providerStatuses"),
  payload: ServerConfigProviderStatusesPayload,
});
export type ServerConfigStreamProviderStatusesEvent = z.infer<
  typeof ServerConfigStreamProviderStatusesEvent
>;
/** Sent instead of `providerStatuses` to a subscriber that asked for `providerStatusDeltas`. */
export const ServerConfigStreamProviderStatusDeltasEvent = z.looseObject({
  version: z.literal(1),
  type: z.literal("providerStatusDeltas"),
  payload: ServerConfigProviderStatusDeltasPayload,
});
export type ServerConfigStreamProviderStatusDeltasEvent = z.infer<
  typeof ServerConfigStreamProviderStatusDeltasEvent
>;
export const ServerConfigSettingsUpdatedPayload = z.looseObject({
  settings: ServerSettings,
  ...TelemetryStatusFields,
});
export type ServerConfigSettingsUpdatedPayload = z.infer<typeof ServerConfigSettingsUpdatedPayload>;
export const ServerConfigStreamSettingsUpdatedEvent = z.looseObject({
  version: z.literal(1),
  type: z.literal("settingsUpdated"),
  payload: ServerConfigSettingsUpdatedPayload,
});
export type ServerConfigStreamSettingsUpdatedEvent = z.infer<
  typeof ServerConfigStreamSettingsUpdatedEvent
>;
export const ServerConfigStreamSnapshotEvent = z.looseObject({
  version: z.literal(1),
  type: z.literal("snapshot"),
  config: ServerConfig,
});
export type ServerConfigStreamSnapshotEvent = z.infer<typeof ServerConfigStreamSnapshotEvent>;
export const ServerConfigUsageLimitSourcesUpdatedPayload = z.looseObject({
  sources: UsageLimitSourceSnapshots,
});
export type ServerConfigUsageLimitSourcesUpdatedPayload = z.infer<
  typeof ServerConfigUsageLimitSourcesUpdatedPayload
>;
export const ServerConfigStreamUsageLimitSourcesUpdatedEvent = z.looseObject({
  version: z.literal(1),
  type: z.literal("usageLimitSourcesUpdated"),
  payload: ServerConfigUsageLimitSourcesUpdatedPayload,
});
export type ServerConfigStreamUsageLimitSourcesUpdatedEvent = z.infer<
  typeof ServerConfigStreamUsageLimitSourcesUpdatedEvent
>;
const CompactServerConfigFull = ServerConfig.extend({
  modelCapabilityProfiles: ModelCapabilityProfiles.optional(),
  keybindingsOverridesOnly: z.literal(true).optional(),
});
export const CompactServerConfig = z.union([
  CompactServerConfigFull.extend({ sparseSettings: SparseServerSettings.optional() }),
  CompactServerConfigFull.extend({
    settings: ServerSettings.optional(),
    sparseSettings: SparseServerSettings,
  }),
]);
export type CompactServerConfig = z.infer<typeof CompactServerConfig>;

export const ServerConfigStreamCompactSnapshotEvent = z.looseObject({
  version: z.literal(1),
  type: z.literal("compactSnapshot"),
  config: CompactServerConfig,
});
export type ServerConfigStreamCompactSnapshotEvent = z.infer<
  typeof ServerConfigStreamCompactSnapshotEvent
>;

export const ServerConfigStreamHostPressureUpdatedEvent = z.looseObject({
  version: z.literal(1),
  type: z.literal("hostPressureUpdated"),
  payload: HostPressure,
});
export type ServerConfigStreamHostPressureUpdatedEvent = z.infer<
  typeof ServerConfigStreamHostPressureUpdatedEvent
>;

export const ServerConfigStreamDiscoveryUpdatedEvent = z.looseObject({
  version: z.literal(1),
  type: z.literal("discoveryUpdated"),
  payload: ServerConfig.pick({
    availableEditors: true,
    shellRevealInFileManager: true,
    shellRevealInFileManagerKind: true,
    remoteOpenTargets: true,
    directEndpoints: true,
  }).partial(),
});
export type ServerConfigStreamDiscoveryUpdatedEvent = z.infer<
  typeof ServerConfigStreamDiscoveryUpdatedEvent
>;

/** The caller's cached config is current. Volatile fields can still be refreshed. */
export const ServerConfigStreamSnapshotUnchangedEvent = z.looseObject({
  version: z.literal(1),
  type: z.literal("snapshotUnchanged"),
  serverTime: IsoDateTime.optional(),
  lastEventLoopStall: ServerEventLoopStall.optional(),
  providerCheckStamps: forwardCompatibleArray(ServerProviderCheckStamp).optional(),
});
export type ServerConfigStreamSnapshotUnchangedEvent = z.infer<
  typeof ServerConfigStreamSnapshotUnchangedEvent
>;

export const ServerConfigStreamEvent = taggedUnionWithUnknown("type", [
  ServerConfigStreamSnapshotEvent,
  ServerConfigStreamCompactSnapshotEvent,
  ServerConfigStreamSnapshotUnchangedEvent,
  ServerConfigStreamHostPressureUpdatedEvent,
  ServerConfigStreamKeybindingsUpdatedEvent,
  ServerConfigStreamProviderStatusesEvent,
  ServerConfigStreamProviderStatusDeltasEvent,
  ServerConfigStreamSettingsUpdatedEvent,
  ServerConfigStreamSettingsPatchedEvent,
  ServerConfigStreamDiscoveryUpdatedEvent,
  ServerConfigStreamCheckStampsUpdatedEvent,
  ServerConfigStreamEnvironmentThemesUpdatedEvent,
  ServerConfigStreamUsageLimitSourcesUpdatedEvent,
]);
export type ServerConfigStreamEvent = z.infer<typeof ServerConfigStreamEvent>;
export const ServerProviderUpdatedPayload = z.looseObject({ providers: ServerProviders });
export type ServerProviderUpdatedPayload = z.infer<typeof ServerProviderUpdatedPayload>;

export { ServerProvider, ServerProviders } from "./provider.ts";
export {
  ProviderRuntimeModeLimit,
  ProviderRuntimeModeLimitReason,
  ProviderRuntimeModeLimitsInput,
  ProviderRuntimeModeLimitsResult,
} from "./providerRuntimeModeLimits.ts";
export * from "./databaseStorage.ts";
export * from "./serverLifecycle.ts";
