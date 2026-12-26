// ---
// relationships:
//   implements: library-facades
// ---
import { z } from "zod";

import {
  GitRefName,
  EnvironmentId,
  PositiveInt,
  TrimmedNonEmptyString,
  TrimmedString,
  forwardCompatibleLiteral,
} from "./common.ts";

/** The orchestration wire protocol this client speaks; the server refuses others. */
export const ORCHESTRATION_PROTOCOL_VERSION = 2;
export const ORCHESTRATION_PROTOCOL_VERSION_TEXT = "2";
/** Query parameter on the `/ws` upgrade that names the protocol. */
export const ORCHESTRATION_PROTOCOL_QUERY_PARAM = "orchestrationProtocol";
/** Header on orchestration HTTP routes that names the protocol. */
export const ORCHESTRATION_PROTOCOL_HEADER = "x-t3-orchestration-protocol";
/** Query parameter on the `/ws` upgrade that lists the wire shapes a client understands, comma-separated. */
export const CLIENT_CAPABILITIES_QUERY_PARAM = "clientCapabilities";
/**
 * Secret settings fields may hold a secret provider reference in place of a
 * string. A client that omits it sees a reference as a saved, redacted secret.
 */
export const SETTINGS_SECRET_REFERENCES_CAPABILITY = "settingsSecretReferences";
/** Usage limit sources may be of kind `http`, not only `cliproxy`; without it they are left out. */
export const HTTP_USAGE_LIMIT_SOURCES_CAPABILITY = "httpUsageLimitSources";

export const ExecutionEnvironmentPlatformOs = z.enum(["darwin", "linux", "windows", "unknown"]);
export type ExecutionEnvironmentPlatformOs = z.infer<typeof ExecutionEnvironmentPlatformOs>;

export const ExecutionEnvironmentPlatformArch = z.enum(["arm64", "x64", "other"]);
export type ExecutionEnvironmentPlatformArch = z.infer<typeof ExecutionEnvironmentPlatformArch>;

export const ExecutionEnvironmentPlatform = z.looseObject({
  os: ExecutionEnvironmentPlatformOs,
  arch: ExecutionEnvironmentPlatformArch,
  machine: z.string().optional(),
});
export type ExecutionEnvironmentPlatform = z.infer<typeof ExecutionEnvironmentPlatform>;

/** Empty uses the machine name in the environment descriptor. */
export const EnvironmentName = TrimmedString.max(64);

export const ThreadEnvMode = forwardCompatibleLiteral(["local", "worktree"]);
export type ThreadEnvMode = z.infer<typeof ThreadEnvMode>;

/** Not trimmed: a path that differs from the installed one would name the wrong home. */
const InstalledPath = z.string().min(1);

/**
 * A launcher script (or legacy symlink) into a downloaded runtime under `baseDir`, as the install
 * script and `t3 update` leave it. Both paths are required, as upstream requires them.
 */
export const T3LauncherServerInstallation = z.looseObject({
  kind: z.literal("t3-launcher"),
  launcher: InstalledPath,
  baseDir: InstalledPath,
});
export type T3LauncherServerInstallation = z.infer<typeof T3LauncherServerInstallation>;

/** A package runner or npm install; `npm-global` names its `prefix`. A newer kind reads here. */
const PackageServerInstallation = z.looseObject({
  kind: forwardCompatibleLiteral(["npx", "pnpm-dlx", "bunx", "npm-global"]).refine(
    (kind) => kind !== "t3-launcher",
    "A t3-launcher installation names its launcher and baseDir.",
  ),
  prefix: TrimmedNonEmptyString.optional(),
});

/** How the server was installed. Narrow a launcher install with `isT3LauncherInstallation`. */
export const ServerInstallation = z.union([
  T3LauncherServerInstallation,
  PackageServerInstallation,
]);
export type ServerInstallation = z.infer<typeof ServerInstallation>;

/** A launcher install, with both of its paths typed. */
export function isT3LauncherInstallation(
  installation: ServerInstallation,
): installation is T3LauncherServerInstallation {
  return installation.kind === "t3-launcher";
}

export const ExecutionEnvironmentCapabilities = z.looseObject({
  repositoryIdentity: z.boolean().default(false),
  accessTokenRenewal: z.boolean().optional(),
  sessionKeyPairing: z.boolean().optional(),
  connectionProbe: z.boolean().optional(),
  textGeneratorUpdates: z.boolean().optional(),
  agentMcpServerUpdates: z.boolean().optional(),
  attachmentUploads: z.boolean().optional(),
  questionAttachments: z.boolean().optional(),
  fileAttachments: z
    .looseObject({
      maxUploadBytes: z.number().int().min(1),
      tailscalePeer: z.literal(true).optional(),
    })
    .optional(),
  inlineMessageContext: z.boolean().optional(),
  /** Server publishes environment themes through configuration streams. */
  environmentThemes: z.boolean().optional(),
  /** Server streams quota from configured usage-limit sources. */
  usageLimitSources: z.boolean().optional(),
  /** Server persists custom model rates and applies them to usage summaries. */
  usagePriceOverrides: z.boolean().optional(),
  /** Server maps model names through configured usage aliases. */
  usageModelAliases: z.boolean().optional(),
  /** Server supports pinning threads. */
  threadPinning: z.boolean().optional(),
  threadPinReorder: z.boolean().optional(),
  threadActiveReorder: z.boolean().optional(),
  threadAutoSettleOptOut: z.boolean().optional(),
  /** Server answers `projects.createFromThread`. */
  threadProjectFromScratch: z.boolean().optional(),
  threadTitleRegeneration: z.boolean().optional(),
  threadPullRequestLinking: z.boolean().optional(),
  threadPullRequests: z.boolean().optional(),
  pullRequestChecks: z.boolean().optional(),
  pullRequests: z.boolean().optional(),
  threadSnooze: z.boolean().optional(),
  threadRestartContinuation: z.boolean().optional(),
  projectSettingsOverrides: z.boolean().optional(),
  projectProviderInstanceOverrides: z.boolean().optional(),
  projectCloneTracking: z.boolean().optional(),
  /** Server keeps `pinned` and `archived` from `project.update`. Older servers drop them. */
  projectOrganization: z.boolean().optional(),
  environmentIcon: z.boolean().optional(),
  environmentName: z.boolean().optional(),
  requiredWorktreeBootstrap: z.boolean().optional(),
  worktreeLaunchWithoutBaseRef: z.boolean().optional(),
  commandOutputStreaming: z.boolean().optional(),
  ignoredFileListing: z.boolean().optional(),
  /** `projects.listIgnoredFiles` honors `query`. Older servers ignore it. */
  ignoredFileSearch: z.boolean().optional(),
  windowsDrivePaths: z.boolean().optional(),
  databaseStorage: z.boolean().optional(),
  storageCleanup: z.boolean().optional(),
  storageCleanupRun: z.boolean().optional(),
  otlpEndpointCheck: z.boolean().optional(),
  /** Server answers `server.checkSecretSource`. */
  secretSourceCheck: z.boolean().optional(),
  pullRequestStackActions: z.boolean().optional(),
  agentActivityPublishing: z.boolean().optional(),
  serverSelfUpdate: forwardCompatibleLiteral([
    "boot-service",
    "respawn",
    "desktop-managed",
  ]).optional(),
  serverSelfUpdateProgress: z.boolean().optional(),
  /** Server honors `stageOnly` on an update: it prepares the release without restarting. */
  serverUpdateStaging: z.boolean().optional(),
  serverUpdateThreadContinuation: z.boolean().optional(),
  desktopAppUpdate: z.boolean().optional(),
  threadSettlement: z.boolean().optional(),
  threadVisitedTracking: z.boolean().optional(),
  threadPullRequestWatch: z.boolean().optional(),
  serverResolvedCommandContext: z.boolean().optional(),
  threadStop: z.boolean().optional(),
  serverBrowser: z.boolean().optional(),
  projectWorktreeCleanup: z.boolean().optional(),
  settledWorktreeCleanup: z.boolean().optional(),
  worktreesDirectory: z.boolean().optional(),
  /** Sent by servers that honor the `fastWorktreeCheckout` setting. */
  fastWorktreeCheckout: z.boolean().optional(),
  /** Server answers `subscribeVcsBranch`. */
  vcsBranchStatus: z.boolean().optional(),
  /** Server honors `modelCatalogOnly`. Older servers probe every provider. */
  modelCatalogRefresh: z.boolean().optional(),
  /** Server evaluates merge and inactivity settlement without a client. */
  threadAutoSettlement: z.boolean().optional(),
  /** Server can exclude pull-request-linked threads from inactivity settlement. */
  threadAutoSettlementScope: z.boolean().optional(),
  serverInstallation: ServerInstallation.optional().catch(undefined),
  /** Server answers `server.getNpmRelease` from its configured npm registry. */
  npmReleaseLookup: z.boolean().optional(),
  /** Server answers `server.prepareTriage`. */
  triage: z.boolean().optional(),
  /** Server accepts `{ type: "once" }` scheduled tasks. Older servers reject them on save. */
  oneTimeSchedules: z.boolean().optional(),
  /** Server honors `workspaceSnapshotsOnDemand`. Older servers still send every snapshot. */
  providerWorkspaceSnapshotsOnDemand: z.boolean().optional(),
  /** Server links to other environments, and its agents can work in them. */
  peerLinks: z.boolean().optional(),
  threadHandoffBlocked: z.boolean().optional(),
  threadGroups: z.boolean().optional(),
  /** Server's `/mcp` narrows an OAuth client's modes from `T3-Mode-Limit`. A peer needs it to link. */
  mcpModeLimitHeader: z.boolean().optional(),
  /** Work a linked environment starts here stays within its link. A peer needs it to link. */
  linkFence: z.boolean().optional(),
  /** Serves a thread's stream, history pages and items to a link's session (`peerLinks.subscribeThread` there). */
  linkThreadStream: z.boolean().optional(),
  /** A full-access link can ask this server for a one-time pairing credential (`peerLinks.pairClient`). */
  linkClientPairing: z.boolean().optional(),
  /** The same pairing also mints a code for a link from another environment (`peerLinks.pairLink`). */
  linkPairingForLink: z.boolean().optional(),
  runScopedThreadWait: z.boolean().optional(),
  /** Server mints pairing codes that approve one agent sign-in at a set level (`AUTO-…`). */
  mcpApprovalCodes: z.boolean().optional(),
  /** Agent sign-ins on the server's T3 Connect address are approved on the hosted app, without a code. */
  mcpHostedApproval: z.boolean().optional(),
  /** Server honors `freshContext` on sends. Older servers keep the old context. */
  freshContext: z.boolean().optional(),
  /** Server saves and runs a scheduled task's `threadMode`. Older servers ignore it. */
  scheduledTaskThreadModes: z.boolean().optional(),
  scheduledTaskSendMode: z.boolean().optional(),
  scheduledTaskGateScripts: z.boolean().optional(),
  /** Server can transcribe 16 kHz mono PCM audio on the environment machine (`voice.transcribe`). */
  voiceTranscription: z.boolean().optional(),
  /** Server forwards recordings to cloud speech providers (`voice.transcribeCloud`). */
  cloudVoiceTranscription: z.boolean().optional(),
  voicePcm16: z.boolean().optional(),
  /** Side chats: hidden `lineage.sideChat` forks. Older servers ignore the fork flag. */
  sideChats: z.boolean().optional(),
  /** Server answers `orchestration.forceStopThread`. */
  threadForceStop: z.boolean().optional(),
  /** Absent on older servers and on Windows hosts, which cannot stop a discovered server. */
  localServerStop: z.boolean().optional(),
  /** The desktop app switches update tracks when a server update request names one. */
  desktopAppChannelSwitch: z.boolean().optional(),
  /**
   * The server config's flags of the same names, here so a client can load the shell snapshot
   * before the socket opens. A server that names them answers the snapshot's `resumeFrom`.
   */
  shellThreadFamilies: z.boolean().optional(),
  shellOlderSettled: z.boolean().optional(),
  threadWorkspaceMoves: z.boolean().optional(),
  threadImport: z.boolean().optional(),
  htmlPreviewTheme: z.boolean().optional(),
  hostPressure: z.boolean().optional(),
  /** Server answers `pullRequests.subscribeLinkedThreadRefreshes`; older servers need polling. */
  linkedThreadRefreshes: z.boolean().optional(),
  /** Honors the `agentFeedback` setting; older servers drop it. */
  agentFeedback: z.boolean().optional(),
  deleteOldToolCalls: z.boolean().optional(),
  projectMcpServerEdits: z.boolean().optional(),
  createWorktreeAhead: z.boolean().optional(),
  base64FileTransfer: z.boolean().optional(),
  /** `passthrough` accepts cloud M4A uploads. `decode` also accepts them for local transcription. */
  voiceM4a: forwardCompatibleLiteral(["passthrough", "decode"]).optional(),
  wrappedHistory: z.boolean().optional(),
  telemetryTiers: z.boolean().optional(),
  reviewFileGroups: z.boolean().optional(),
  /** The environment follows the relay's mint key manifests automatically. */
  cloudMintKeyManifests: z.boolean().optional(),
  issues: z.boolean().optional(),
  issueLinkedThreads: z.boolean().optional(),
  gitLabIssueSummaries: z.boolean().optional(),
  /** Keeps more than one account per standalone issue tracker; older servers keep one. */
  issueTrackerAccounts: z.boolean().optional(),
  previewTunnelSetting: z.boolean().optional(),
  peerLinkPairingCodes: z.boolean().optional(),
  /** Maximum WebSocket chunk acknowledgement window when the client opts in. */
  wsAckWindow: PositiveInt.optional(),
});
export type ExecutionEnvironmentCapabilities = z.infer<typeof ExecutionEnvironmentCapabilities>;

export const ExecutionEnvironmentDescriptor = z.looseObject({
  environmentId: EnvironmentId,
  label: TrimmedNonEmptyString,
  platform: ExecutionEnvironmentPlatform,
  serverVersion: TrimmedNonEmptyString,
  /** Orchestration wire version; absent on hosts from before explicit negotiation. */
  orchestrationProtocolVersion: z.number().int().optional(),
  /** Highest migration this server's database holds; absent on older servers. */
  databaseMigration: z.number().int().optional(),
  /** Absent until the server has measured two days of uptime. */
  alwaysOn: z.boolean().optional(),
  capabilities: ExecutionEnvironmentCapabilities,
});
export type ExecutionEnvironmentDescriptor = z.infer<typeof ExecutionEnvironmentDescriptor>;

/** The checkout's own remote when it names a different repository than the canonical one. */
export const RepositoryOrigin = z.looseObject({
  canonicalKey: TrimmedNonEmptyString,
  remoteUrl: TrimmedNonEmptyString.optional(),
  displayName: TrimmedNonEmptyString.optional(),
});
export type RepositoryOrigin = z.infer<typeof RepositoryOrigin>;

export const RepositoryIdentityLocator = z.looseObject({
  source: z.literal("git-remote"),
  remoteName: GitRefName,
  remoteUrl: TrimmedNonEmptyString,
});
export type RepositoryIdentityLocator = z.infer<typeof RepositoryIdentityLocator>;

export const RepositoryIdentity = z.looseObject({
  canonicalKey: TrimmedNonEmptyString,
  locator: RepositoryIdentityLocator,
  webUrl: TrimmedNonEmptyString.optional(),
  rootPath: TrimmedNonEmptyString.optional(),
  displayName: TrimmedNonEmptyString.optional(),
  provider: TrimmedNonEmptyString.optional(),
  owner: TrimmedNonEmptyString.optional(),
  name: TrimmedNonEmptyString.optional(),
  origin: RepositoryOrigin.optional(),
});
export type RepositoryIdentity = z.infer<typeof RepositoryIdentity>;
