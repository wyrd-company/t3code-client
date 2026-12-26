import { z } from "zod";
import {
  IsoDateTime,
  NonNegativeInt,
  ProviderInstanceId,
  TrimmedNonEmptyString,
  forwardCompatibleArray,
} from "./common.ts";
import { TelemetryStatusFields } from "./telemetry.ts";

export { canonicalJsonDigest } from "./canonicalDigest.ts";

/** Stock 0.1.18 defaults digest for sparse settings negotiation. */
export const SERVER_SETTINGS_DEFAULTS_DIGEST = "59f5bf0070abf919";
/** Stock 0.1.18 defaults digest for keybinding override negotiation. */
export const KEYBINDINGS_DEFAULTS_DIGEST = "2a68d8bffe295eac";

/** Default-stripped settings keyed by their upstream setting names. */
export const SparseServerSettings = z.record(z.string(), z.unknown());
export type SparseServerSettings = z.infer<typeof SparseServerSettings>;

export const SparseServerSettingsReply = z.looseObject({
  _tag: z.literal("SparseServerSettings"),
  settings: SparseServerSettings,
});
export type SparseServerSettingsReply = z.infer<typeof SparseServerSettingsReply>;

/** Apply resets, then replace each top-level key from set in the cached sparse representation. */
export const ServerSettingsWirePatch = z.looseObject({
  set: SparseServerSettings,
  reset: z.array(TrimmedNonEmptyString).optional(),
});
export type ServerSettingsWirePatch = z.infer<typeof ServerSettingsWirePatch>;

export const ServerProviderCheckStamp = z.looseObject({
  instanceId: ProviderInstanceId,
  checkedAt: IsoDateTime.optional(),
  usageLimitsCheckedAt: IsoDateTime.optional(),
  versionAdvisoryCheckedAt: IsoDateTime.nullable().optional(),
});

const UsageLimitSourceCheckStamp = z.looseObject({
  id: TrimmedNonEmptyString,
  checkedAt: IsoDateTime.optional(),
  accounts: forwardCompatibleArray(
    z.looseObject({
      index: NonNegativeInt,
      id: TrimmedNonEmptyString,
      checkedAt: IsoDateTime,
    }),
  ).optional(),
});

export const ServerConfigStreamCheckStampsUpdatedEvent = z.looseObject({
  version: z.literal(1),
  type: z.literal("checkStampsUpdated"),
  payload: z.looseObject({
    providers: forwardCompatibleArray(ServerProviderCheckStamp).optional(),
    usageLimitSources: forwardCompatibleArray(UsageLimitSourceCheckStamp).optional(),
  }),
});
export type ServerConfigStreamCheckStampsUpdatedEvent = z.infer<
  typeof ServerConfigStreamCheckStampsUpdatedEvent
>;

export const ServerConfigStreamSettingsPatchedEvent = z.looseObject({
  version: z.literal(1),
  type: z.literal("settingsPatched"),
  payload: ServerSettingsWirePatch.extend(TelemetryStatusFields),
});
export type ServerConfigStreamSettingsPatchedEvent = z.infer<
  typeof ServerConfigStreamSettingsPatchedEvent
>;
