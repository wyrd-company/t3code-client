// ---
// relationships:
//   verifies: library-transport
// ---
import { expect, it } from "vite-plus/test";

import { httpRoutes } from "./registry.ts";

/** Method, path, authentication and scope, read from upstream's `environmentHttp.ts` and handlers. */
it("types voice unload as an empty request and void response", () => {
  const unload = httpRoutes["voice.unloadModel"];
  expect(unload.input.parse(undefined)).toBeUndefined();
  expect(unload.input.safeParse({ body: {} }).success).toBe(false);
  expect(unload.success.parse(undefined)).toBeUndefined();
});

const expected: Record<string, [string, string, string, string | undefined]> = {
  "assets.read": ["GET", "/api/assets/:token/:path", "none", undefined],
  "attachments.upload": ["POST", "/api/attachments/upload/:token", "none", undefined],
  "metadata.descriptor": ["GET", "/.well-known/t3/environment", "none", undefined],
  "auth.session": ["GET", "/api/auth/session", "optional", undefined],
  "auth.browserSession": ["POST", "/api/auth/browser-session", "none", undefined],
  "auth.token": ["POST", "/oauth/token", "none", undefined],
  "auth.webSocketTicket": ["POST", "/api/auth/websocket-ticket", "required", undefined],
  "auth.webSocketTicketFor": ["POST", "/api/auth/websocket-ticket/:use", "required", undefined],
  "auth.pairingCredential": ["POST", "/api/auth/pairing-token", "required", "access:write"],
  "auth.revokePairingLink": ["POST", "/api/auth/pairing-links/revoke", "required", "access:write"],
  "auth.revokeClient": ["POST", "/api/auth/clients/revoke", "required", "access:write"],
  "auth.revokeOtherClients": [
    "POST",
    "/api/auth/clients/revoke-others",
    "required",
    "access:write",
  ],
  "auth.approveConnectDevice": [
    "POST",
    "/api/auth/connect-devices/approve",
    "required",
    "access:write",
  ],
  "auth.revokeConnectDevice": [
    "POST",
    "/api/auth/connect-devices/revoke",
    "required",
    "access:write",
  ],
  "connect.linkProof": ["POST", "/api/connect/link-proof", "required", undefined],
  "connect.relayConfig": ["POST", "/api/connect/relay-config", "required", undefined],
  "connect.linkState": ["GET", "/api/connect/link-state", "required", "relay:read"],
  "connect.checkReachability": ["POST", "/api/connect/reachability", "required", "relay:read"],
  "connect.unlink": ["POST", "/api/connect/unlink", "required", "relay:write"],
  "connect.preferences": ["POST", "/api/connect/preferences", "required", "relay:write"],
  "connect.liveActivityPreference": [
    "POST",
    "/api/connect/live-activity-preference",
    "required",
    "relay:write",
  ],
  "connect.health": ["POST", "/api/t3-connect/health", "none", undefined],
  "connect.mintCredential": ["POST", "/api/t3-connect/mint-credential", "none", undefined],
  "guest.redeem": ["POST", "/api/guest/redeem", "none", undefined],
  "guest.session": ["GET", "/api/guest/session", "none", undefined],
  "guest.submit": ["POST", "/api/guest/messages", "none", undefined],
  "guest.stream": ["GET", "/api/guest/stream", "none", undefined],
  "guest.render": ["GET", "/api/guest/render", "none", undefined],
  "guest.item": ["GET", "/api/guest/item", "none", undefined],
  "guest.history": ["GET", "/api/guest/history", "none", undefined],
  "guest.commandOutput": ["GET", "/api/guest/command-output", "none", undefined],
  "guest.attachment": ["GET", "/api/guest/attachment", "none", undefined],
  "guest.media": ["GET", "/api/guest/media", "none", undefined],
  "mcpOAuth.protectedResource": ["GET", "/.well-known/oauth-protected-resource", "none", undefined],
  "mcpOAuth.mcpProtectedResource": [
    "GET",
    "/.well-known/oauth-protected-resource/mcp",
    "none",
    undefined,
  ],
  "mcpOAuth.authorizationServer": [
    "GET",
    "/.well-known/oauth-authorization-server",
    "none",
    undefined,
  ],
  "mcpOAuth.register": ["POST", "/oauth/mcp/register", "none", undefined],
  "mcpOAuth.authorize": ["GET", "/oauth/mcp/authorize", "none", undefined],
  "mcpOAuth.approval": ["POST", "/oauth/mcp/approval", "optional", undefined],
  "mcpOAuth.decision": ["POST", "/oauth/mcp/decision", "optional", undefined],
  "mcpOAuth.token": ["POST", "/oauth/mcp/token", "none", undefined],
  "mcpOAuth.revoke": ["POST", "/oauth/mcp/revoke", "none", undefined],
  "orchestration.shellSnapshot": [
    "GET",
    "/api/orchestration/shell",
    "required",
    "orchestration:read",
  ],
  "orchestration.shellSnapshotResume": [
    "GET",
    "/api/orchestration/shell",
    "required",
    "orchestration:read",
  ],
  "orchestration.threadSnapshot": [
    "GET",
    "/api/orchestration/threads/:threadId",
    "required",
    "orchestration:read",
  ],
  "orchestration.threadTranscript": [
    "GET",
    "/api/orchestration/threads/:threadId/transcript",
    "required",
    "orchestration:read",
  ],
  "orchestration.threadBoundedSnapshot": [
    "GET",
    "/api/orchestration/threads/:threadId/bounded",
    "required",
    "orchestration:read",
  ],
  "orchestration.threadHistoryPage": [
    "GET",
    "/api/orchestration/threads/:threadId/history",
    "required",
    "orchestration:read",
  ],
  "previewStream.download": [
    "GET",
    "/api/preview-stream/download",
    "required",
    "orchestration:read",
  ],
  "previewStream.upload": ["POST", "/api/preview-stream/upload", "required", "preview:operate"],
  "projects.snapshot": ["GET", "/api/projects", "required", "orchestration:read"],
  "projects.mutate": ["POST", "/api/projects/mutate", "required", "orchestration:operate"],
  "pullRequests.diff": ["POST", "/api/pull-requests/diff", "required", "orchestration:read"],
  "voice.cloudKeys": ["GET", "/api/voice/cloud/keys", "required", "orchestration:operate"],
  "voice.setCloudKey": ["POST", "/api/voice/cloud/:provider/key", "required", "settings:write"],
  "voice.cloudModels": [
    "GET",
    "/api/voice/cloud/openrouter/models",
    "required",
    "orchestration:operate",
  ],
  "voice.transcribeCloud": [
    "POST",
    "/api/voice/cloud/:provider/transcribe",
    "required",
    "orchestration:operate",
  ],
  "voice.status": ["GET", "/api/voice/status", "required", "orchestration:operate"],
  "voice.prepareModel": ["POST", "/api/voice/models/prepare", "required", "orchestration:operate"],
  "voice.models": ["GET", "/api/voice/models", "required", "orchestration:operate"],
  "voice.unloadModel": ["POST", "/api/voice/models/unload", "required", "settings:write"],
  "voice.downloadModel": ["POST", "/api/voice/models/download", "required", "settings:write"],
  "voice.selectModel": ["POST", "/api/voice/models/select", "required", "settings:write"],
  "voice.cancelModelDownload": ["POST", "/api/voice/models/cancel", "required", "settings:write"],
  "voice.removeModel": ["POST", "/api/voice/models/remove", "required", "settings:write"],
  "voice.linkModels": ["POST", "/api/voice/models/link", "required", "settings:write"],
  "voice.updateAcceleration": ["POST", "/api/voice/acceleration", "required", "settings:write"],
  "voice.updateModelUnloadTimeout": [
    "POST",
    "/api/voice/model-unload-timeout",
    "required",
    "settings:write",
  ],
  "voice.transcribe": ["POST", "/api/voice/transcribe", "required", "orchestration:operate"],
  "voice.postProcess": ["POST", "/api/voice/post-process", "required", "orchestration:operate"],
  "webhooks.webhookPost": ["POST", "/api/hooks/:hookId/:token", "none", undefined],
  "webhooks.webhookPut": ["PUT", "/api/hooks/:hookId/:token", "none", undefined],
  "webhooks.webhookPatch": ["PATCH", "/api/hooks/:hookId/:token", "none", undefined],
  "webhooks.webhookGet": ["GET", "/api/hooks/:hookId/:token", "none", undefined],
};

it("has one entry for each route of the table, with the server's scope", () => {
  const actual = Object.fromEntries(
    Object.entries(httpRoutes).map(([name, route]) => [
      name,
      [route.method, route.path, route.auth, "scope" in route ? route.scope : undefined],
    ]),
  );
  expect(actual).toEqual(expected);
});
