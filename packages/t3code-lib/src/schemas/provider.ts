// ---
// relationships:
//   implements: library
// ---
import { z } from "zod";
import {
  IsoDateTime,
  ProviderDriverKind,
  ProjectId,
  ProviderInstanceId,
  ProviderThreadId,
  ThreadId,
  TrimmedNonEmptyString,
  TurnId,
  forwardCompatibleArray,
  forwardCompatibleLiteral,
  taggedUnionWithUnknown,
} from "./common.ts";
export const RuntimeMode = forwardCompatibleLiteral([
  "approval-required",
  "auto-accept-edits",
  "auto",
  "full-access",
]);
export type RuntimeMode = z.infer<typeof RuntimeMode>;

export const ProviderSessionStatus = forwardCompatibleLiteral([
  "connecting",
  "ready",
  "running",
  "error",
  "closed",
]);
export type ProviderSessionStatus = z.infer<typeof ProviderSessionStatus>;
export const ProviderSession = z.looseObject({
  provider: ProviderDriverKind,
  providerInstanceId: ProviderInstanceId.optional(),
  status: ProviderSessionStatus,
  runtimeMode: RuntimeMode,
  cwd: TrimmedNonEmptyString.optional(),
  model: TrimmedNonEmptyString.optional(),
  threadId: ThreadId,
  resumeCursor: z.unknown().optional(),
  activeTurnId: TurnId.optional(),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
  lastError: TrimmedNonEmptyString.optional(),
});
export type ProviderSession = z.infer<typeof ProviderSession>;
export const ProviderOptionDescriptorBase = {
  id: TrimmedNonEmptyString,
  label: TrimmedNonEmptyString,
  description: TrimmedNonEmptyString.optional(),
};
export const BooleanProviderOptionDescriptor = z.looseObject({
  ...ProviderOptionDescriptorBase,
  type: z.literal("boolean"),
  currentValue: z.boolean().optional(),
  role: forwardCompatibleLiteral(["mode"]).optional(),
});
export type BooleanProviderOptionDescriptor = z.infer<typeof BooleanProviderOptionDescriptor>;
export const ProviderOptionChoice = z.looseObject({
  id: TrimmedNonEmptyString,
  label: TrimmedNonEmptyString,
  description: TrimmedNonEmptyString.optional(),
  isDefault: z.boolean().optional(),
});
export type ProviderOptionChoice = z.infer<typeof ProviderOptionChoice>;
export const SelectProviderOptionDescriptor = z.looseObject({
  ...ProviderOptionDescriptorBase,
  type: z.literal("select"),
  options: z.array(ProviderOptionChoice),
  currentValue: TrimmedNonEmptyString.optional(),
  promptInjectedValues: z.array(TrimmedNonEmptyString).optional(),
  /** Identifies the agent's reasoning control or its own session mode. */
  role: forwardCompatibleLiteral(["reasoning", "mode"]).optional(),
});
export type SelectProviderOptionDescriptor = z.infer<typeof SelectProviderOptionDescriptor>;
export const ProviderOptionDescriptor = taggedUnionWithUnknown("type", [
  SelectProviderOptionDescriptor,
  BooleanProviderOptionDescriptor,
]);
export type ProviderOptionDescriptor = z.infer<typeof ProviderOptionDescriptor>;
export const ModelCapabilities = z.looseObject({
  optionDescriptors: z.array(ProviderOptionDescriptor).optional(),
  optionProfileId: TrimmedNonEmptyString.optional(),
});
export type ModelCapabilities = z.infer<typeof ModelCapabilities>;

export const ModelCapabilityProfiles = z.record(
  TrimmedNonEmptyString,
  forwardCompatibleArray(ProviderOptionDescriptor),
);
export type ModelCapabilityProfiles = z.infer<typeof ModelCapabilityProfiles>;
export const ProviderOptionSelectionValue = z.union([TrimmedNonEmptyString, z.boolean()]);
export type ProviderOptionSelectionValue = z.infer<typeof ProviderOptionSelectionValue>;
export const ProviderOptionSelection = z.looseObject({
  id: TrimmedNonEmptyString,
  value: ProviderOptionSelectionValue,
});
export type ProviderOptionSelection = z.infer<typeof ProviderOptionSelection>;
export const ProviderOptionSelections = z.union([
  z.array(ProviderOptionSelection),
  z.record(z.string(), z.unknown()).transform((value) =>
    Object.entries(value).flatMap(([key, raw]): Array<{ id: string; value: string | boolean }> => {
      const id = key.trim();
      if (!id) return [];
      if (typeof raw === "boolean") return [{ id, value: raw }];
      if (typeof raw === "string" && raw.trim()) return [{ id, value: raw.trim() }];
      return [];
    }),
  ),
]);
export type ProviderOptionSelections = z.infer<typeof ProviderOptionSelections>;
export const ServerProviderAuthStatus = forwardCompatibleLiteral([
  "authenticated",
  "unauthenticated",
  "unknown",
]);
export type ServerProviderAuthStatus = z.infer<typeof ServerProviderAuthStatus>;
export const ServerProviderAuth = z.looseObject({
  action: z
    .looseObject({
      elicitationId: TrimmedNonEmptyString.max(256),
      url: z.string().max(2_048),
      message: z.string().max(1_024),
      createdAt: z.string().max(128).optional(),
      expiresAt: z.string().max(128).optional(),
    })
    .optional(),
  canLogout: z.boolean().optional(),
  status: ServerProviderAuthStatus,
  type: TrimmedNonEmptyString.optional(),
  label: TrimmedNonEmptyString.optional(),
  email: TrimmedNonEmptyString.optional(),
  subscriptionSharing: z.boolean().optional(),
  profileId: TrimmedNonEmptyString.optional(),
  /** The workspace or organization whose quota the login draws on. */
  workspaceId: TrimmedNonEmptyString.optional(),
  /** Origin of the custom endpoint the instance sends its requests to. */
  endpoint: TrimmedNonEmptyString.optional(),
  endpointUnknown: z.boolean().optional(),
});
export type ServerProviderAuth = z.infer<typeof ServerProviderAuth>;
export const ServerProviderAvailability = forwardCompatibleLiteral(["available", "unavailable"]);
export type ServerProviderAvailability = z.infer<typeof ServerProviderAvailability>;
export const ServerProviderContinuation = z.looseObject({ groupKey: TrimmedNonEmptyString });
export type ServerProviderContinuation = z.infer<typeof ServerProviderContinuation>;
export const ServerProviderModel = z.looseObject({
  slug: TrimmedNonEmptyString,
  name: TrimmedNonEmptyString,
  shortName: TrimmedNonEmptyString.optional(),
  subProvider: TrimmedNonEmptyString.optional(),
  aliases: z.array(TrimmedNonEmptyString).optional(),
  badge: forwardCompatibleLiteral(["new"]).optional(),
  isCustom: z.boolean(),
  isDefault: z.boolean().optional(),
  isLegacy: z.boolean().optional(),
  notice: TrimmedNonEmptyString.optional(),
  /** False when sessions can run the model but application text generation cannot. */
  supportsTextGeneration: z.boolean().optional(),
  supportsAudioInput: z.boolean().optional(),
  capabilities: ModelCapabilities.nullable(),
});
export type ServerProviderModel = z.infer<typeof ServerProviderModel>;
/** A model the installed provider version is too old to run; never selectable. */
export const ServerProviderUpdateRequiredModel = z.looseObject({
  slug: TrimmedNonEmptyString,
  name: TrimmedNonEmptyString,
  badge: forwardCompatibleLiteral(["new"]).optional(),
  minVersion: TrimmedNonEmptyString,
});
export const ServerProviderSkill = z.looseObject({
  name: TrimmedNonEmptyString,
  description: TrimmedNonEmptyString.optional(),
  path: TrimmedNonEmptyString,
  scope: TrimmedNonEmptyString.optional(),
  enabled: z.boolean(),
  displayName: TrimmedNonEmptyString.optional(),
  shortDescription: TrimmedNonEmptyString.optional(),
  userInvocationOnly: z.boolean().optional(),
  userInvocable: z.boolean().optional(),
});
export type ServerProviderSkill = z.infer<typeof ServerProviderSkill>;
export const ServerProviderSlashCommandInput = z.looseObject({ hint: TrimmedNonEmptyString });
export type ServerProviderSlashCommandInput = z.infer<typeof ServerProviderSlashCommandInput>;
export const ServerProviderSlashCommand = z.looseObject({
  name: TrimmedNonEmptyString,
  description: TrimmedNonEmptyString.optional(),
  input: ServerProviderSlashCommandInput.optional(),
});
export type ServerProviderSlashCommand = z.infer<typeof ServerProviderSlashCommand>;
export const ServerProviderState = forwardCompatibleLiteral([
  "ready",
  "warning",
  "error",
  "disabled",
]);
export type ServerProviderState = z.infer<typeof ServerProviderState>;
export const ServerProviderUpdateStatus = forwardCompatibleLiteral([
  "idle",
  "queued",
  "running",
  "succeeded",
  "failed",
  "unchanged",
]);
export type ServerProviderUpdateStatus = z.infer<typeof ServerProviderUpdateStatus>;
export const ServerProviderUpdateState = z.looseObject({
  status: ServerProviderUpdateStatus,
  startedAt: IsoDateTime.nullable(),
  finishedAt: IsoDateTime.nullable(),
  message: TrimmedNonEmptyString.nullable(),
  output: z.string().max(10_000).nullable(),
});
export type ServerProviderUpdateState = z.infer<typeof ServerProviderUpdateState>;
export const ServerProviderUsageWindow = z.looseObject({
  id: TrimmedNonEmptyString,
  kind: forwardCompatibleLiteral(["session", "weekly", "monthly", "other"]),
  label: TrimmedNonEmptyString,
  /** When present, the limit applies only to these provider model ids. */
  modelIds: z.array(TrimmedNonEmptyString).optional(),
  providerIds: z.array(TrimmedNonEmptyString).optional(),
  usedPercent: z.number().min(0).max(100),
  resetsAt: IsoDateTime.optional(),
  windowDurationMins: z.number().int().nonnegative().optional(),
  overageAllowed: z.boolean().optional(),
});
export type ServerProviderUsageWindow = z.infer<typeof ServerProviderUsageWindow>;
/** One kind of banked reset, such as a weekly reset or a reset for one model family only. */
export const ServerProviderResetCreditOption = z.looseObject({
  creditId: TrimmedNonEmptyString,
  label: TrimmedNonEmptyString,
  description: TrimmedNonEmptyString,
  availableCount: z.number().int().nonnegative(),
  expiresAt: IsoDateTime.optional(),
});
export type ServerProviderResetCreditOption = z.infer<typeof ServerProviderResetCreditOption>;
export const ServerProviderResetCredits = z.looseObject({
  availableCount: z.number().int().nonnegative(),
  nextExpiresAt: IsoDateTime.optional(),
  /** Pins redemption to the displayed credit, including retries from another client. */
  nextCreditId: TrimmedNonEmptyString.optional(),
  /** Present when resets differ in what they refill; redeem one by its `creditId`. */
  options: forwardCompatibleArray(ServerProviderResetCreditOption).optional(),
});
export type ServerProviderResetCredits = z.infer<typeof ServerProviderResetCredits>;
export const ServerProviderUsageLimits = z.looseObject({
  checkedAt: IsoDateTime,
  windows: forwardCompatibleArray(ServerProviderUsageWindow),
  needsUsageAccess: z.literal(true).optional(),
  /** A $0 monthly spend cap, which has no percentage and so is not a window. */
  zeroSpendCap: z.boolean().optional(),
  /** Opaque credential identity when the provider does not report an account. */
  credentialFingerprint: TrimmedNonEmptyString.optional(),
  resetCredits: ServerProviderResetCredits.optional(),
  /** Provider-owned usage settings when quota windows are not available to the client. */
  externalUsage: z
    .looseObject({ label: TrimmedNonEmptyString, url: TrimmedNonEmptyString })
    .optional(),
  unavailable: z
    .looseObject({
      reason: forwardCompatibleLiteral(["unsupported", "probeFailed"]),
      message: TrimmedNonEmptyString.optional(),
    })
    .optional(),
});
export type ServerProviderUsageLimits = z.infer<typeof ServerProviderUsageLimits>;
export const ServerProviderCompatibilityStatus = forwardCompatibleLiteral([
  "unknown",
  "supported",
  "graceful",
  "unsupported",
  "broken",
]);
export type ServerProviderCompatibilityStatus = z.infer<typeof ServerProviderCompatibilityStatus>;
export const ServerProviderCompatibilityAdvisory = z.looseObject({
  status: ServerProviderCompatibilityStatus,
  latestVersionStatus: ServerProviderCompatibilityStatus.optional(),
  message: TrimmedNonEmptyString.nullable(),
  recommendedVersion: TrimmedNonEmptyString.nullable(),
  recommendedRange: TrimmedNonEmptyString.nullable(),
});
export type ServerProviderCompatibilityAdvisory = z.infer<
  typeof ServerProviderCompatibilityAdvisory
>;
export const ServerProviderVersionAdvisoryStatus = forwardCompatibleLiteral([
  "unknown",
  "current",
  "behind_latest",
]);
export type ServerProviderVersionAdvisoryStatus = z.infer<
  typeof ServerProviderVersionAdvisoryStatus
>;
export const ServerProviderVersionAdvisory = z.looseObject({
  status: ServerProviderVersionAdvisoryStatus,
  currentVersion: TrimmedNonEmptyString.nullable(),
  latestVersion: TrimmedNonEmptyString.nullable(),
  updateCommand: TrimmedNonEmptyString.nullable(),
  canUpdate: z.boolean().default(false),
  canInstallVersion: z.boolean().optional(),
  checkedAt: IsoDateTime.nullable(),
  message: TrimmedNonEmptyString.nullable(),
});
export type ServerProviderVersionAdvisory = z.infer<typeof ServerProviderVersionAdvisory>;
export const ServerProviderWorkspaceSnapshot = z.looseObject({
  cwd: TrimmedNonEmptyString,
  fallbackCwd: TrimmedNonEmptyString.optional(),
  checkedAt: IsoDateTime,
  slashCommands: z.array(ServerProviderSlashCommand),
  slashCommandsPending: z.boolean().optional(),
  skills: z.array(ServerProviderSkill),
  optionDescriptors: z.array(ProviderOptionDescriptor).optional(),
  /** The workspace's own models; absent means the provider's machine `models`. */
  models: z.array(ServerProviderModel).optional(),
  modelsPending: z.boolean().optional(),
});
export type ServerProviderWorkspaceSnapshot = z.infer<typeof ServerProviderWorkspaceSnapshot>;
export const ServerProviderSubProvider = z.looseObject({
  name: TrimmedNonEmptyString,
  unavailableReason: TrimmedNonEmptyString.optional(),
});
export type ServerProviderSubProvider = z.infer<typeof ServerProviderSubProvider>;

export const McpStartupFailure = z.looseObject({
  name: z.string(),
  canDisable: z.boolean(),
  definedBy: forwardCompatibleLiteral(["agent", "settings", "project"]),
  projectId: ProjectId.nullable(),
  signIn: z.looseObject({ threadId: ThreadId, providerThreadId: ProviderThreadId }).optional(),
});
export type McpStartupFailure = z.infer<typeof McpStartupFailure>;

export const ServerProvider = z.looseObject({
  mcpStartupFailures: z.array(McpStartupFailure).optional(),
  investigatesCheckout: z.boolean().optional(),
  instanceId: ProviderInstanceId,
  driver: ProviderDriverKind,
  displayName: TrimmedNonEmptyString.optional(),
  accentColor: TrimmedNonEmptyString.optional(),
  iconUrl: TrimmedNonEmptyString.max(2_048).optional(),
  badgeLabel: TrimmedNonEmptyString.optional(),
  continuation: ServerProviderContinuation.optional(),
  showInteractionModeToggle: z.boolean().optional(),
  reportsContextWindow: z.boolean().optional(),
  supportedRuntimeModes: forwardCompatibleArray(RuntimeMode).optional(),
  supportsConversationRollback: z.boolean().optional(),
  supportsTextGeneration: z.boolean().optional(),
  setup: z
    .looseObject({
      canAuthenticate: z.boolean(),
      canInstall: z.boolean(),
      documentationUrl: TrimmedNonEmptyString.max(2_048).optional(),
    })
    .optional(),
  nativeSessions: z
    .looseObject({
      canList: z.boolean(),
      canLoad: z.boolean(),
      canResume: z.boolean(),
      canDelete: z.boolean().optional(),
    })
    .optional(),
  configurableProviders: z.boolean().optional(),
  runtimePaths: z
    .looseObject({
      homePath: TrimmedNonEmptyString,
      shadowHomePath: TrimmedNonEmptyString.nullable(),
    })
    .optional(),
  enabled: z.boolean(),
  installed: z.boolean(),
  version: TrimmedNonEmptyString.nullable(),
  /** Installed CLI version for a local provider with a separate server; null means unknown. */
  installedVersion: TrimmedNonEmptyString.nullable().optional(),
  status: ServerProviderState,
  auth: ServerProviderAuth,
  checkedAt: IsoDateTime,
  message: TrimmedNonEmptyString.optional(),
  availability: ServerProviderAvailability.optional(),
  unavailableReason: TrimmedNonEmptyString.optional(),
  models: z.array(ServerProviderModel),
  /** This probe can omit models that the provider still offers. */
  modelsIncomplete: z.boolean().optional(),
  subProviders: z.array(ServerProviderSubProvider).optional(),
  modelsRetained: z.boolean().optional(),
  updateRequiredModels: z.array(ServerProviderUpdateRequiredModel).optional(),
  slashCommands: z.array(ServerProviderSlashCommand).default([]),
  skills: z.array(ServerProviderSkill).default([]),
  workspaceSnapshots: z.array(ServerProviderWorkspaceSnapshot).optional(),
  /** A workspace rescan after a session start changed its skills or commands: fetch them again. */
  workspaceRescannedAt: IsoDateTime.optional(),
  usageLimits: ServerProviderUsageLimits.optional(),
  versionAdvisory: ServerProviderVersionAdvisory.optional(),
  compatibilityAdvisory: ServerProviderCompatibilityAdvisory.optional(),
  updateState: ServerProviderUpdateState.optional(),
  /**
   * Stands for the machine slash commands and skills, which are then left out. Sent only when
   * `subscribeServerConfig` asks for `providerCatalogDigests`.
   */
  catalogDigest: TrimmedNonEmptyString.optional(),
});
export type ServerProvider = z.infer<typeof ServerProvider>;
export const ServerProviders = forwardCompatibleArray(ServerProvider);
export type ServerProviders = z.infer<typeof ServerProviders>;

export { ProviderInstanceId, ProviderDriverKind } from "./common.ts";
