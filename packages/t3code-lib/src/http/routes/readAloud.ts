import { z } from "zod";
import { TrimmedNonEmptyString } from "../../schemas/common.ts";
import {
  SPEECH_SYNTHESIS_AUDIO_PATH,
  SpeechMath,
  SpeechMathRequest,
  SpeechSynthesisAudio,
  SpeechSynthesisCatalog,
  SpeechSynthesisModelRequest,
  SpeechSynthesisPrepareRequest,
  SpeechSynthesisProvider,
  SpeechSynthesisRequest,
  SpeechSynthesisStream,
  SpeechSynthesisTimings,
  SpeechSynthesisTimingsRequest,
} from "../../schemas/readAloud.ts";
import { EnvironmentSpeechModelLinkRequest } from "../../schemas/speech.ts";
import { defineRoute } from "../spec.ts";

const prefix = "/api/voice/synthesis";
const operate = { auth: "required", scope: "orchestration:operate" } as const;
const modelAdmin = { method: "POST", auth: "required", scope: "settings:write" } as const;
const Params = z.strictObject({ provider: SpeechSynthesisProvider });
const modelAction = (action: "download" | "cancel" | "remove") =>
  defineRoute({
    ...modelAdmin,
    path: `${prefix}/local/models/${action}`,
    input: z.strictObject({ body: SpeechSynthesisModelRequest }),
    success: SpeechSynthesisCatalog,
  });

export const readAloudRoutes = {
  /** Lists a provider's speech catalog. Hosted catalogs may query the provider. Requires orchestration:operate. */
  "voice.synthesisModels": defineRoute({
    ...operate,
    method: "GET",
    path: `${prefix}/:provider/models`,
    input: z.strictObject({ params: Params }),
    success: SpeechSynthesisCatalog,
  }),
  /**
   * Starts synthesis and returns a playback token. Hosted providers receive the request text and
   * may charge for synthesis. The local provider runs a worker on the environment.
   * Requires orchestration:operate.
   */
  "voice.startSynthesis": defineRoute({
    ...operate,
    method: "POST",
    path: `${prefix}/:provider/stream`,
    input: z.strictObject({ params: Params, body: SpeechSynthesisRequest }),
    success: SpeechSynthesisStream,
  }),
  /** Plays MP3 bytes from a started synthesis. The playback token authorizes this stream. */
  "voice.synthesisAudio": defineRoute({
    method: "GET",
    path: SPEECH_SYNTHESIS_AUDIO_PATH,
    auth: "none",
    input: z.strictObject({
      query: z.strictObject({
        token: TrimmedNonEmptyString,
        at: z.number().nonnegative().optional(),
      }),
    }),
    success: SpeechSynthesisAudio,
    signedPath: true,
    binaryStreamResponse: true,
  }),
  /** Wait for new timings or levels, or for playback to finish. Requires orchestration:operate. */
  "voice.synthesisTimings": defineRoute({
    ...operate,
    method: "POST",
    path: `${prefix}/timings`,
    input: z.strictObject({ body: SpeechSynthesisTimingsRequest }),
    success: SpeechSynthesisTimings,
    signedPath: true,
  }),
  /** Convert display or inline TeX to words on the environment. Requires orchestration:operate. */
  "voice.speakMath": defineRoute({
    ...operate,
    method: "POST",
    path: `${prefix}/math`,
    input: z.strictObject({ body: SpeechMathRequest }),
    success: SpeechMath,
  }),
  /** Loads a local speech model into a worker. Requires orchestration:operate. */
  "voice.prepareSynthesisModel": defineRoute({
    ...operate,
    method: "POST",
    path: `${prefix}/local/prepare`,
    input: z.strictObject({ body: SpeechSynthesisPrepareRequest }),
    success: z.undefined(),
  }),
  /** Downloads and installs a model on the environment, possibly along with its runtime. Requires settings:write. */
  "voice.downloadSynthesisModel": modelAction("download"),
  /** Stops an in-progress local model download. Requires settings:write. */
  "voice.cancelSynthesisModel": modelAction("cancel"),
  /** Removes an installed local speech model on the environment. Requires settings:write. */
  "voice.removeSynthesisModel": modelAction("remove"),
  /** Registers a model at a path on the environment. Requires settings:write and filesystem:read. */
  "voice.linkSynthesisModels": defineRoute({
    ...modelAdmin,
    path: `${prefix}/local/models/link`,
    input: z.strictObject({ body: EnvironmentSpeechModelLinkRequest }),
    success: SpeechSynthesisCatalog,
    inputScopes: () => ["filesystem:read"],
  }),
};
