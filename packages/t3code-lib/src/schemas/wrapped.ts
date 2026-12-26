import { z } from "zod";
import { NonNegativeInt, TrimmedNonEmptyString, forwardCompatibleLiteral } from "./common.ts";

/** The model's maker or the provider that ran another maker's model. */
export const WrappedFamily = forwardCompatibleLiteral([
  "claude",
  "codex",
  "gemini",
  "cursor",
  "opencode",
  "kiro",
  "muse",
  "pi",
  "fx",
  "other",
]);
export type WrappedFamily = z.infer<typeof WrappedFamily>;

export const WrappedModel = z.looseObject({ name: TrimmedNonEmptyString, family: WrappedFamily });
export type WrappedModel = z.infer<typeof WrappedModel>;

const Index = NonNegativeInt;
const Millis = NonNegativeInt;
const Usd = z.number().nonnegative();

/** One host's annual activity, indexed by thread and model. */
export const WrappedHistory = z.looseObject({
  threads: z.array(z.string()),
  models: z.array(WrappedModel),
  /** Prompts in time order. `untyped` marks answers to agents and slash commands. */
  prompts: z.array(
    z.looseObject({
      t: Index,
      at: Millis,
      f: WrappedFamily,
      m: Index.optional(),
      phone: z.literal(1).optional(),
      untyped: z.literal(1).optional(),
    }),
  ),
  /** Thread index and settle time. */
  settled: z.array(z.tuple([Index, Millis])),
  /** Thread index, provider turn start and provider turn end. */
  turns: z.array(z.tuple([Index, Millis, Millis])),
  tasks: z.array(
    z.looseObject({
      t: Index,
      at: Millis,
      from: Index.optional(),
      to: Index.optional(),
    }),
  ),
  /** Omitted when rates could not load. An omitted model index protects an unlisted name. */
  spend: z
    .looseObject({
      since: Millis,
      items: z.array(
        z.looseObject({ t: Index, m: Index.optional(), d: z.string().optional(), usd: Usd }),
      ),
      /** Thread index, UTC day start and cost in USD. */
      byDay: z.array(z.tuple([Index, Millis, Usd])).optional(),
    })
    .optional(),
  /** Set on a client's fallback assembled from threads on an older server. */
  fromThreads: z.literal(1).optional(),
});
export type WrappedHistory = z.infer<typeof WrappedHistory>;
