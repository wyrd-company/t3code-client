import { z } from "zod";

/** The validators supported by stock conditional HTTP reads. */
export const ConditionalHeaders = {
  "if-none-match": z.string().optional(),
  "if-modified-since": z.string().optional(),
};

export function conditionalResponse<S extends z.ZodType>(body: S) {
  return z.union([
    z.looseObject({ status: z.literal(304), headers: z.instanceof(Headers), body: z.undefined() }),
    z.looseObject({ status: z.literal([200, 206]), headers: z.instanceof(Headers), body }),
  ]);
}
