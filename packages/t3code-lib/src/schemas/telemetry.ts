// ---
// relationships:
//   implements: library
// ---
import { z } from "zod";
import { IsoDateTime, TrimmedNonEmptyString, forwardCompatibleLiteral } from "./common.ts";

const telemetryTiers = ["off", "minimal", "full"] as const;
/** Opt-in Labs toggle names accepted by the stock RPC WebSocket. */
export const ClientLabsSettingKey = z.enum([
  "boringSidebarEnabled",
  "boringSidebarMultilineRows",
  "sidebarThreadGroupTint",
  "threadPopoutWindowsEnabled",
  "keepRunningInTray",
]);
export type ClientLabsSettingKey = z.infer<typeof ClientLabsSettingKey>;

export const TelemetryTier = forwardCompatibleLiteral(telemetryTiers);
export type TelemetryTier = z.infer<typeof TelemetryTier>;

export const TelemetryLockSource = forwardCompatibleLiteral(["managed_policy", "environment"]);

export const ServerTelemetryStatus = z.looseObject({
  effectiveTier: TelemetryTier,
  configuredTier: TelemetryTier,
  lockedBy: TelemetryLockSource.optional(),
  lockDetail: TrimmedNonEmptyString.optional(),
  paused: z.boolean().optional(),
});
export type ServerTelemetryStatus = z.infer<typeof ServerTelemetryStatus>;

export const ServerSetTelemetryTierInput = z.looseObject({
  tier: z.enum(telemetryTiers),
  updatedAt: IsoDateTime.optional(),
  /** A fleet sync can only lower the tier and loses to a newer saved choice. */
  source: z.literal("fleet_sync").optional(),
  /** Set after the user chooses to raise this host's tier. */
  raise: z.boolean().optional(),
});
export type ServerSetTelemetryTierInput = z.infer<typeof ServerSetTelemetryTierInput>;

export const ClientErrorSource = z.enum([
  "window.error",
  "window.unhandledrejection",
  "router.error",
  "react.error_boundary",
]);

/** An app error class and up to eight app frames. */
export const ServerReportClientErrorInput = z.looseObject({
  runtime: z.enum(["web", "desktop"]),
  source: ClientErrorSource,
  errorTag: z.string().regex(/^[A-Za-z_$][\w$.]{0,63}$/),
  appFrames: z
    .array(z.string().regex(/^(?:apps|packages|dist|assets)\/[A-Za-z0-9_./-]{1,200}(?::\d{1,7})?$/))
    .max(8)
    .optional(),
});
export type ServerReportClientErrorInput = z.infer<typeof ServerReportClientErrorInput>;

export const TelemetryStatusFields = {
  telemetry: ServerTelemetryStatus.optional(),
  relayTracingAllowed: z.boolean().optional(),
};
