// ---
// relationships:
//   implements: library-transport
// ---
/** The HTTP route table: every route with a schema, assembled from `routes/*.ts`. */
import { assetRoutes } from "./routes/assets.ts";
import { authRoutes } from "./routes/auth.ts";
import { cloudLinkRoutes } from "./routes/cloudLink.ts";
import { guestRoutes } from "./routes/guest.ts";
import { mcpOAuthRoutes } from "./routes/mcpOAuth.ts";
import { observabilityRoutes } from "./routes/observability.ts";
import { openRouterSignInRoutes } from "./routes/openRouterSignIn.ts";
import { orchestrationRoutes } from "./routes/orchestration.ts";
import { peerLinkRoutes } from "./routes/peerLinks.ts";
import { previewRoutes } from "./routes/preview.ts";
import { projectRoutes } from "./routes/projects.ts";
import { readAloudRoutes } from "./routes/readAloud.ts";
import { relayRoutes } from "./routes/relay.ts";
import { pullRequestRoutes } from "./routes/pullRequests.ts";
import { voiceRoutes } from "./routes/voice.ts";
import { webhookRoutes } from "./routes/webhooks.ts";

export type HttpRoutes = typeof assetRoutes &
  typeof authRoutes &
  typeof cloudLinkRoutes &
  typeof guestRoutes &
  typeof mcpOAuthRoutes &
  typeof observabilityRoutes &
  typeof openRouterSignInRoutes &
  typeof orchestrationRoutes &
  typeof peerLinkRoutes &
  typeof previewRoutes &
  typeof projectRoutes &
  typeof pullRequestRoutes &
  typeof readAloudRoutes &
  typeof relayRoutes &
  typeof voiceRoutes &
  typeof webhookRoutes;

/** Every HTTP route of the target build that has an entry, by upstream group and endpoint name. */
export const httpRoutes: HttpRoutes = {
  ...assetRoutes,
  ...authRoutes,
  ...cloudLinkRoutes,
  ...guestRoutes,
  ...mcpOAuthRoutes,
  ...observabilityRoutes,
  ...openRouterSignInRoutes,
  ...orchestrationRoutes,
  ...peerLinkRoutes,
  ...previewRoutes,
  ...projectRoutes,
  ...pullRequestRoutes,
  ...readAloudRoutes,
  ...relayRoutes,
  ...voiceRoutes,
  ...webhookRoutes,
};

export type HttpRouteName = keyof HttpRoutes & string;
