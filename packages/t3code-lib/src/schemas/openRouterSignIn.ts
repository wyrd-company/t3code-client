import { z } from "zod";
import { TrimmedNonEmptyString, forwardCompatibleLiteral } from "./common.ts";

const State = z.string().min(1).max(128);
export const OpenRouterSignInRequest = z.looseObject({
  callbackUrl: z.string().max(2048).nullable(),
});
export type OpenRouterSignInRequest = z.infer<typeof OpenRouterSignInRequest>;
export const OpenRouterSignIn = z.looseObject({ authorizationUrl: z.string(), state: State });
export type OpenRouterSignIn = z.infer<typeof OpenRouterSignIn>;
export const OpenRouterSignInCode = z.looseObject({
  state: State,
  code: TrimmedNonEmptyString.max(4096),
});
export type OpenRouterSignInCode = z.infer<typeof OpenRouterSignInCode>;
export const OpenRouterSignInStatusRequest = z.looseObject({ state: State });
export type OpenRouterSignInStatusRequest = z.infer<typeof OpenRouterSignInStatusRequest>;
export const OpenRouterSignInStatus = z.looseObject({
  status: forwardCompatibleLiteral(["pending", "signed-in", "rejected", "unavailable", "expired"]),
});
export type OpenRouterSignInStatus = z.infer<typeof OpenRouterSignInStatus>;
export const OpenRouterSignInError = z.looseObject({
  _tag: z.literal("OpenRouterSignInError"),
  reason: forwardCompatibleLiteral(["expired", "rejected", "unavailable"]),
});
export type OpenRouterSignInError = z.infer<typeof OpenRouterSignInError>;
