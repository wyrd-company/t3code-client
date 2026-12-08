// ---
// relationships:
//   implements: mcp
// ---
import { providerInstanceId, schemas } from "@wyrd-company/t3code-lib";
import { z } from "zod";
import { defineTool } from "../tool.ts";

export const providerTools = [
  defineTool(
    "provider_status",
    "Read provider instance authentication, installation, availability and usage limits. Filter by exact instanceId. Unknown instance returns an empty list. Set fresh: true with an instanceId to request a fresh usage-limits sample before reading status. Requires orchestration:read and preserves the server's consent checks. Historical usage is separate.",
    z
      .strictObject({
        instanceId: z.string().trim().min(1).optional(),
        fresh: z.boolean().optional(),
      })
      .refine(({ fresh, instanceId }) => !fresh || instanceId !== undefined, {
        message: "fresh: true requires an instanceId.",
        path: ["instanceId"],
      }),
    async ({ instanceId, fresh }, client, signal) => {
      if (fresh && instanceId !== undefined)
        await client.server.refreshProviders(
          { instanceId: providerInstanceId(instanceId), limitsOnly: true, fresh: true },
          signal,
        );
      return { providers: await client.server.providerStatus(instanceId, signal) };
    },
  ),
  defineTool(
    "usage_summary",
    "Read historical usage buckets for inclusive calendar days in an IANA time zone. Requires diagnostics:read. Preserves source diagnostics, pricing and scan metadata; session counts overlap across buckets. May scan provider transcripts. Set provisional: true to use the last scan while sources refresh; results may be stale and sources are marked refreshing. Set awaitRefresh: true to wait for slow sources to refresh; it takes precedence over provisional. maxStaleMs allows reuse of a completed scan covering the window within that age in milliseconds. For a fresh read, set awaitRefresh: true and omit maxStaleMs. Pass the prior revision as ifRevision with the same query. A match returns notModified: true and empty buckets with current metadata. The revision covers only the buckets. accessRequests identifies providers whose transcript usage needs the operator's consent.",
    schemas.usage.UsageSummaryInput.strict(),
    (input, client, signal) => client.server.usageSummary(input, signal),
  ),
] as const;
