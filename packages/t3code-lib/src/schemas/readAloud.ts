import { z } from "zod";
import {
  EnvironmentId,
  NonNegativeInt,
  TrimmedNonEmptyString,
  forwardCompatibleLiteral,
} from "./common.ts";
import { CloudSpeechProvider } from "./speech.ts";

export const CloudSpeechSynthesisProvider = z.enum(["xai", "openrouter", "elevenlabs"]);
export type CloudSpeechSynthesisProvider = z.infer<typeof CloudSpeechSynthesisProvider>;
export const SpeechSynthesisProvider = z.union([CloudSpeechSynthesisProvider, z.literal("local")]);
export type SpeechSynthesisProvider = z.infer<typeof SpeechSynthesisProvider>;

const Language = z.string().min(2).max(16);
const Model = z.string().max(160);
const Speed = z.number().min(0.7).max(1.5);

export const ReadAloudSettings = z.looseObject({
  provider: z
    .enum(["off", "system", "local", "openai", "chatgpt", "xai", "openrouter", "elevenlabs"])
    .transform((provider) =>
      provider === "openai" || provider === "chatgpt" ? ("off" as const) : provider,
    ),
  environmentId: EnvironmentId.nullable(),
  model: Model,
  voice: Model,
  speed: Speed,
  language: Language,
  skipCodeBlocks: z.boolean(),
  backgroundPlayback: z.boolean().default(true),
});
export type ReadAloudSettings = z.infer<typeof ReadAloudSettings>;

export const READ_ALOUD_SPEEDS = [0.75, 1, 1.25, 1.5] as const;
export const DEFAULT_READ_ALOUD_SETTINGS: ReadAloudSettings = {
  provider: "off",
  environmentId: null,
  model: "",
  voice: "",
  speed: 1,
  language: "auto",
  skipCodeBlocks: true,
  backgroundPlayback: true,
};
export const ReadAloudPreference = ReadAloudSettings.default(() => ({
  ...DEFAULT_READ_ALOUD_SETTINGS,
}));

export const SPEECH_SYNTHESIS_MAX_TEXT = 32_000;
export const SPEECH_SYNTHESIS_AUDIO_PATH = "/api/voice/synthesis/audio";
export const WORD_TIMING_MODEL_ID = "word-timing";

export const SpeechSynthesisRequest = z.looseObject({
  text: z.string().min(1).max(SPEECH_SYNTHESIS_MAX_TEXT),
  model: Model,
  voice: Model,
  speed: Speed,
  language: Language,
  /** UTF-16 offset into the text where playback starts. */
  from: NonNegativeInt.optional(),
});
export type SpeechSynthesisRequest = z.infer<typeof SpeechSynthesisRequest>;

export const SpeechSynthesisStream = z.looseObject({ token: TrimmedNonEmptyString });
export type SpeechSynthesisStream = z.infer<typeof SpeechSynthesisStream>;
export const SpeechSynthesisAudio = z.looseObject({
  body: z.instanceof(ReadableStream<Uint8Array>),
  contentType: z.string().optional(),
});
export type SpeechSynthesisAudio = z.infer<typeof SpeechSynthesisAudio>;

export const ReadAloudWordTimings = forwardCompatibleLiteral(["provider", "boundary", "estimated"]);
export type ReadAloudWordTimings = z.infer<typeof ReadAloudWordTimings>;

export const SpeechSynthesisWord = z.looseObject({
  start: z.number().int(),
  end: z.number().int(),
  startSeconds: z.number(),
  endSeconds: z.number(),
});
export type SpeechSynthesisWord = z.infer<typeof SpeechSynthesisWord>;

export const SpeechSynthesisLevel = z.looseObject({ seconds: z.number(), level: z.number() });
export type SpeechSynthesisLevel = z.infer<typeof SpeechSynthesisLevel>;

export const SpeechSynthesisTimingsRequest = z.looseObject({
  token: TrimmedNonEmptyString,
  after: NonNegativeInt,
  levelsAfter: NonNegativeInt.optional(),
});
export type SpeechSynthesisTimingsRequest = z.infer<typeof SpeechSynthesisTimingsRequest>;
export const SpeechSynthesisTimings = z.looseObject({
  words: z.array(SpeechSynthesisWord),
  levels: z.array(SpeechSynthesisLevel).optional(),
  done: z.boolean(),
  durationSeconds: z.number().optional(),
});
export type SpeechSynthesisTimings = z.infer<typeof SpeechSynthesisTimings>;

export const SpeechMathRequest = z.looseObject({
  formulas: z
    .array(z.looseObject({ tex: z.string().max(SPEECH_SYNTHESIS_MAX_TEXT), display: z.boolean() }))
    .max(1_000),
  language: Language,
});
export type SpeechMathRequest = z.infer<typeof SpeechMathRequest>;
export const SpeechMath = z.looseObject({ words: z.array(z.string().nullable()) });
export type SpeechMath = z.infer<typeof SpeechMath>;

export const SpeechSynthesisModelInstall = z.looseObject({
  state: forwardCompatibleLiteral(["downloadable", "downloading", "verifying", "installed"]),
  size: z.number(),
  downloaded: z.number().optional(),
  linkedFrom: z.string().optional(),
});
export type SpeechSynthesisModelInstall = z.infer<typeof SpeechSynthesisModelInstall>;
export const SpeechSynthesisPrepareRequest = z.looseObject({ model: Model });
export type SpeechSynthesisPrepareRequest = z.infer<typeof SpeechSynthesisPrepareRequest>;
export const SpeechSynthesisModelRequest = z.looseObject({ modelId: Model.min(1) });
export type SpeechSynthesisModelRequest = z.infer<typeof SpeechSynthesisModelRequest>;

export const SpeechSynthesisCatalog = z.looseObject({
  defaultModel: z.string(),
  apiKeyProvider: CloudSpeechProvider.nullable(),
  supportsModelSelection: z.boolean(),
  supportsVoiceSelection: z.boolean(),
  speedAppliedByProvider: z.boolean(),
  wordTimings: ReadAloudWordTimings.optional(),
  wordTimingModel: SpeechSynthesisModelInstall.optional(),
  error: z.string().optional(),
  models: z.array(
    z.looseObject({
      id: z.string(),
      name: z.string(),
      description: z.string().optional(),
      voices: z.array(z.string()),
      voiceNames: z.record(z.string(), z.string()).optional(),
      languages: z.array(z.string()).optional(),
      recommended: z.boolean().optional(),
      install: SpeechSynthesisModelInstall.optional(),
      speedAppliedByProvider: z.boolean().optional(),
    }),
  ),
});
export type SpeechSynthesisCatalog = z.infer<typeof SpeechSynthesisCatalog>;

export const SpeechSynthesisError = z.looseObject({
  _tag: z.literal("SpeechSynthesisError"),
  provider: SpeechSynthesisProvider,
  reason: forwardCompatibleLiteral([
    "missing-key",
    "key-changed",
    "unreadable-key",
    "rejected-key",
    "rate-limit",
    "unavailable",
    "model-unavailable",
    "missing-model",
  ]),
});
export type SpeechSynthesisError = z.infer<typeof SpeechSynthesisError>;
