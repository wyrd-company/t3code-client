/**
 * Shared schema building blocks. Mirrors `packages/contracts/src/baseSchemas.ts`
 * in T3 Code, plus the forward-compatibility helpers every other schema
 * file uses.
 *
 * Rules:
 * - Objects are `z.looseObject` so unknown keys from newer servers pass through.
 * - Literal sets that grow over time decode unknown members instead of failing.
 * - Discriminated unions that grow decode unknown members into an `unknown` variant.
 */
import { z } from "zod";

export const TrimmedNonEmptyString = z.string().trim().min(1);

/** A nonblank value that keeps whitespace in filesystem paths. */
export const NonBlankString = z
  .string()
  .refine((value) => value.trim().length > 0, "Expected a nonblank string");

/**
 * Strips ASCII space and control characters from both ends. Git forbids them in
 * ref names but allows Unicode whitespace such as U+00A0 and U+3000, which
 * `String.prototype.trim` would also strip.
 */
export function trimAsciiWhitespace(value: string): string {
  let start = 0;
  let end = value.length;
  while (start < end && isAsciiWhitespace(value.charCodeAt(start))) start++;
  while (end > start && isAsciiWhitespace(value.charCodeAt(end - 1))) end--;
  return end - start === value.length ? value : value.slice(start, end);
}

function isAsciiWhitespace(code: number): boolean {
  return code === 0x20 || (code >= 0x09 && code <= 0x0d);
}

/** A branch, ref or remote name. Unlike `TrimmedNonEmptyString`, it keeps Unicode whitespace. */
export const GitRefName = z.string().overwrite(trimAsciiWhitespace).min(1);

export const NonNegativeInt = z.number().int().min(0);
export const PositiveInt = z.number().int().min(1);
export const IsoDateTime = z.string();
export type IsoDateTime = z.infer<typeof IsoDateTime>;

function entityId<Brand extends string>(_brand: Brand) {
  return TrimmedNonEmptyString.brand<Brand>();
}

export const ThreadId = entityId("ThreadId");
export type ThreadId = z.infer<typeof ThreadId>;
export const ProjectId = entityId("ProjectId");
export type ProjectId = z.infer<typeof ProjectId>;
export const EnvironmentId = entityId("EnvironmentId");
export type EnvironmentId = z.infer<typeof EnvironmentId>;
export const CommandId = entityId("CommandId");
export type CommandId = z.infer<typeof CommandId>;
export const EventId = entityId("EventId");
export type EventId = z.infer<typeof EventId>;
export const GuestShareId = entityId("GuestShareId");
export type GuestShareId = z.infer<typeof GuestShareId>;
export const GuestMessageId = entityId("GuestMessageId");
export type GuestMessageId = z.infer<typeof GuestMessageId>;
export const MessageId = entityId("MessageId");
export type MessageId = z.infer<typeof MessageId>;
/** Provider-session turn id; the V2 orchestration model speaks of runs instead. */
export const TurnId = entityId("TurnId");
export type TurnId = z.infer<typeof TurnId>;
export const RunId = entityId("RunId");
export type RunId = z.infer<typeof RunId>;
export const RunAttemptId = entityId("RunAttemptId");
export type RunAttemptId = z.infer<typeof RunAttemptId>;
export const NodeId = entityId("NodeId");
export type NodeId = z.infer<typeof NodeId>;
export const TurnItemId = entityId("TurnItemId");
export type TurnItemId = z.infer<typeof TurnItemId>;
export const RuntimeRequestId = entityId("RuntimeRequestId");
export type RuntimeRequestId = z.infer<typeof RuntimeRequestId>;
export const ProviderSessionId = entityId("ProviderSessionId");
export type ProviderSessionId = z.infer<typeof ProviderSessionId>;
export const ProviderThreadId = entityId("ProviderThreadId");
export type ProviderThreadId = z.infer<typeof ProviderThreadId>;
export const ProviderTurnId = entityId("ProviderTurnId");
export type ProviderTurnId = z.infer<typeof ProviderTurnId>;
export const CheckpointId = entityId("CheckpointId");
export type CheckpointId = z.infer<typeof CheckpointId>;
export const CheckpointScopeId = entityId("CheckpointScopeId");
export type CheckpointScopeId = z.infer<typeof CheckpointScopeId>;
export const CheckpointRef = entityId("CheckpointRef");
export type CheckpointRef = z.infer<typeof CheckpointRef>;
export const ContextHandoffId = entityId("ContextHandoffId");
export type ContextHandoffId = z.infer<typeof ContextHandoffId>;
export const ContextTransferId = entityId("ContextTransferId");
export type ContextTransferId = z.infer<typeof ContextTransferId>;
export const RawEventId = entityId("RawEventId");
export type RawEventId = z.infer<typeof RawEventId>;
export const PlanId = entityId("PlanId");
export type PlanId = z.infer<typeof PlanId>;
export const ScheduledTaskId = entityId("ScheduledTaskId");
export type ScheduledTaskId = z.infer<typeof ScheduledTaskId>;
export const HomeWidgetId = entityId("HomeWidgetId");
export type HomeWidgetId = z.infer<typeof HomeWidgetId>;
/** A one-use handle to a secret the user entered for an agent; the agent never sees the value. */
export const SecretRef = entityId("SecretRef");
export type SecretRef = z.infer<typeof SecretRef>;
export const AuthSessionId = entityId("AuthSessionId");
export type AuthSessionId = z.infer<typeof AuthSessionId>;
/** Open slug: letters, digits, `-`, `_`; starts with a letter; at most 64 chars. */
export const ProviderSlug = TrimmedNonEmptyString.max(64).regex(/^[a-zA-Z][a-zA-Z0-9_-]*$/);
export const ProviderInstanceId = ProviderSlug.brand<"ProviderInstanceId">();
export type ProviderInstanceId = z.infer<typeof ProviderInstanceId>;
export const ProviderDriverKind = ProviderSlug.brand<"ProviderDriverKind">();
export type ProviderDriverKind = z.infer<typeof ProviderDriverKind>;

/** Brand a trusted string without validation. Use for ids this process generated or already decoded. */
export const threadId = (value: string): ThreadId => value as ThreadId;
export const projectId = (value: string): ProjectId => value as ProjectId;
export const commandId = (value: string): CommandId => value as CommandId;
export const messageId = (value: string): MessageId => value as MessageId;
export const runId = (value: string): RunId => value as RunId;
export const nodeId = (value: string): NodeId => value as NodeId;
export const turnItemId = (value: string): TurnItemId => value as TurnItemId;
export const runtimeRequestId = (value: string): RuntimeRequestId => value as RuntimeRequestId;
export const eventId = (value: string): EventId => value as EventId;
export const authSessionId = (value: string): AuthSessionId => value as AuthSessionId;
export const scheduledTaskId = (value: string): ScheduledTaskId => value as ScheduledTaskId;
export const homeWidgetId = (value: string): HomeWidgetId => value as HomeWidgetId;
export const providerInstanceId = (value: string): ProviderInstanceId =>
  value as ProviderInstanceId;

export const ClientSurface = z.enum(["web", "desktop", "mobile", "cli"]);
export type ClientSurface = z.infer<typeof ClientSurface>;

export const ClientWebDeployment = z.enum(["hosted", "server"]);
export type ClientWebDeployment = z.infer<typeof ClientWebDeployment>;

/**
 * A literal set the server may extend. Known members keep their literal type;
 * anything else decodes as a plain string so a newer server never breaks the
 * client. `KnownOr<T>` keeps autocomplete for the known members.
 */
export type KnownOr<T extends string> = T | (string & {});

export function forwardCompatibleLiteral<const T extends readonly [string, ...string[]]>(
  known: T,
): z.ZodType<KnownOr<T[number]>> {
  return z.string().meta({ examples: [...known] }) as unknown as z.ZodType<KnownOr<T[number]>>;
}

export function isKnownLiteral<const T extends readonly string[]>(
  known: T,
  value: string,
): value is T[number] {
  return (known as readonly string[]).includes(value);
}

/** The shape every unrecognised member of a growing tagged union decodes to. */
export interface UnknownVariant<Discriminator extends string> {
  readonly unknown: true;
  readonly raw: Record<string, unknown> & { readonly [K in Discriminator]: string };
}

/**
 * A discriminated union the server may extend. A member whose discriminator
 * value is not recognised decodes as `{ unknown: true, raw }` instead of
 * failing the whole payload. Members that are recognised but malformed still
 * fail, so schema drift on a known member is visible.
 */
export function taggedUnionWithUnknown<
  const D extends string,
  const Members extends readonly [z.ZodObject, ...z.ZodObject[]],
>(discriminator: D, members: Members): z.ZodType<z.infer<Members[number]> | UnknownVariant<D>> {
  const known = z.discriminatedUnion(discriminator, members as never) as unknown as z.ZodType<
    z.infer<Members[number]>
  >;
  const knownValues = new Set<string>();
  for (const member of members) {
    const shape = (member as z.ZodObject).shape as Record<string, z.ZodType>;
    const field = shape[discriminator];
    const values = field ? literalValues(field) : [];
    for (const value of values) knownValues.add(value);
  }
  const unknownVariant = z
    .looseObject({ [discriminator]: z.string() })
    .transform((raw) => ({ unknown: true as const, raw }) as UnknownVariant<D>);
  return z.union([known, unknownVariant]).superRefine((value, ctx) => {
    if (isUnknownVariant<D>(value)) {
      const tag = value.raw[discriminator];
      if (knownValues.has(tag)) {
        ctx.addIssue({
          code: "custom",
          message: `${discriminator}=${tag} is a known member but did not match its schema`,
        });
      }
    }
  }) as unknown as z.ZodType<z.infer<Members[number]> | UnknownVariant<D>>;
}

function literalValues(schema: z.ZodType): string[] {
  const def = (schema as { def?: { type?: string; values?: unknown; entries?: unknown } }).def;
  if (!def) return [];
  if (def.type === "literal" && Array.isArray(def.values)) {
    return def.values.filter((v): v is string => typeof v === "string");
  }
  if (def.type === "enum" && def.entries && typeof def.entries === "object") {
    return Object.values(def.entries as Record<string, unknown>).filter(
      (v): v is string => typeof v === "string",
    );
  }
  return [];
}

export function isUnknownVariant<D extends string>(value: object): value is UnknownVariant<D> {
  return (value as { unknown?: unknown }).unknown === true;
}

/** An Effect `Option` field as JSON carries it: a `None` or `Some` record. */
export function effectOption<T extends z.ZodType>(value: T) {
  return z.discriminatedUnion("_tag", [
    z.looseObject({ _tag: z.literal("None") }),
    z.looseObject({ _tag: z.literal("Some"), value }),
  ]);
}

/**
 * Decode an array element by element, dropping elements that fail. Mirrors the
 * contracts package's `ForwardCompatibleArray`: a client must keep decoding a
 * list sent by a newer server even when one element is unfamiliar.
 */
export function forwardCompatibleArray<T extends z.ZodType>(element: T): z.ZodType<z.infer<T>[]> {
  return z.array(z.unknown()).transform((values) => {
    const out: z.infer<T>[] = [];
    for (const value of values) {
      const result = element.safeParse(value);
      if (result.success) out.push(result.data as z.infer<T>);
    }
    return out;
  });
}

/**
 * Copy one entry onto a decoded record. A plain assignment of the key
 * `__proto__` would set the prototype instead of adding the entry.
 */
function setEntry<T>(record: Record<string, T>, key: string, value: T): void {
  Object.defineProperty(record, key, {
    value,
    enumerable: true,
    writable: true,
    configurable: true,
  });
}

function isPlainRecord(raw: unknown): raw is Record<string, unknown> {
  return typeof raw === "object" && raw !== null && !Array.isArray(raw);
}

/** A value JSON can carry. */
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

/**
 * Copy a JSON value, reporting the path of the first part JSON cannot carry.
 * Unlike `z.json()`, it keeps object keys named `__proto__` at any depth.
 */
function copyJson(
  raw: unknown,
  path: PropertyKey[],
): { value: JsonValue } | { path: PropertyKey[] } {
  if (raw === null || typeof raw === "string" || typeof raw === "boolean") return { value: raw };
  if (typeof raw === "number") return Number.isFinite(raw) ? { value: raw } : { path };
  if (Array.isArray(raw)) {
    const out: JsonValue[] = [];
    for (const [index, entry] of raw.entries()) {
      const copied = copyJson(entry, [...path, index]);
      if ("path" in copied) return copied;
      out.push(copied.value);
    }
    return { value: out };
  }
  const prototype: unknown = isPlainRecord(raw) ? Object.getPrototypeOf(raw) : undefined;
  if (isPlainRecord(raw) && (prototype === Object.prototype || prototype === null)) {
    const out: { [key: string]: JsonValue } = {};
    for (const [key, entry] of Object.entries(raw)) {
      const copied = copyJson(entry, [...path, key]);
      if ("path" in copied) return copied;
      setEntry(out, key, copied.value);
    }
    return { value: out };
  }
  return { path };
}

/** Any value JSON can carry, decoded to a copy that keeps every key. */
export const JsonValue: z.ZodType<JsonValue> = z.unknown().transform((raw, ctx) => {
  const copied = copyJson(raw, []);
  if ("path" in copied) {
    ctx.addIssue({ code: "custom", message: "Expected a JSON value", path: copied.path });
    return z.NEVER;
  }
  return copied.value;
});

/**
 * A string-keyed record whose every value must match. Unlike `z.record`, it
 * keeps a key named `__proto__`, which the server treats as an ordinary key.
 */
export function stringRecord<T extends z.ZodType>(value: T): z.ZodType<Record<string, z.infer<T>>> {
  return z.unknown().transform((raw, ctx) => {
    if (!isPlainRecord(raw)) {
      ctx.addIssue({ code: "custom", message: "Expected a record" });
      return z.NEVER;
    }
    const out: Record<string, z.infer<T>> = {};
    for (const [key, entry] of Object.entries(raw)) {
      const result = value.safeParse(entry);
      if (result.success) {
        setEntry(out, key, result.data as z.infer<T>);
      } else {
        for (const issue of result.error.issues) {
          ctx.addIssue({ ...issue, path: [key, ...issue.path] } as never);
        }
      }
    }
    return out;
  });
}

/** `T | null`, decoding a missing key or unknown value as `null`. */
export function forwardCompatibleNullable<T extends z.ZodType>(
  value: T,
): z.ZodType<z.infer<T> | null> {
  return z.unknown().transform((raw) => {
    if (raw === null || raw === undefined) return null;
    const result = value.safeParse(raw);
    return result.success ? (result.data as z.infer<T>) : null;
  });
}

/** Trim surrounding whitespace while allowing an empty value. */
export const TrimmedString = z.string().trim();
export type TrimmedString = z.infer<typeof TrimmedString>;

/**
 * An array of a growing tagged union whose unrecognised members are dropped
 * on decode, mirroring the contracts' `ForwardCompatibleUnionArray`. A
 * recognised member that is malformed still fails, so drift stays visible.
 */
export function knownMembersArray<T extends object>(
  union: z.ZodType<T>,
): z.ZodType<Exclude<T, { unknown: true }>[], unknown> {
  return z
    .array(union)
    .transform((values) =>
      values.filter((value) => !isUnknownVariant(value)),
    ) as unknown as z.ZodType<Exclude<T, { unknown: true }>[], unknown>;
}
