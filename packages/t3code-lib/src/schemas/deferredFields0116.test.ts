import { describe, expect, it } from "vite-plus/test";
import { AttachmentCreateUploadUrlInput } from "./assets.ts";
import { AuthCreatePairingCredentialInput } from "./auth.ts";
import {
  ChatAttachmentInput,
  ChatFileAttachment,
  PROVIDER_SEND_TURN_MAX_DIRECT_FILE_BYTES,
  PROVIDER_SEND_TURN_MAX_FILE_BYTES,
} from "./orchestration/attachments.ts";
import { RuntimeRequestRespondCommand, ThreadGroupSetCommand } from "./orchestration/commands.ts";
import { OrchestrationV2SearchThreadInput } from "./orchestration/threadFind.ts";
import { ThreadHandoffCancelInput } from "./orchestration/threadHandoff.ts";
import { ProjectCloneStartInput } from "./projectClone.ts";
import { ScheduledTask, ScheduledTaskUpsertInput } from "./scheduledTask.ts";
import { ServerSettingsPatch } from "./settingsPatch.ts";
import { SpeechStreamCommand } from "./speechStream.ts";
import { DEFAULT_SPEECH_TRANSCRIPTION_OPTIONS } from "../http/speechAudio.ts";

describe("deferred 0.1.16 fields", () => {
  it("validates the opt-in and refuses key binding on peer-link credentials", () => {
    expect(
      AuthCreatePairingCredentialInput.parse({ bindToSessionKey: true, access: "read-only" }),
    ).toEqual({ bindToSessionKey: true, access: "read-only" });
    expect(AuthCreatePairingCredentialInput.safeParse({ bindToSessionKey: false }).success).toBe(
      false,
    );
    expect(
      AuthCreatePairingCredentialInput.safeParse({
        bindToSessionKey: true,
        purpose: "peer-link",
        access: "read-only",
      }).success,
    ).toBe(false);
  });

  it("validates optional stock write fields in their registered payloads", () => {
    expect(
      ThreadGroupSetCommand.safeParse({
        type: "thread.group.set",
        commandId: "command",
        threadId: "thread",
        group: null,
        expectedGroup: { id: "no spaces", name: "Sample" },
      }).success,
    ).toBe(false);
    expect(
      RuntimeRequestRespondCommand.safeParse({
        type: "runtime-request.respond",
        commandId: "command",
        threadId: "thread",
        requestId: "sample",
        createdBy: 42,
      }).success,
    ).toBe(false);
    expect(RuntimeRequestRespondCommand.shape.creationSource.parse("mobile")).toBe("mobile");
    expect(ThreadHandoffCancelInput.safeParse({ threadId: "thread", handoffId: " " }).success).toBe(
      false,
    );
    expect(ProjectCloneStartInput.shape.subdirectory.safeParse(" ").success).toBe(false);
    expect(ScheduledTask.shape.gateScript.safeParse(null).success).toBe(false);
    expect(ScheduledTaskUpsertInput.shape.gateScript.parse(null)).toBeNull();
    expect(ScheduledTaskUpsertInput.shape.gateScript.safeParse(" ").success).toBe(false);
  });

  it("checks settings patch values and accepts a guarded update", () => {
    const update = { kind: "openaiCompatible", baseUrl: "http://sample.invalid:9/v1" };
    const patch = { textGenerators: { sample: { update } } };
    expect(ServerSettingsPatch.parse(patch)).toEqual(patch);
    for (const invalid of [
      { threadGroupsEnabled: "true" },
      { backgroundCompactionEnabled: "true" },
      { dismissedMcpSignIns: [1] },
      { disabledAgentMcpServers: [1] },
      { textGenerators: { sample: { update: { ...update, kind: "sample" } } } },
    ]) {
      expect(ServerSettingsPatch.safeParse(invalid).success).toBe(false);
    }
  });

  it("bounds both context strings without trimming them", () => {
    const start = { entryId: "sample", occurrence: 0, near: { before: " ", after: "" } };
    const input = { threadId: "thread", query: "sample", start };
    expect(OrchestrationV2SearchThreadInput.parse(input)).toEqual(input);
    for (const side of ["before", "after"]) {
      expect(
        OrchestrationV2SearchThreadInput.safeParse({
          ...input,
          start: { ...start, near: { ...start.near, [side]: "a".repeat(257) } },
        }).success,
      ).toBe(false);
    }
  });

  it("validates the PCM16 and acknowledgement flags without changing omitted defaults", () => {
    const start = { type: "start", options: DEFAULT_SPEECH_TRANSCRIPTION_OPTIONS };
    expect(SpeechStreamCommand.parse(start)).toEqual(start);
    expect(SpeechStreamCommand.safeParse({ ...start, audioEncoding: "opus" }).success).toBe(false);
    expect(SpeechStreamCommand.safeParse({ ...start, partialText: "false" }).success).toBe(false);
  });

  it("signs files up to 2 GiB and encodes the compatibility size for every oversized outbound file", () => {
    const file = {
      type: "file",
      id: "sample",
      name: "sample.bin",
      mimeType: "application/octet-stream",
      sizeBytes: PROVIDER_SEND_TURN_MAX_DIRECT_FILE_BYTES,
    };
    const encoded = {
      ...file,
      sizeBytes: PROVIDER_SEND_TURN_MAX_FILE_BYTES,
      fullSizeBytes: file.sizeBytes,
    };
    expect(AttachmentCreateUploadUrlInput.safeParse(file).success).toBe(true);
    expect(ChatAttachmentInput.parse(file)).toEqual(encoded);
    expect(ChatAttachmentInput.parse(encoded)).toEqual(encoded);
    expect(ChatFileAttachment.parse(encoded)).toEqual(encoded);
    for (const schema of [
      AttachmentCreateUploadUrlInput,
      ChatAttachmentInput,
      ChatFileAttachment,
    ]) {
      expect(schema.safeParse({ ...file, sizeBytes: file.sizeBytes + 1 }).success).toBe(false);
    }
    const smaller = { ...file, sizeBytes: PROVIDER_SEND_TURN_MAX_FILE_BYTES };
    expect(ChatAttachmentInput.parse(smaller)).toEqual(smaller);
  });
});
