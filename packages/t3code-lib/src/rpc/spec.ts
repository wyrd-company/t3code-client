/**
 * The shape of one entry in the RPC method registry. The registry
 * (`registry.ts`) is assembled from `methods/*.ts`; the typed client
 * (`client.ts`) is generic over any table of these specs, so the two can be
 * built and tested independently.
 */
import { z } from "zod";

export type { AuthEnvironmentScope } from "../schemas/auth.ts";
import type { AuthEnvironmentScope } from "../schemas/auth.ts";

export interface RpcMethodSpec<Payload = unknown, Success = unknown> {
  /** Validates and normalises what the caller passes before it is sent. */
  readonly payload: z.ZodType<Payload, unknown>;
  /** Decodes each `Exit` success value (unary) or each `Chunk` item (stream). */
  readonly success: z.ZodType<Success, unknown>;
  /** `true` when the server answers with `Chunk`s until an `Exit`. */
  readonly stream: boolean;
  /** Scope the server requires; checked locally when the session's scopes are known. */
  readonly scope: AuthEnvironmentScope;
  /** Further scopes the server requires for this payload, checked the same way. */
  payloadScopes?(payload: Payload): readonly AuthEnvironmentScope[];
  /** The scope the server requires for this payload, in place of `scope`. */
  scopeForPayload?(payload: Payload): AuthEnvironmentScope;
  /** A legacy reply schema for callers that omit the named opt-in flag. */
  readonly defaultReply?: { readonly flag: string; readonly schema: z.ZodType };
}

/** Effect's JSON codec encodes Schema.Void as null; callers still receive void. */
export const VoidSuccess = z
  .null()
  .or(z.void())
  .transform((): void => undefined);

export type RpcMethodTable = Readonly<Record<string, RpcMethodSpec>>;

export type UnaryMethodName<Table extends RpcMethodTable> = {
  [K in keyof Table & string]: Table[K] extends { readonly stream: false } ? K : never;
}[keyof Table & string];

export type StreamMethodName<Table extends RpcMethodTable> = {
  [K in keyof Table & string]: Table[K] extends { readonly stream: true } ? K : never;
}[keyof Table & string];

export type RpcPayload<Table extends RpcMethodTable, M extends keyof Table> =
  Table[M] extends RpcMethodSpec<infer P, unknown> ? P : never;

type WireSuccess<Table extends RpcMethodTable, M extends keyof Table> =
  Table[M] extends RpcMethodSpec<unknown, infer S> ? S : never;

/** Result of a default request. Pass the request type for opt-in replies. */
export type RpcSuccess<
  Table extends RpcMethodTable,
  M extends keyof Table,
  Payload = never,
> = Table[M] extends {
  readonly defaultReply: { readonly flag: infer Flag; readonly schema: z.ZodType<infer Default> };
}
  ? [Payload] extends [never]
    ? Default
    : Payload extends unknown
      ? Flag extends keyof Payload
        ? true extends Payload[Flag]
          ? WireSuccess<Table, M>
          : Default
        : Default
      : never
  : WireSuccess<Table, M>;

export function defineMethod<Payload, Success, const Stream extends boolean>(spec: {
  readonly payload: z.ZodType<Payload, unknown>;
  readonly success: z.ZodType<Success, unknown>;
  readonly stream: Stream;
  readonly scope: AuthEnvironmentScope;
  payloadScopes?(payload: Payload): readonly AuthEnvironmentScope[];
  scopeForPayload?(payload: Payload): AuthEnvironmentScope;
}): RpcMethodSpec<Payload, Success> & { readonly stream: Stream } {
  return spec;
}

export function defineOptInMethod<
  Payload,
  Success,
  Default,
  const Stream extends boolean,
  const Flag extends keyof Payload & string,
>(spec: {
  readonly payload: z.ZodType<Payload, unknown>;
  readonly success: z.ZodType<Success, unknown>;
  readonly stream: Stream;
  readonly scope: AuthEnvironmentScope;
  payloadScopes?(payload: Payload): readonly AuthEnvironmentScope[];
  scopeForPayload?(payload: Payload): AuthEnvironmentScope;
  readonly defaultReply: { readonly flag: Flag; readonly schema: z.ZodType<Default, unknown> };
}): RpcMethodSpec<Payload, Success> & {
  readonly stream: Stream;
  readonly defaultReply: { readonly flag: Flag; readonly schema: z.ZodType<Default, unknown> };
} {
  return spec;
}

export function replySchema(spec: RpcMethodSpec, payload: unknown): z.ZodType {
  const fallback = spec.defaultReply;
  if (fallback === undefined) return spec.success;
  return typeof payload === "object" &&
    payload !== null &&
    Reflect.get(payload, fallback.flag) === true
    ? spec.success
    : fallback.schema;
}
