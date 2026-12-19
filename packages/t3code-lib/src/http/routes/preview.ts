// ---
// relationships:
//   implements: library-wire
// ---
/**
 * Open a link for a thread or transfer files to and from a server browser tab.
 * The viewer's socket, `/api/preview-stream/ws`, is available via `T3Client.openPreviewViewer`.
 */
import { z } from "zod";

import {
  EnvironmentPreviewOpenRequest,
  EnvironmentPreviewOpenResult,
} from "../../schemas/preview.ts";
import {
  PreviewDownloadContent,
  PreviewDownloadQuery,
  PreviewUploadBody,
  PreviewUploadQuery,
} from "../../schemas/previewViewer.ts";
import { defineRoute } from "../spec.ts";

export const previewRoutes = {
  /**
   * Open an HTTP(S) link in the thread's browser. With `target: "system"`, the caller opens
   * the link in its system browser. A server-side open can return `preview_open_failed`.
   */
  "preview.open": defineRoute({
    method: "POST",
    path: "/api/preview/open",
    auth: "required",
    scope: "preview:operate",
    input: z.strictObject({ body: EnvironmentPreviewOpenRequest }),
    success: EnvironmentPreviewOpenResult,
  }),
  "previewStream.download": defineRoute({
    method: "GET",
    path: "/api/preview-stream/download",
    auth: "required",
    scope: "orchestration:read",
    input: z.strictObject({ query: PreviewDownloadQuery }),
    success: PreviewDownloadContent,
    binaryResponse: true,
  }),
  "previewStream.upload": defineRoute({
    method: "POST",
    path: "/api/preview-stream/upload",
    auth: "required",
    scope: "preview:operate",
    input: z.strictObject({ query: PreviewUploadQuery, body: PreviewUploadBody }),
    success: z.undefined(),
    multipart: true,
  }),
};
