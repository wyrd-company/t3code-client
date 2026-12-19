// ---
// relationships:
//   implements: library
// ---
import { z } from "zod";
import {
  NonNegativeInt,
  ThreadId,
  TrimmedNonEmptyString,
  forwardCompatibleLiteral,
} from "./common.ts";

export const HostPressureLevel = forwardCompatibleLiteral(["none", "elevated", "severe"]);
export type HostPressureLevel = z.infer<typeof HostPressureLevel>;

export const HostPressureAgent = z.looseObject({
  // Null for a process shared by multiple threads.
  threadId: ThreadId.nullable(),
  agent: TrimmedNonEmptyString,
  memoryBytes: NonNegativeInt,
  /** Number of CPU cores in use, or null until two samples exist. */
  cpuCores: z.number().nullable(),
});
export type HostPressureAgent = z.infer<typeof HostPressureAgent>;

export const HostPressureSevereSince = z.looseObject({
  memory: NonNegativeInt.optional(),
  disk: NonNegativeInt.optional(),
  cpu: NonNegativeInt.optional(),
  io: NonNegativeInt.optional(),
});
export type HostPressureSevereSince = z.infer<typeof HostPressureSevereSince>;

// Whether the server's host is stalling, and what resource is under pressure.
export const HostPressure = z.looseObject({
  memory: HostPressureLevel,
  cpu: HostPressureLevel,
  io: HostPressureLevel,
  disk: HostPressureLevel,
  /** Rounded free bytes on the fullest relevant volume. Null when unreadable. */
  diskFreeBytes: NonNegativeInt.nullable(),
  heaviestAgents: z.array(HostPressureAgent),
  /** Null when macOS pressure cannot be attributed to a measurable agent footprint. */
  macOSMemory: z
    .looseObject({ since: NonNegativeInt, agentBytes: NonNegativeInt.nullable() })
    .nullable()
    .optional(),
  /** Start of each active severe episode, in server epoch milliseconds. */
  severeSince: HostPressureSevereSince.optional(),
});
export type HostPressure = z.infer<typeof HostPressure>;
