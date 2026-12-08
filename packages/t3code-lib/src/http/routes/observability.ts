import { z } from "zod";
import { defineRoute } from "../spec.ts";

export const observabilityRoutes = {
  /**
   * Submit browser OTLP traces for local collection and possible export to the configured collector.
   * Requires orchestration:operate. Supply JSON or JSON encoded with a supported compression.
   */
  "observability.uploadBrowserTraces": defineRoute({
    method: "POST",
    path: "/api/observability/v1/traces",
    auth: "required",
    scope: "orchestration:operate",
    headers: { "content-type": "application/json" },
    input: z.union([
      z.strictObject({ body: z.looseObject({ resourceSpans: z.array(z.looseObject({})) }) }),
      z.strictObject({
        body: z.instanceof(Uint8Array),
        headers: z.strictObject({ "content-encoding": z.enum(["gzip", "br", "deflate", "zstd"]) }),
      }),
    ]),
    success: z.undefined(),
  }),
};
