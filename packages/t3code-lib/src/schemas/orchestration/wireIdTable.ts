import { z } from "zod";

export function isWireRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Decode the table first, then validate the reconstructed records with their regular schema. */
export function wireIdTable<T>(
  raw: unknown,
  member: z.ZodType<T>,
  invalid: () => void,
): T[] | undefined {
  if (raw === undefined) return undefined;
  const result = z.array(member).safeParse(raw);
  if (result.success) return result.data;
  invalid();
  return undefined;
}
