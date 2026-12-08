// ---
// relationships:
//   implements: library
// ---
import { z } from "zod";
import {
  NonNegativeInt,
  ProviderInstanceId,
  TrimmedNonEmptyString,
  forwardCompatibleLiteral,
  taggedUnionWithUnknown,
} from "./common.ts";

export const TerminalColsSchema = z.number().int().min(1).max(1000);
export type TerminalColsSchema = z.infer<typeof TerminalColsSchema>;
export const TerminalEnvKeySchema = z
  .string()
  .regex(/^[A-Za-z_][A-Za-z0-9_]*$/)
  .max(128);
export type TerminalEnvKeySchema = z.infer<typeof TerminalEnvKeySchema>;
export const TerminalEnvValueSchema = z.string().max(8_192);
export type TerminalEnvValueSchema = z.infer<typeof TerminalEnvValueSchema>;
export const TerminalEnvSchema = z
  .record(TerminalEnvKeySchema, TerminalEnvValueSchema)
  .refine((value) => Object.keys(value).length <= 128);
export type TerminalEnvSchema = z.infer<typeof TerminalEnvSchema>;
export const TerminalRowsSchema = z.number().int().min(1).max(500);
export type TerminalRowsSchema = z.infer<typeof TerminalRowsSchema>;
export const TrimmedNonEmptyStringSchema = TrimmedNonEmptyString;
export type TrimmedNonEmptyStringSchema = z.infer<typeof TrimmedNonEmptyStringSchema>;
export const TerminalIdSchema = TrimmedNonEmptyStringSchema.max(128);
export type TerminalIdSchema = z.infer<typeof TerminalIdSchema>;
export const TerminalThreadInput = z.looseObject({ threadId: TrimmedNonEmptyStringSchema });
export type TerminalThreadInput = z.infer<typeof TerminalThreadInput>;
export const TerminalSessionInput = z.looseObject({
  ...TerminalThreadInput.shape,
  terminalId: TerminalIdSchema,
});
export type TerminalSessionInput = z.infer<typeof TerminalSessionInput>;
export const TerminalOpenInput = z.looseObject({
  ...TerminalSessionInput.shape,
  cwd: TrimmedNonEmptyStringSchema,
  worktreePath: TrimmedNonEmptyStringSchema.nullable().optional(),
  cols: TerminalColsSchema.optional(),
  rows: TerminalRowsSchema.optional(),
  env: TerminalEnvSchema.optional(),
  providerInstanceId: ProviderInstanceId.optional(),
  /** Stop the terminal and its child processes when its thread settles. */
  stopOnSettle: z.boolean().optional(),
});
export type TerminalOpenInput = z.infer<typeof TerminalOpenInput>;
export const TerminalObserveInput = z.looseObject({
  ...TerminalSessionInput.shape,
  /** The viewer can skip a discarded control-sequence prefix using the snapshot's parser state. */
  supportsSnapshotSequenceState: z.boolean().optional(),
  /** Bound the history by bytes. */
  maxHistoryBytes: NonNegativeInt.optional(),
  /** Resume from this cursor when the session generation still matches. */
  afterSequence: NonNegativeInt.optional(),
  sessionGeneration: TrimmedNonEmptyStringSchema.max(128).optional(),
});
export type TerminalObserveInput = z.infer<typeof TerminalObserveInput>;
export const TerminalAttachInput = z.looseObject({
  ...TerminalObserveInput.shape,
  cwd: TrimmedNonEmptyStringSchema.optional(),
  worktreePath: TrimmedNonEmptyStringSchema.nullable().optional(),
  cols: TerminalColsSchema.optional(),
  rows: TerminalRowsSchema.optional(),
  env: TerminalEnvSchema.optional(),
  providerInstanceId: ProviderInstanceId.optional(),
  /** Stop the terminal and its child processes when its thread settles. */
  stopOnSettle: z.boolean().optional(),
  restartIfNotRunning: z.boolean().optional(),
  resume: z.boolean().optional(),
});
export type TerminalAttachInput = z.infer<typeof TerminalAttachInput>;
export const TerminalClearInput = TerminalSessionInput;
export type TerminalClearInput = z.infer<typeof TerminalClearInput>;
const TerminalWritePhase = z.enum(["start", "continue", "end", "abort"]);
export const TERMINAL_BRACKETED_PASTE_START = "\x1b[200~";
export const TERMINAL_BRACKETED_PASTE_END = "\x1b[201~";
export const TerminalWriteInput = z
  .looseObject({
    ...TerminalSessionInput.shape,
    data: z.string().max(65_536),
    /** Phases for a bracketed paste. Include the bracket markers in `data`. */
    bracketedPaste: TerminalWritePhase.optional(),
    /** Phases for a plain write. Only an abort carries empty `data`. */
    plainWrite: TerminalWritePhase.optional(),
    /** `data` holds one byte per UTF-16 code unit. Older servers write it as UTF-8 text. */
    binary: z.boolean().optional(),
    /** A renderer's answer to a terminal query; the server passes on one viewer's replies. */
    reply: z.boolean().optional(),
    /** Reject the write if the process that owns the paste has gone. */
    expectedPid: z.number().int().positive().optional(),
  })
  .refine(({ data, plainWrite }) => (plainWrite === "abort") === (data.length === 0), {
    path: ["data"],
    message: "Data must be empty for a plain write abort and nonempty otherwise.",
  });
export type TerminalWriteInput = z.infer<typeof TerminalWriteInput>;
export const TerminalResizeInput = z.looseObject({
  ...TerminalSessionInput.shape,
  cols: TerminalColsSchema,
  rows: TerminalRowsSchema,
});
export type TerminalResizeInput = z.infer<typeof TerminalResizeInput>;
export const TerminalCloseInput = z.looseObject({
  ...TerminalThreadInput.shape,
  terminalId: TerminalIdSchema.optional(),
  deleteHistory: z.boolean().optional(),
});
export type TerminalCloseInput = z.infer<typeof TerminalCloseInput>;
export const TerminalSessionStatus = forwardCompatibleLiteral([
  "starting",
  "running",
  "exited",
  "error",
]);
export type TerminalSessionStatus = z.infer<typeof TerminalSessionStatus>;
// The upper bits may hold a split high surrogate, and 6 is the last parser state.
const MAX_TERMINAL_SEQUENCE_STATE = (0xdbff << 3) | 6;
export const TerminalSessionSnapshot = z.looseObject({
  threadId: z.string().min(1),
  terminalId: z.string().min(1),
  cwd: z.string().min(1),
  worktreePath: TrimmedNonEmptyStringSchema.nullable(),
  status: TerminalSessionStatus,
  pid: z.number().int().gt(0).nullable(),
  history: z.string(),
  /** The terminal process can be identified with `expectedPid` on writes. */
  supportsConditionalWrites: z.boolean().optional(),
  /** Parser state of an unfinished control sequence omitted after the replayable history. */
  historySequenceState: z.number().int().min(1).max(MAX_TERMINAL_SEQUENCE_STATE).optional(),
  exitCode: z.number().int().nullable(),
  exitSignal: z.number().int().nullable(),
  label: z.string().max(128),
  updatedAt: z.string(),
  sequence: z.number().int().min(0).optional(),
  /** The server changes this generation on restart or history clear. */
  sessionGeneration: TrimmedNonEmptyStringSchema.max(128).optional(),
  /** True when history contains only output after the requested sequence. */
  incremental: z.boolean().optional(),
  /** The PTY grid every renderer of this terminal should draw; absent from older servers. */
  cols: TerminalColsSchema.optional(),
  rows: TerminalRowsSchema.optional(),
  /** Why the shell failed to start, kept so that later attachments can show it. */
  error: z.string().min(1).optional(),
});
export type TerminalSessionSnapshot = z.infer<typeof TerminalSessionSnapshot>;
export const TerminalSummary = z.looseObject({
  threadId: z.string().min(1),
  terminalId: z.string().min(1),
  cwd: z.string().min(1),
  worktreePath: TrimmedNonEmptyStringSchema.nullable(),
  status: TerminalSessionStatus,
  pid: z.number().int().gt(0).nullable(),
  exitCode: z.number().int().nullable(),
  exitSignal: z.number().int().nullable(),
  hasRunningSubprocess: z.boolean(),
  label: z.string().max(128),
  updatedAt: z.string(),
});
export type TerminalSummary = z.infer<typeof TerminalSummary>;
export const TerminalMetadataInput = z.looseObject({});
export type TerminalMetadataInput = z.infer<typeof TerminalMetadataInput>;
export const TerminalMetadataStreamEvent = taggedUnionWithUnknown("type", [
  z.looseObject({ type: z.literal("snapshot"), terminals: z.array(TerminalSummary) }),
  z.looseObject({ type: z.literal("upsert"), terminal: TerminalSummary }),
  z.looseObject({
    type: z.literal("remove"),
    threadId: z.string().min(1),
    terminalId: z.string().min(1),
  }),
]);
export type TerminalMetadataStreamEvent = z.infer<typeof TerminalMetadataStreamEvent>;
export const TerminalEventBaseSchema = z.looseObject({
  threadId: z.string().min(1),
  terminalId: z.string().min(1),
  /** Stock 0.1.15 can combine successive output events and report the last sequence, so output sequences may skip values. */
  sequence: z.number().int().min(0).optional(),
});
export type TerminalEventBaseSchema = z.infer<typeof TerminalEventBaseSchema>;
export const TerminalActivityEvent = z.looseObject({
  ...TerminalEventBaseSchema.shape,
  type: z.literal("activity"),
  hasRunningSubprocess: z.boolean(),
  label: z.string().max(128),
  /** A shared PTY grid change. */
  cols: TerminalColsSchema.optional(),
  rows: TerminalRowsSchema.optional(),
});
export type TerminalActivityEvent = z.infer<typeof TerminalActivityEvent>;
export const TerminalClearedEvent = z.looseObject({
  ...TerminalEventBaseSchema.shape,
  type: z.literal("cleared"),
  pendingControlSequence: z.string().optional(),
});
export type TerminalClearedEvent = z.infer<typeof TerminalClearedEvent>;
export const TerminalClosedEvent = z.looseObject({
  ...TerminalEventBaseSchema.shape,
  type: z.literal("closed"),
});
export type TerminalClosedEvent = z.infer<typeof TerminalClosedEvent>;
export const TerminalErrorEvent = z.looseObject({
  ...TerminalEventBaseSchema.shape,
  type: z.literal("error"),
  message: z.string().min(1),
});
export type TerminalErrorEvent = z.infer<typeof TerminalErrorEvent>;
export const TerminalExitedEvent = z.looseObject({
  ...TerminalEventBaseSchema.shape,
  type: z.literal("exited"),
  exitCode: z.number().int().nullable(),
  exitSignal: z.number().int().nullable(),
});
export type TerminalExitedEvent = z.infer<typeof TerminalExitedEvent>;
export const TerminalOutputEvent = z.looseObject({
  ...TerminalEventBaseSchema.shape,
  type: z.literal("output"),
  data: z.string(),
});
export type TerminalOutputEvent = z.infer<typeof TerminalOutputEvent>;
export const TerminalRestartedEvent = z.looseObject({
  ...TerminalEventBaseSchema.shape,
  type: z.literal("restarted"),
  snapshot: TerminalSessionSnapshot,
});
export type TerminalRestartedEvent = z.infer<typeof TerminalRestartedEvent>;
export const TerminalStartedEvent = z.looseObject({
  ...TerminalEventBaseSchema.shape,
  type: z.literal("started"),
  snapshot: TerminalSessionSnapshot,
});
export type TerminalStartedEvent = z.infer<typeof TerminalStartedEvent>;
export const TerminalEvent = taggedUnionWithUnknown("type", [
  TerminalStartedEvent,
  TerminalOutputEvent,
  TerminalExitedEvent,
  TerminalClosedEvent,
  TerminalErrorEvent,
  TerminalClearedEvent,
  TerminalRestartedEvent,
  TerminalActivityEvent,
]);
export type TerminalEvent = z.infer<typeof TerminalEvent>;
export const TerminalAttachSnapshotEvent = z.looseObject({
  type: z.literal("snapshot"),
  managerId: z.string().optional(),
  snapshot: TerminalSessionSnapshot,
});
export type TerminalAttachSnapshotEvent = z.infer<typeof TerminalAttachSnapshotEvent>;
export const TerminalAttachStreamEvent = taggedUnionWithUnknown("type", [
  TerminalAttachSnapshotEvent,
  TerminalOutputEvent,
  TerminalExitedEvent,
  TerminalClosedEvent,
  TerminalErrorEvent,
  TerminalClearedEvent,
  TerminalRestartedEvent,
  TerminalActivityEvent,
]);
export type TerminalAttachStreamEvent = z.infer<typeof TerminalAttachStreamEvent>;
