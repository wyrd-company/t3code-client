import { z } from "zod";
import {
  OpenRouterSignIn,
  OpenRouterSignInCode,
  OpenRouterSignInRequest,
  OpenRouterSignInStatus,
  OpenRouterSignInStatusRequest,
} from "../../schemas/openRouterSignIn.ts";
import { defineRoute } from "../spec.ts";

const base = "/api/voice/cloud/openrouter";
const signIn = {
  method: "POST",
  auth: "required",
  scope: "settings:write",
  signedPath: true,
} as const;

export const openRouterSignInRoutes = {
  /** Starts an OpenRouter sign-in and returns its authorization URL and one-time state. Requires settings:write. */
  "voice.startOpenRouterSignIn": defineRoute({
    ...signIn,
    path: `${base}/sign-in`,
    input: z.strictObject({ body: OpenRouterSignInRequest }),
    success: OpenRouterSignIn,
  }),
  /** Exchanges the code with OpenRouter, consumes the state and stores the key. Requires settings:write. */
  "voice.finishOpenRouterSignIn": defineRoute({
    ...signIn,
    path: `${base}/sign-in/code`,
    input: z.strictObject({ body: OpenRouterSignInCode }),
    success: z.undefined(),
  }),
  /** Checks an existing sign-in. Requires settings:write. */
  "voice.openRouterSignInStatus": defineRoute({
    ...signIn,
    path: `${base}/sign-in/status`,
    input: z.strictObject({ body: OpenRouterSignInStatusRequest }),
    success: OpenRouterSignInStatus,
  }),
  /** Consumes the state and provider code to store a key. The callback returns an HTML result page. */
  "voice.openRouterCallback": defineRoute({
    method: "GET",
    auth: "none",
    path: `${base}/callback`,
    input: z.strictObject({ query: z.strictObject(OpenRouterSignInCode.shape) }),
    success: z.string(),
    signedPath: true,
  }),
};
