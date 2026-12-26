// ---
// relationships:
//   implements: library
// ---
/**
 * Inputs and results of the server's keybinding, provider update, client
 * activity and secret request methods. Mirrors `server.ts`, `background.ts`
 * and `secretRequest.ts` in the contracts.
 */
import { z } from "zod";
import {
  EnvironmentId,
  ProviderDriverKind,
  ProviderInstanceId,
  ThreadId,
  TrimmedNonEmptyString,
  TurnItemId,
  taggedUnionWithUnknown,
} from "./common.ts";
import { KeybindingCommandInput, ResolvedKeybindingsConfig } from "./keybindings.ts";
import { SecretReference } from "./providerInstance.ts";
import { ServerConfigIssues } from "./server.ts";

export const SecretStorePastedInput = z.union([
  z.looseObject({
    threadId: ThreadId,
    /** The pasted value to store outside the conversation. */
    value: TrimmedNonEmptyString.max(4096),
    reference: z.never().optional(),
  }),
  z.looseObject({
    threadId: ThreadId,
    /** Read once through a configured secret provider. Requires `pastedSecretReferences` and `providers:manage`. */
    reference: SecretReference,
    value: z.never().optional(),
  }),
]);
export type SecretStorePastedInput = z.infer<typeof SecretStorePastedInput>;

export const SecretStorePastedResult = z.looseObject({
  /** Path on the T3 Code host to the owner-only file. */
  file: z.string(),
});
export type SecretStorePastedResult = z.infer<typeof SecretStorePastedResult>;

const KeybindingRule = {
  key: TrimmedNonEmptyString.max(64),
  command: KeybindingCommandInput,
  when: TrimmedNonEmptyString.max(256).optional(),
};

/** The binding to remove. */
const KeybindingOverrideOptions = {
  overridesOnly: z.boolean().optional(),
  keybindingsDefaultsDigest: TrimmedNonEmptyString.optional(),
};
export const ServerRemoveKeybindingInput = z.looseObject({
  ...KeybindingRule,
  ...KeybindingOverrideOptions,
});
export type ServerRemoveKeybindingInput = z.infer<typeof ServerRemoveKeybindingInput>;

export const ServerUpsertKeybindingInput = z.looseObject({
  ...KeybindingRule,
  ...KeybindingOverrideOptions,
  /** The binding this one takes the place of. */
  replace: z.looseObject(KeybindingRule).optional(),
});
export type ServerUpsertKeybindingInput = z.infer<typeof ServerUpsertKeybindingInput>;

export const ServerKeybindingsResult = z.looseObject({
  keybindings: ResolvedKeybindingsConfig,
  issues: ServerConfigIssues,
  overridesOnly: z.literal(true).optional(),
});
export type ServerKeybindingsResult = z.infer<typeof ServerKeybindingsResult>;

export const ServerProviderUpdateInput = z.looseObject({
  provider: ProviderDriverKind,
  targetVersion: TrimmedNonEmptyString.optional(),
  instanceId: ProviderInstanceId.optional(),
});
export type ServerProviderUpdateInput = z.infer<typeof ServerProviderUpdateInput>;

export const BackgroundScope = z.discriminatedUnion("type", [
  z.looseObject({ type: z.literal("server-config") }),
  z.looseObject({
    type: z.literal("provider-status"),
    instanceId: ProviderInstanceId.optional(),
  }),
  z.looseObject({ type: z.literal("vcs-status"), cwd: z.string() }),
  z.looseObject({ type: z.literal("git-refs"), cwd: z.string() }),
  z.looseObject({ type: z.literal("diagnostics") }),
  z.looseObject({ type: z.literal("thread"), threadId: ThreadId }),
]);
export type BackgroundScope = z.infer<typeof BackgroundScope>;

const BackgroundBooleanState = z.enum(["true", "false", "unknown"]);

export const ClientActivityReportInput = z.looseObject({
  environmentId: EnvironmentId.optional(),
  clientId: TrimmedNonEmptyString.max(128),
  clientKind: z.enum(["web", "desktop-renderer", "mobile", "unknown"]),
  visible: z.boolean(),
  focused: z.boolean(),
  recentlyInteracted: z.boolean(),
  appState: z.enum(["active", "inactive", "background", "unknown"]).optional(),
  lowPowerMode: BackgroundBooleanState.optional(),
  scopes: z.array(BackgroundScope),
  ttlMs: z.number().optional(),
  /** The server refuses a time that it cannot read. */
  observedAt: z
    .string()
    .refine((value) => !Number.isNaN(Date.parse(value)), "Expected a date and time."),
});
export type ClientActivityReportInput = z.infer<typeof ClientActivityReportInput>;

/** The server stores a saved value under a one-use reference. The thread learns only the status. */
export const SecretRequestAnswerInput = z.looseObject({
  threadId: ThreadId,
  turnItemId: TurnItemId,
  answer: z.union([
    z.looseObject({ type: z.literal("save"), secret: TrimmedNonEmptyString }),
    /** A card with `fields`: one value per field name. */
    z.looseObject({
      type: z.literal("save"),
      values: z.record(z.string(), TrimmedNonEmptyString),
    }),
    z.looseObject({ type: z.literal("decline") }),
    /** Read once through a secret provider. Needs a server with `secretRequestReferences`. */
    z.looseObject({ type: z.literal("reference"), reference: SecretReference }),
  ]),
});
export type SecretRequestAnswerInput = z.infer<typeof SecretRequestAnswerInput>;

/** Checks that the server can read a secret reference, without returning the value. */
export const SecretSourceCheckInput = z.looseObject({ source: SecretReference });
export type SecretSourceCheckInput = z.infer<typeof SecretSourceCheckInput>;

/** `Resolved`, or `Failed` with the reason the server could not read the reference. */
export const SecretSourceCheckResult = taggedUnionWithUnknown("_tag", [
  z.looseObject({ _tag: z.literal("Resolved") }),
  z.looseObject({ _tag: z.literal("Failed"), detail: z.string() }),
]);
export type SecretSourceCheckResult = z.infer<typeof SecretSourceCheckResult>;
