// ---
// relationships:
//   implements: library
// ---
/**
 * The settings mutation. Mirrors `ServerSettingsPatch` in
 * `packages/contracts/src/settings.ts` and `ProviderInstanceMutation` in
 * `providerInstance.ts`. Every key is optional and has no default, so that a
 * patch sends only what the caller set. Lists are closed: a value of a newer
 * server goes through `rpc.callRaw`.
 */
import { z } from "zod";
import {
  DisabledSkills,
  McpServerConfig,
  McpServerName,
  McpServerProjectOverride,
} from "./agentTools.ts";
import type { AuthEnvironmentScope } from "./auth.ts";
import { ProjectId, ProviderInstanceId, ProviderSlug, TrimmedNonEmptyString } from "./common.ts";
import { EasDeviceHosts, SimlockDeviceHosts, SshDeviceHosts } from "./deviceHosts.ts";
import { EnvironmentName } from "./environment.ts";
import { ModelSelection } from "./orchestration/model.ts";
import {
  ProviderInstanceConfig,
  ProviderInstanceMutation,
  SecretProviderConfig,
  SecretProviderSlug,
  SettingsSecretValue,
  containsSecretReference,
  UsageLimitSourceConfig,
} from "./providerInstance.ts";
import {
  BackgroundActivityOverrides,
  BackgroundActivityProfile,
  BranchNamingMode,
  EnvironmentMachineKind,
  IdleCompactionMode,
  Millis,
  ModelFavorite,
  ModelFavorites,
  ModelSelectionPatch,
  ProjectKey,
  ProjectScriptInput,
  ProjectSettingsOverride,
  ProviderModelPreferences,
  PullRequestMergeMethod,
  ResponseStreamingMode,
  RuntimeMode,
  SidebarAutoSettleAfterDays,
  SnoozePreset,
  StorageCleanupPatch,
  ThreadEnvMode,
  TrimmedString,
  UsageModelPriceOverride,
  WorktreeCleanupPatch,
  WorktreeSubmodules,
  WritingStylePatch,
} from "./settingsPatchFields.ts";
import { SpeechAcceleration, SpeechCustomWords, SpeechModelUnloadTimeout } from "./speech.ts";
import { TextGeneratorConfig, TextGeneratorUpdate } from "./textGenerator.ts";
import { CodexMcpToolApproval, MAX_WORKFLOW_SKIPPED_RUNS_KEPT } from "./server.ts";

/** Keys that the server treats as provider management in place of a settings write. */
const PROVIDER_PATCH_KEYS: ReadonlySet<string> = new Set([
  "providerInstances",
  "usageLimitSources",
  "secretProviders",
  "textGenerators",
  "mcpServers",
  "autoUpdateProviders",
]);

export const ServerSettingsPatch = z
  .looseObject({
    githubStarPromptDismissed: z.boolean(),
    /** Lets the server update eligible provider executables automatically. */
    autoUpdateProviders: z.boolean(),
    /** Settings write. At 1 GiB of used database space, stock can permanently delete eligible tool calls, output and reasoning after two idle days for subagent threads and tasks delegated from a linked environment. Other threads qualify after 30 idle days. It can also expire long tool inputs and outputs from before a compaction that is at least two days old. Messages, answers, failed steps, checkpoints and inline timeline items stay. */
    deleteOldToolCalls: z.boolean(),
    /** Legacy switch for servers before 0.1.18. */
    mcpGatewayEnabled: z.boolean(),
    /** Suppress notices for these MCP sign-ins in new threads. */
    dismissedMcpSignIns: z.array(z.string()),
    /** Skip these MCP servers from agent configurations. */
    disabledAgentMcpServers: z.array(z.string()),
    /** Settings write. Replaces the names of command servers started with each agent session. */
    eagerMcpServers: z.array(z.string()),
    /** Settings write. Changes one command server's startup without replacing the list. */
    setMcpServerEager: z.looseObject({ name: z.string(), eager: z.boolean() }),
    /** Switch one agent-configured MCP server off or back on without replacing the list. */
    setAgentMcpServerOff: z.looseObject({ name: z.string(), off: z.boolean() }),
    /** Match and revoke the remembered approvals. New approvals go through the originating request. */
    revokeCodexMcpToolApprovals: z.array(
      CodexMcpToolApproval.extend({
        server: z.enum(["t3-code", "t3-code-direct"]),
      }),
    ),
    /** Each entry replaces one server. Null removes it. */
    mcpServers: z.record(McpServerName, McpServerConfig.nullable()),
    disabledSkills: DisabledSkills,
    setModelFavorites: z.array(ModelFavorite.extend({ favorite: z.boolean() })),
    setModelsHidden: z.array(ModelFavorite.extend({ hidden: z.boolean() })),
    setProviderModelOrder: z.looseObject({
      provider: ProviderInstanceId,
      modelOrder: z.array(TrimmedString),
    }),
    favorites: ModelFavorites,
    providerModelPreferences: ProviderModelPreferences,
    /** Applied only while the server's preferences are still unset. */
    migrateModelPreferences: z
      .looseObject({
        favorites: ModelFavorites,
        providerModelPreferences: ProviderModelPreferences,
      })
      .partial(),
    worktreeCleanup: WorktreeCleanupPatch,
    storageCleanup: StorageCleanupPatch,
    worktreesDirectory: TrimmedString,
    /** macOS: clone new worktrees from a cached checkout. */
    fastWorktreeCheckout: z.boolean(),
    responseStreamingMode: ResponseStreamingMode,
    enableProviderUpdateChecks: z.boolean(),
    continueThreadsAfterServerUpdate: z.boolean(),
    /** Hold an OS sleep inhibitor while any run is active. */
    keepAwakeWhileAgentsWork: z.boolean(),
    /** New T3 Connect device keys wait for approval. Changing it needs `access:write`. */
    requireConnectDeviceApproval: z.boolean(),
    enablePreviewTunnel: z.boolean(),
    enableAgentBrowserAccess: z.boolean(),
    /** A literal key goes to the server's secret store; an empty string removes it. */
    cloudSpeechCredentials: z
      .looseObject({
        openai: SettingsSecretValue,
        xai: SettingsSecretValue,
        openrouter: SettingsSecretValue,
        elevenlabs: SettingsSecretValue,
      })
      .partial(),
    speechModelId: z.string(),
    speechAcceleration: SpeechAcceleration,
    speechModelUnloadTimeout: SpeechModelUnloadTimeout,
    speechProjectCustomWords: SpeechCustomWords,
    /** Null follows `textGenerationModelSelection`. */
    speechPostProcessingModelSelection: ModelSelection.nullable(),
    projectAgentBrowserAccessOverrides: z.record(ProjectKey, z.boolean().nullable()),
    defaultAutoPull: z.boolean(),
    defaultProjectScripts: z.array(ProjectScriptInput),
    projectScriptOverrides: z.record(ProjectKey, z.array(ProjectScriptInput).nullable()),
    projectAutoPullOverrides: z.record(ProjectKey, z.boolean().nullable()),
    defaultModelSelection: ModelSelection.nullable(),
    defaultRuntimeMode: RuntimeMode,
    fallbackModelSelection: ModelSelection.nullable(),
    /** Replaces each project's override set; null removes it. */
    projectSettingsOverrides: z.record(ProjectKey, ProjectSettingsOverride.nullable()),
    /** Remove one project MCP server while keeping other project settings. */
    removeProjectMcpServer: z.looseObject({ projectId: ProjectId, name: McpServerName }),
    /** Settings and provider management. A transport can run a command or contact an MCP endpoint. Sending a transport and omitting `eager` keeps any stored `eager` value. */
    setProjectMcpServer: z.looseObject({
      projectId: ProjectId,
      name: McpServerName,
      server: McpServerProjectOverride,
    }),
    enableAgentDeviceAccess: z.boolean(),
    enableDeviceSupport: z.boolean(),
    deviceOnboardingCompleted: z.boolean(),
    deviceHosts: SshDeviceHosts,
    easDeviceHosts: EasDeviceHosts,
    simlockDeviceHosts: SimlockDeviceHosts,
    /** Legacy switch for servers before 0.1.18. */
    simlockDeviceHostsEnabled: z.boolean(),
    sidebarAutoSettleAfterDays: SidebarAutoSettleAfterDays.nullable(),
    /** The older form of `idleCompaction`. */
    compactIdleThreads: z.union([z.boolean(), IdleCompactionMode]),
    idleCompaction: IdleCompactionMode,
    sidebarAutoSettleKeepPullRequests: z.boolean(),
    sidebarAutoSettleOnMerge: z.boolean(),
    autoResumeLimitedThreads: z.boolean(),
    snoozeLimitedThreads: z.boolean(),
    snoozePresets: z.array(SnoozePreset).max(8),
    /** Clients hide threads with these tags while `hideTaggedThreads` is on. */
    hiddenThreadTags: z.array(z.string()),
    hideTaggedThreads: z.boolean(),
    guestSharingEnabled: z.boolean(),
    /** Beta: enable thread groups across clients on this server. */
    threadGroupsEnabled: z.boolean(),
    /** Beta: run the durable workflows in the T3 home's workflows folder. Older servers drop it. */
    workflowsEnabled: z.boolean(),
    /** Skipped top-level runs kept per workflow; older ones are deleted. */
    workflowSkippedRunsKept: z.number().int().min(0).max(MAX_WORKFLOW_SKIPPED_RUNS_KEPT),
    /** When agents report feedback to the T3 team. Needs a server that advertises `agentFeedback`. */
    agentFeedback: z.looseObject({ mode: z.enum(["off", "on-request", "auto"]) }),
    /** Agents predict the next prompt after completed turns. */
    promptSuggestionsEnabled: z.boolean(),
    /** Beta: allow supported harnesses to compact thread context beside a turn. */
    backgroundCompactionEnabled: z.boolean(),
    backgroundActivity: z
      .looseObject({
        schemaVersion: z.literal(1),
        profile: z.enum(["balanced", "performance", "battery-saver", "custom"]),
        baseProfile: BackgroundActivityProfile,
        overrides: BackgroundActivityOverrides,
      })
      .partial(),
    automaticGitFetchInterval: Millis,
    providerHealthRefreshInterval: Millis,
    backgroundActivityProfile: BackgroundActivityProfile,
    environmentIcon: EnvironmentMachineKind.nullable(),
    environmentName: EnvironmentName,
    defaultThreadEnvMode: ThreadEnvMode.nullable(),
    newWorktreesStartFromOrigin: z.boolean(),
    worktreeSubmodules: WorktreeSubmodules.nullable(),
    addProjectBaseDirectory: TrimmedString,
    /** Clones default to `<addProjectBaseDirectory>/<host>/<owner>/<repo>`. */
    ghqCloneLayout: z.boolean(),
    textGenerationModelSelection: ModelSelectionPatch,
    threadTitleInstructions: TrimmedString,
    branchNamingMode: BranchNamingMode,
    branchNamePrefix: TrimmedString,
    branchNameInstructions: TrimmedString,
    removeAgentCreditsOnMerge: z.boolean(),
    sourceControlWritingStyle: WritingStylePatch,
    sourceControlWriterModelSelection: ModelSelection.nullable(),
    reviewGuidesEnabled: z.boolean(),
    reviewGuideModelSelection: ModelSelection.nullable(),
    reviewGuideInstructions: TrimmedString,
    pullRequestMergeMethod: PullRequestMergeMethod.nullable(),
    observability: z
      .looseObject({
        otlpTracesUrl: TrimmedString,
        otlpMetricsUrl: TrimmedString,
        otlpLogsUrl: TrimmedString,
      })
      .partial(),
    /**
     * Merges per host, replacing patched fields whole. Redaction markers keep a
     * secret; an empty secret removes it. A non-empty token map keeps the saved
     * tokens of hosts it omits; an empty map clears them all.
     */
    sourceControlHosts: z.record(z.string(), z.record(z.string(), z.unknown())),
    /** Hosts the add and publish project pickers offer, by kind. */
    offeredSourceControlProviders: z.record(z.string(), z.boolean()),
    /** Replaces the whole map. `providerInstanceMutation` changes one instance. */
    providerInstances: z.record(ProviderSlug, ProviderInstanceConfig),
    /** Merges per source; null removes one. */
    usageLimitSources: z.record(z.string(), UsageLimitSourceConfig.nullable()),
    secretProviders: z.record(SecretProviderSlug, SecretProviderConfig.nullable()),
    /** Merges per generator; null removes one. Ids share the provider instance namespace. */
    textGenerators: z.record(
      ProviderInstanceId,
      z.union([TextGeneratorConfig, TextGeneratorUpdate]).nullable(),
    ),
    usagePriceOverrides: z.record(TrimmedNonEmptyString, UsageModelPriceOverride.nullable()),
    usageModelAliases: z.record(TrimmedNonEmptyString, TrimmedNonEmptyString.nullable()),
    usageHistoryRetentionDays: z.union([z.number().int().positive(), z.literal("unlimited")]),
  })
  .partial();
export type ServerSettingsPatch = z.infer<typeof ServerSettingsPatch>;

export const ServerUpdateSettingsInput = z.looseObject({
  patch: ServerSettingsPatch,
  providerInstanceMutation: ProviderInstanceMutation.optional(),
  sparseResult: z.boolean().optional(),
  settingsDefaultsDigest: TrimmedNonEmptyString.optional(),
});
export type ServerUpdateSettingsInput = z.infer<typeof ServerUpdateSettingsInput>;

/** Settings controlled by access administrators. */
const ACCESS_PATCH_KEYS: ReadonlySet<string> = new Set([
  "requireConnectDeviceApproval",
  "enablePreviewTunnel",
]);

/**
 * The scopes the server requires, in its order: `settings:write` for any other
 * change or an empty patch with no mutation, `providers:manage` for provider
 * changes or secret references, and `access:write` for device approval and the preview tunnel.
 * Removing a secret provider needs `settings:write` too, since it also clears
 * the settings that read from it. A key this build does not know counts for none.
 *
 * T3 Code 0.1.12 also asks for `orchestration:operate` when a patch carries project scripts
 * (`defaultProjectScripts`, a script override, or a project's `defaultProjectScripts`). 0.1.11
 * does not, so this client leaves that rule to the server rather than refuse what 0.1.11 allows.
 */
export function requiredScopesForSettingsUpdate(
  input: ServerUpdateSettingsInput,
): readonly [AuthEnvironmentScope, ...AuthEnvironmentScope[]] {
  const keys = Object.entries(input.patch)
    .filter(([key, value]) => value !== undefined && Object.hasOwn(ServerSettingsPatch.shape, key))
    .map(([key]) => key);
  const changesProviders =
    input.providerInstanceMutation !== undefined ||
    input.patch.removeProjectMcpServer !== undefined ||
    input.patch.setProjectMcpServer !== undefined ||
    keys.some((key) => PROVIDER_PATCH_KEYS.has(key)) ||
    containsSecretReference(input.patch) ||
    Object.values(input.patch.projectSettingsOverrides ?? {}).some((entry) =>
      Object.values(entry?.mcpServers ?? {}).some((server) => server.transport !== undefined),
    );
  const removesSecretProvider = Object.values(input.patch.secretProviders ?? {}).some(
    (entry) => entry === null,
  );
  const changesAccess = keys.some((key) => ACCESS_PATCH_KEYS.has(key));
  const changesSettings =
    removesSecretProvider ||
    keys.some((key) => !PROVIDER_PATCH_KEYS.has(key) && !ACCESS_PATCH_KEYS.has(key));
  const scopes: AuthEnvironmentScope[] = [
    ...(changesSettings || (!changesProviders && !changesAccess)
      ? ["settings:write" as const]
      : []),
    ...(changesProviders ? ["providers:manage" as const] : []),
    ...(changesAccess ? ["access:write" as const] : []),
  ];
  const [first = "settings:write", ...rest] = scopes;
  return [first, ...rest];
}
