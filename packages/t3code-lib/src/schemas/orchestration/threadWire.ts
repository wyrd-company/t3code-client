import { z } from "zod";
import { IsoDateTime, MessageId, NonNegativeInt, PlanId, TurnItemId } from "../common.ts";
import { isWireRecord, wireIdTable } from "./wireIdTable.ts";

const textDelta = {
  kind: z.literal("text-delta"),
  sequence: NonNegativeInt,
  offset: NonNegativeInt,
  chunk: z.string(),
  occurredAt: IsoDateTime,
};
const textUpdate = {
  updatedAt: IsoDateTime.optional(),
  done: z.literal(true).optional(),
};
const textMirror = {
  mirrorItemId: TurnItemId.optional(),
  mirrorUpdatedAt: IsoDateTime.optional(),
};

export const OrchestrationV2ThreadTextDelta = z.discriminatedUnion("target", [
  z.looseObject({
    ...textDelta,
    ...textUpdate,
    ...textMirror,
    target: z.literal("message"),
    id: MessageId,
  }),
  z.looseObject({ ...textDelta, ...textUpdate, target: z.literal("turn-item"), id: TurnItemId }),
  z.looseObject({
    ...textDelta,
    mirrorItemId: TurnItemId.optional(),
    mirrorUpdatedAt: IsoDateTime.optional(),
    target: z.literal("plan"),
    id: PlanId,
  }),
]);
export type OrchestrationV2ThreadTextDelta = z.infer<typeof OrchestrationV2ThreadTextDelta>;

const recordId = z.union([z.string(), z.number()]);

/** Expand only wire IDs at the record boundary, or one level deeper under item. */
export function withThreadIdTable<S extends z.ZodType>(
  schema: S,
  container: "projection" | "stream" | "root",
) {
  return z.preprocess((raw, context) => {
    if (!isWireRecord(raw) || raw["ids"] === undefined) return raw;
    if (container === "stream" && raw["kind"] !== "snapshot") return raw;
    const invalid = () =>
      context.addIssue({ code: "custom", message: "Invalid thread ID table or index." });
    const ids = wireIdTable(raw["ids"], recordId, invalid);
    if (ids === undefined) return raw;
    const resolve = (index: unknown) => {
      if (typeof index !== "number") return index;
      const id = ids[index];
      if (id === undefined) invalid();
      return id;
    };
    const expand = (record: unknown): unknown => {
      if (!isWireRecord(record)) return record;
      return Object.fromEntries(
        Object.entries(record).map(([key, value]) => {
          if (key === "id" || key.endsWith("Id")) return [key, resolve(value)];
          if (key.endsWith("Ids") && Array.isArray(value)) return [key, value.map(resolve)];
          return [key, key === "item" ? expand(value) : value];
        }),
      );
    };
    const { ids: _ids, ...frame } = raw;
    const records = container === "root" ? frame : frame["projection"];
    if (!isWireRecord(records)) return frame;
    const expanded = Object.fromEntries(
      Object.entries(records).map(([key, value]) => [
        key,
        Array.isArray(value) ? value.map(expand) : expand(value),
      ]),
    );
    return container === "root" ? expanded : { ...frame, projection: expanded };
  }, schema);
}
