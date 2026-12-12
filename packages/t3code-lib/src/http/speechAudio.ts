// ---
// relationships:
//   implements: library-transport
// ---
/**
 * The body of `voice.transcribe` and `voice.transcribeCloud`: a four-byte little-endian length,
 * the UTF-8 JSON of the transcription options, then 16 kHz mono PCM. The header high bit marks PCM16. Mirrors
 * `encodeSpeechPcmRequest` in upstream `packages/shared/src/speech.ts`.
 */
import { T3PreconditionError } from "../errors.ts";
import { SpeechTranscriptionOptions } from "../schemas/speech.ts";

/** The stock limit in bytes for HTTP options JSON or a speech stream start frame. */
export const SPEECH_MAX_OPTIONS_BYTES = 300_000;

/** The default recognition preferences, as upstream's clients send them. */
export const DEFAULT_SPEECH_TRANSCRIPTION_OPTIONS = {
  speechLanguage: "auto",
  speechTranslateToEnglish: false,
  speechCustomWords: [],
  speechRemoveFillerWords: true,
  speechSilenceFiltering: true,
} as const satisfies SpeechTranscriptionOptions;

/** 16 kHz mono Float32 bytes, or signed 16-bit little-endian bytes for a voicePcm16 server. */
export type SpeechPcm = Uint8Array | { readonly s16le: Uint8Array };

const PCM16_FLAG = 0x8000_0000;

/**
 * Frames 16 kHz mono PCM with its recognition options as the body of `voice.transcribe`
 * or `voice.transcribeCloud`. Raises `T3PreconditionError` for invalid options, for audio that is
 * not whole samples and for options over `SPEECH_MAX_OPTIONS_BYTES`.
 */
export function encodeSpeechPcmRequest(
  pcm: SpeechPcm,
  options: SpeechTranscriptionOptions = DEFAULT_SPEECH_TRANSCRIPTION_OPTIONS,
): Uint8Array<ArrayBuffer> {
  const parsed = SpeechTranscriptionOptions.safeParse(options);
  if (!parsed.success)
    throw new T3PreconditionError(`Speech options are invalid: ${parsed.error.message}`);
  const pcm16 = "s16le" in pcm;
  const audio = pcm16 ? pcm.s16le : pcm;
  const sampleBytes = pcm16 ? Int16Array.BYTES_PER_ELEMENT : Float32Array.BYTES_PER_ELEMENT;
  if (audio.byteLength === 0 || audio.byteLength % sampleBytes !== 0) {
    throw new T3PreconditionError(
      `Speech audio must be one or more ${pcm16 ? "PCM16" : "Float32"} samples.`,
    );
  }
  const metadata = new TextEncoder().encode(JSON.stringify(parsed.data));
  if (metadata.byteLength > SPEECH_MAX_OPTIONS_BYTES)
    throw new T3PreconditionError("Speech options are too large.");
  const body = new Uint8Array(4 + metadata.byteLength + audio.byteLength);
  new DataView(body.buffer).setUint32(0, metadata.byteLength + (pcm16 ? PCM16_FLAG : 0), true);
  body.set(metadata, 4);
  body.set(audio, 4 + metadata.byteLength);
  return body;
}
