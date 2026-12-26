// ---
// relationships:
//   implements: library-transport
// ---
/**
 * The body of `voice.transcribe` and `voice.transcribeCloud`: a four-byte little-endian length,
 * the UTF-8 JSON of the transcription options, then audio bytes. The header marks PCM16 or M4A. Mirrors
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

/** PCM or encoded M4A bytes for the HTTP transcription routes. */
export type SpeechUpload = SpeechPcm | { readonly m4a: Uint8Array };

const PCM16_FLAG = 0x8000_0000;
const M4A_FLAG = 0x4000_0000;

/**
 * Frames audio and recognition options for `voice.transcribe` or `voice.transcribeCloud`.
 * Send `{ m4a }` to the local route when `voiceM4a` is `decode`, or to the cloud route when
 * it is `passthrough` or `decode`. M4A bytes are passed through to the server. Raises
 * `T3PreconditionError` for missing audio, incomplete PCM samples, or invalid or oversized options.
 */
export function encodeSpeechPcmRequest(
  upload: SpeechUpload,
  options: SpeechTranscriptionOptions = DEFAULT_SPEECH_TRANSCRIPTION_OPTIONS,
): Uint8Array<ArrayBuffer> {
  const parsed = SpeechTranscriptionOptions.safeParse(options);
  if (!parsed.success)
    throw new T3PreconditionError(`Speech options are invalid: ${parsed.error.message}`);
  const { audio, flag } =
    "m4a" in upload
      ? { audio: upload.m4a, flag: M4A_FLAG }
      : "s16le" in upload
        ? { audio: upload.s16le, flag: PCM16_FLAG }
        : { audio: upload, flag: 0 };
  if (flag === M4A_FLAG) {
    if (audio.byteLength === 0)
      throw new T3PreconditionError("M4A speech audio needs a recording.");
  } else {
    const pcm16 = flag === PCM16_FLAG;
    const sampleBytes = pcm16 ? Int16Array.BYTES_PER_ELEMENT : Float32Array.BYTES_PER_ELEMENT;
    if (audio.byteLength === 0 || audio.byteLength % sampleBytes !== 0) {
      throw new T3PreconditionError(
        `Speech audio must be one or more ${pcm16 ? "PCM16" : "Float32"} samples.`,
      );
    }
  }
  const metadata = new TextEncoder().encode(JSON.stringify(parsed.data));
  if (metadata.byteLength > SPEECH_MAX_OPTIONS_BYTES)
    throw new T3PreconditionError("Speech options are too large.");
  const body = new Uint8Array(4 + metadata.byteLength + audio.byteLength);
  new DataView(body.buffer).setUint32(0, metadata.byteLength + flag, true);
  body.set(metadata, 4);
  body.set(audio, 4 + metadata.byteLength);
  return body;
}
