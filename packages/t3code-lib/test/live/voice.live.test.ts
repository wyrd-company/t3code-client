// ---
// relationships:
//   verifies: library-transport
// ---
/**
 * The voice routes on a real stock server. No model is downloaded and no cloud provider is called:
 * the cloud transcription has no key, the model writes name a model that does not exist, and a
 * live transcription finds no model. A model link points at an empty folder, so a link that
 * succeeds is not exercised end to end: it needs a model file of the exact size and digest.
 */
import * as NodeFSP from "node:fs/promises";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import { afterAll, describe, expect, it } from "vite-plus/test";
import {
  DEFAULT_SPEECH_TRANSCRIPTION_OPTIONS,
  T3AuthError,
  T3HttpError,
  encodeSpeechPcmRequest,
} from "../../src/index.ts";
import { SpeechAcceleration, SpeechModelUnloadTimeout } from "../../src/schemas/speech.ts";
import { connect, connectWithScopes, hasLiveServer } from "./liveClient.ts";

const refusal = async (promise: Promise<unknown>) => {
  const outcome = await promise.then(
    () => undefined,
    (error: unknown) => error,
  );
  if (!(outcome instanceof T3HttpError)) throw new Error("Expected an HTTP refusal.");
  return { status: outcome.status, tag: outcome.tag, reason: outcome.reason };
};

describe.skipIf(!hasLiveServer)("voice routes", () => {
  const client = connect();
  const missing = { body: { modelId: "sample/missing-model" } };

  afterAll(async () => {
    await client.close();
  });

  it("reads the status, the catalog and the benchmarks", async () => {
    const status = await client.routes.call("voice.status");
    if (status.supported) expect(["cpu", "accelerated"]).toContain(status.benchmarkTier);
    const { models } = await client.routes.call("voice.models");
    expect(models.length).toBeGreaterThan(0);
    const measured = await client.routes.call("voice.models", { query: { benchmarks: "1" } });
    expect(measured.models.some((model) => model.benchmark !== undefined)).toBe(true);
    const descriptor = await client.routes.call("metadata.descriptor");
    expect(descriptor.capabilities?.voiceTranscription).toBe(true);
    expect(descriptor.capabilities?.voicePcm16).toBe(true);
    if (status.supported) expect(status.supportsStreamPcm16).toBe(true);
  });

  it("sets and clears a cloud key, and refuses a cloud transcription without one", async () => {
    await client.routes.call("voice.setCloudKey", {
      params: { provider: "xai" },
      body: { key: "sample-key-value" },
    });
    expect((await client.routes.call("voice.cloudKeys")).xai).toBe(true);
    await client.routes.call("voice.setCloudKey", {
      params: { provider: "xai" },
      body: { key: null },
    });
    expect((await client.routes.call("voice.cloudKeys")).xai).toBe(false);
    const body = encodeSpeechPcmRequest({ s16le: new Uint8Array(2) });
    await expect(
      refusal(
        client.routes.call("voice.transcribeCloud", { params: { provider: "openai" }, body }),
      ),
    ).resolves.toEqual({ status: 422, tag: "CloudSpeechError", reason: "missing-key" });
  });

  it("accepts a warm request without the provider's key and keeps the read scope check", async () => {
    const input = { query: { warm: "openrouter" } } as const;
    await expect(client.routes.call("voice.cloudKeys", input)).resolves.toMatchObject({
      openrouter: false,
    });
    const reader = await connectWithScopes(client, ["orchestration:read"]);
    try {
      await expect(reader.routes.call("voice.cloudKeys", input)).rejects.toMatchObject({
        requiredScope: "orchestration:operate",
      });
    } finally {
      await reader.close();
    }
  });

  it("refuses audio it cannot read and a model it does not know", async () => {
    await expect(
      refusal(client.routes.call("voice.transcribe", { body: new Uint8Array([1, 2, 3]) })),
    ).resolves.toMatchObject({ status: 400, reason: "invalid_audio" });
    for (const route of ["voice.selectModel", "voice.removeModel"] as const)
      await expect(refusal(client.routes.call(route, missing))).resolves.toMatchObject({
        status: 400,
        reason: "invalid_command",
      });
    // The selected model is not installed, so there is nothing to load.
    await expect(refusal(client.routes.call("voice.prepareModel"))).resolves.toMatchObject({
      status: 400,
    });
    const { models } = await client.routes.call("voice.cancelModelDownload", missing);
    expect(models.every((model) => model.state !== "downloading")).toBe(true);
  });

  it("finds no model to link in an empty folder, and asks for the file grant", async () => {
    const status = await client.routes.call("voice.status");
    if (status.supported) expect(status.supportsModelLinking).toBe(true);
    const empty = await NodeFSP.mkdtemp(NodePath.join(NodeOS.tmpdir(), "t3-voice-link-"));
    try {
      await expect(
        refusal(client.routes.call("voice.linkModels", { body: { path: empty } })),
      ).resolves.toMatchObject({ status: 400 });
    } finally {
      await NodeFSP.rm(empty, { recursive: true, force: true });
    }
    const settings = await connectWithScopes(client, ["settings:write"]);
    try {
      await expect(
        settings.routes.call("voice.linkModels", { body: { path: empty } }),
      ).rejects.toMatchObject({ code: "insufficient_scope", requiredScope: "filesystem:read" });
    } finally {
      await settings.close();
    }
  });

  it("changes the acceleration and the unload timeout", async () => {
    const before = await client.routes.call("voice.status");
    if (!before.supported) return;
    const cpu = await client.routes.call("voice.updateAcceleration", {
      body: { acceleration: "cpu" },
    });
    expect(cpu).toMatchObject({ acceleration: "cpu", benchmarkTier: "cpu" });
    const never = await client.routes.call("voice.updateModelUnloadTimeout", {
      body: { timeout: "never" },
    });
    expect(never).toMatchObject({ modelUnloadTimeout: "never" });
    await client.routes.call("voice.updateAcceleration", {
      body: { acceleration: SpeechAcceleration.parse(before.acceleration) },
    });
    await client.routes.call("voice.updateModelUnloadTimeout", {
      body: { timeout: SpeechModelUnloadTimeout.parse(before.modelUnloadTimeout) },
    });
  });

  it.each(["Float32 default", "PCM16"] as const)(
    "opens /ws/voice with %s and ends the stream when no model is installed",
    async (encoding) => {
      // The server decodes `start` and then fails with SpeechModelNotFoundError.
      const stream =
        encoding === "Float32 default"
          ? await client.openSpeechStream()
          : await client.openSpeechStream({
              ...DEFAULT_SPEECH_TRANSCRIPTION_OPTIONS,
              audioEncoding: "pcm16",
              partialText: false,
            });
      const events = [];
      for await (const item of stream) {
        if (item.kind === "decode-error") throw item.error;
        events.push(item.value);
      }
      expect(events).toEqual([{ type: "error", message: expect.any(String) }]);
      expect(await stream.closed).toEqual({ code: 1008, reason: "Speech stream ended" });
    },
  );

  it("refuses a live transcription without orchestration:operate", async () => {
    const reader = await connectWithScopes(client, ["orchestration:read"]);
    try {
      await expect(reader.openSpeechStream()).rejects.toBeInstanceOf(T3AuthError);
    } finally {
      await reader.close();
    }
  });
});
