// ---
// relationships:
//   implements: library
// ---
import { z } from "zod";
import { TrimmedNonEmptyString, forwardCompatibleLiteral } from "./common.ts";

export const TelemetryTier = forwardCompatibleLiteral(["off", "minimal", "full"]);
export type TelemetryTier = z.infer<typeof TelemetryTier>;

export const ServerTelemetryStatus = z.looseObject({
  effectiveTier: TelemetryTier,
  configuredTier: TelemetryTier,
  lockedBy: forwardCompatibleLiteral(["managed_policy", "environment"]).optional(),
  lockDetail: TrimmedNonEmptyString.optional(),
  paused: z.boolean().optional(),
});
export type ServerTelemetryStatus = z.infer<typeof ServerTelemetryStatus>;

export const TelemetryStatusFields = {
  telemetry: ServerTelemetryStatus.optional(),
  relayTracingAllowed: z.boolean().optional(),
};
