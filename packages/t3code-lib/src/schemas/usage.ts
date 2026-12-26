// ---
// relationships:
//   implements: library
// ---
/**
 * Mirrors `packages/contracts/src/usage.ts`: historical token usage and cost
 * read from provider transcripts, bucketed by day or hour. Buckets and
 * sources keep their own provenance; reasoning tokens are a subset of
 * output tokens, and bucket session counts overlap across buckets.
 */
import { z } from "zod";
import {
  ProviderInstanceId,
  ProviderDriverKind,
  NonBlankString,
  NonNegativeInt,
  TrimmedNonEmptyString,
  forwardCompatibleArray,
  forwardCompatibleLiteral,
} from "./common.ts";

/** The usage contract version this library mirrors; the summary reports the server's. */
export const USAGE_CONTRACT_VERSION = 6 as const;

export const UsageProviderKind = forwardCompatibleLiteral([
  "claude",
  "codex",
  "grok",
  "cursor",
  "opencode",
  "antigravity",
  "pi",
  "muse",
  "githubCopilot",
]);
export type UsageProviderKind = z.infer<typeof UsageProviderKind>;

/** Calendar day as `YYYY-MM-DD`. */
export const UsageDay = TrimmedNonEmptyString.regex(/^\d{4}-\d{2}-\d{2}$/).brand("UsageDay");
export type UsageDay = z.infer<typeof UsageDay>;
export const usageDay = (value: string): UsageDay => value as UsageDay;

export const UsageResolution = z.enum(["day", "hour"]);
export type UsageResolution = z.infer<typeof UsageResolution>;

export const UsageCostSource = forwardCompatibleLiteral([
  "providerReported",
  "modelPriced",
  "unpriced",
]);
export type UsageCostSource = z.infer<typeof UsageCostSource>;

/**
 * Cached and cache-creation input tokens are disjoint from uncached input
 * tokens. `reasoningTokens` is a subset of `outputTokens`; never add it on top.
 */
export const UsageTokenTotals = z.looseObject({
  uncachedInputTokens: NonNegativeInt,
  cachedInputTokens: NonNegativeInt,
  cacheCreationTokens: NonNegativeInt,
  outputTokens: NonNegativeInt,
  reasoningTokens: NonNegativeInt,
});
export type UsageTokenTotals = z.infer<typeof UsageTokenTotals>;

export const UsageCategoryCost = z.looseObject({
  input: z.number(),
  cacheRead: z.number(),
  cacheWrite: z.number(),
  output: z.number(),
});
export type UsageCategoryCost = z.infer<typeof UsageCategoryCost>;

export const UsageBucket = z.looseObject({
  day: UsageDay,
  hourStart: TrimmedNonEmptyString.optional(),
  provider: UsageProviderKind,
  model: TrimmedNonEmptyString,
  sourcePath: NonBlankString.optional(),
  totals: UsageTokenTotals,
  costUsd: z.number(),
  cacheSavingsUsd: z.number(),
  t3CostUsd: z.number().optional(),
  pricedCachedInputTokens: NonNegativeInt.optional(),
  categoryCostUsd: UsageCategoryCost.optional(),
  fastCostUsd: z.number().optional(),
  ultrafastCostUsd: z.number().optional(),
  speedPremiumUsd: z.number().optional(),
  costSource: UsageCostSource,
  records: NonNegativeInt,
  unpricedRecords: NonNegativeInt,
  /** Tokens of the unpriced records. Older servers omit it. */
  unpricedTokens: NonNegativeInt.optional(),
  /** Sessions in this bucket; a session spans buckets, so total `UsageSource.distinctSessions` instead. */
  sessions: NonNegativeInt,
});
export type UsageBucket = z.infer<typeof UsageBucket>;

export const UsageSourceFingerprint = z.looseObject({
  hostId: TrimmedNonEmptyString,
  provider: UsageProviderKind,
  resolvedHomePath: NonBlankString,
  /** Filesystem identity of the transcript directory, as `device:inode`. */
  volumeId: z.string(),
  /**
   * The same directory read natively by a Windows server and through a mount by its WSL
   * server: sources with an equal value are one directory.
   */
  physicalSourceId: TrimmedNonEmptyString.optional(),
});
export type UsageSourceFingerprint = z.infer<typeof UsageSourceFingerprint>;

export const UsageSourceStatus = forwardCompatibleLiteral(["ok", "missing", "partial", "failed"]);
export type UsageSourceStatus = z.infer<typeof UsageSourceStatus>;

export const UsageSource = z.looseObject({
  fingerprint: UsageSourceFingerprint,
  status: UsageSourceStatus,
  scannedFiles: NonNegativeInt,
  skippedFiles: NonNegativeInt,
  malformedRecords: NonNegativeInt,
  /** The session count to total across buckets. */
  distinctSessions: NonNegativeInt,
  message: TrimmedNonEmptyString.nullable(),
  /** The source answered from its cache while a refresh runs; repeat with `awaitRefresh`. */
  refreshing: z.literal(true).optional(),
});
export type UsageSource = z.infer<typeof UsageSource>;

export const UsagePricingStatus = forwardCompatibleLiteral(["fresh", "cached", "unavailable"]);
export type UsagePricingStatus = z.infer<typeof UsagePricingStatus>;

export const UsagePricing = z.looseObject({
  status: UsagePricingStatus,
  source: TrimmedNonEmptyString,
  fetchedAt: z.string().nullable(),
  knownModels: NonNegativeInt,
});
export type UsagePricing = z.infer<typeof UsagePricing>;

/**
 * Matches a provider's original model id, before usage model aliases apply. Omit
 * `provider` to match any provider.
 */
export const UsageModelSelector = z.looseObject({
  provider: TrimmedNonEmptyString.optional(),
  model: TrimmedNonEmptyString,
});
export type UsageModelSelector = z.infer<typeof UsageModelSelector>;

/** Keeps records that match `include` (all when omitted) and do not match `exclude`. */
export const UsageModelFilter = z.looseObject({
  include: z.array(UsageModelSelector).optional(),
  exclude: z.array(UsageModelSelector).optional(),
});
export type UsageModelFilter = z.infer<typeof UsageModelFilter>;

export const UsageSummaryInput = z.looseObject({
  sinceDay: UsageDay,
  untilDay: UsageDay,
  /** IANA zone the days are bucketed in, such as `Etc/UTC`. */
  timeZone: TrimmedNonEmptyString,
  resolution: UsageResolution.optional(),
  sinceTime: TrimmedNonEmptyString.optional(),
  untilTime: TrimmedNonEmptyString.optional(),
  /** Wait for slow source refreshes instead of answering from their caches. */
  awaitRefresh: z.boolean().optional(),
  /** Accept an immediate answer from the last scan; its sources are marked refreshing. */
  provisional: z.boolean().optional(),
  maxStaleMs: NonNegativeInt.optional(),
  modelFilter: UsageModelFilter.optional(),
  /** Reuse cached buckets when the server still has this revision. */
  ifRevision: TrimmedNonEmptyString.optional(),
});
export type UsageSummaryInput = z.infer<typeof UsageSummaryInput>;

export const UsageSummary = z.looseObject({
  accessRequests: forwardCompatibleArray(
    z.looseObject({
      instanceId: ProviderInstanceId,
      driver: ProviderDriverKind,
      provider: UsageProviderKind,
      paths: z.array(TrimmedNonEmptyString),
    }),
  ).optional(),
  contractVersion: z.number(),
  /** A digest of the bucket payload, when available. */
  revision: TrimmedNonEmptyString.optional(),
  /** A matching revision leaves buckets empty. */
  notModified: z.literal(true).optional(),
  readAt: z.string(),
  timeZone: TrimmedNonEmptyString,
  sinceDay: UsageDay,
  untilDay: UsageDay,
  buckets: forwardCompatibleArray(UsageBucket),
  sources: forwardCompatibleArray(UsageSource),
  pricing: UsagePricing,
  scanDurationMs: NonNegativeInt,
  /** The filter the server applied. Absent means unfiltered. */
  modelFilter: UsageModelFilter.optional(),
});
export type UsageSummary = z.infer<typeof UsageSummary>;
