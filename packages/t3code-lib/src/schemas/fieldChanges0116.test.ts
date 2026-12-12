import { describe, expect, it } from "vite-plus/test";
import { makeAppThread, makeShellThread } from "../../test/support/threadFixtures.ts";
import { AssetCreateUrlResult, AssetResource } from "./assets.ts";
import { DeviceSession } from "./device.ts";
import { ExecutionEnvironmentCapabilities } from "./environment.ts";
import { EnvironmentAuthInvalidError, EnvironmentRequestInvalidError } from "./httpErrors.ts";
import { KeybindingCommand, KeybindingCommandInput } from "./keybindings.ts";
import { ManagedPolicySummaryLimits } from "./managedPolicy.ts";
import { ChatFileAttachment } from "./orchestration/attachments.ts";
import { OrchestrationV2DomainEvent } from "./orchestration/events.ts";
import { ReviewCommentContextRecord } from "./orchestration/messageContext.ts";
import { OrchestrationV2Notification } from "./orchestration/messages.ts";
import { OrchestrationV2PendingBackgroundTask } from "./orchestration/providerState.ts";
import { OrchestrationV2ThreadShellPatch } from "./orchestration/shell.ts";
import { OrchestrationProjectShell } from "./orchestration/shellProject.ts";
import { OrchestrationV2AppThread } from "./orchestration/thread.ts";
import {
  OrchestrationV2HandoffRequestFields,
  OrchestrationV2ThreadHandoff,
} from "./orchestration/threadHandoff.ts";
import { PreviewEvent } from "./preview.ts";
import { PreviewViewerMessage } from "./previewViewer.ts";
import {
  Project,
  ProjectFaviconPath,
  ProjectListEntriesInput,
  ProjectUpdatePayload,
} from "./projects.ts";
import { ServerProviderModel } from "./provider.ts";
import { PullRequestDetail, PullRequestSummary } from "./pullRequestDetail.ts";
import { ProjectListEntriesError } from "./rpcErrors/projects.ts";
import { GitManagerError } from "./rpcErrors/vcs.ts";
import { ServerSettings } from "./server.ts";
import { EnvironmentSpeechStatus } from "./speech.ts";

const at = "2030-01-01T00:00:00.000Z";

describe("existing calls on stock 0.1.16", () => {
  it("preserves whitespace in project paths and accepts longer asset paths and URLs", () => {
    const cwd = "/srv/sample ";
    const faviconPath = " icon.png";
    expect(ProjectListEntriesInput.parse({ cwd }).cwd).toBe(cwd);
    expect(
      ProjectListEntriesError.parse({ _tag: "ProjectListEntriesError", message: "Sample", cwd })
        .cwd,
    ).toBe(cwd);
    expect(ProjectListEntriesInput.safeParse({ cwd: "  " }).success).toBe(false);
    expect(ProjectFaviconPath.parse(faviconPath)).toBe(faviconPath);
    expect(ProjectUpdatePayload.shape.faviconPath.parse(faviconPath)).toBe(faviconPath);
    const path = "a".repeat(4_096);
    expect(AssetResource.safeParse({ _tag: "draft-workspace-file", cwd, path }).success).toBe(true);
    expect(
      AssetResource.safeParse({ _tag: "draft-workspace-file", cwd, path: path + "a" }).success,
    ).toBe(false);
    const relativeUrl = "/api/assets/" + "a".repeat(12_000) + "/sample.png";
    expect(AssetCreateUrlResult.parse({ relativeUrl, expiresAt: 1 }).relativeUrl).toBe(relativeUrl);
    expect(ReviewCommentContextRecord.shape.sectionId.parse(path)).toBe(path);
  });

  it("reads attachments sized above the baseline wire cap", () => {
    const attachment = {
      type: "file",
      id: "sample-file",
      name: "sample.bin",
      mimeType: "application/octet-stream",
      sizeBytes: 50 * 1024 * 1024,
      fullSizeBytes: 2 * 1024 * 1024 * 1024,
    };
    expect(ChatFileAttachment.parse(attachment)).toEqual(attachment);
    expect(
      ChatFileAttachment.safeParse({ ...attachment, fullSizeBytes: attachment.fullSizeBytes + 1 })
        .success,
    ).toBe(false);
  });

  it.each([
    ["project", Project.shape.faviconPath],
    ["shell project", OrchestrationProjectShell.shape.faviconPath],
  ])("preserves a %s favicon path without imposing an image extension", (_, schema) => {
    const path = " sample-icon ";
    expect(schema.parse(path)).toBe(path);
    expect(schema.safeParse("  ").success).toBe(false);
  });

  it("preserves the normalized directory from a project list failure", () => {
    const path = "/srv/sample ";
    expect(ProjectListEntriesError.shape.normalizedCwd.parse(path)).toBe(path);
    expect(ProjectListEntriesError.shape.normalizedCwd.safeParse("  ").success).toBe(false);
  });

  it("recognizes cleanup events and rejects a false marker", () => {
    const thread = makeAppThread();
    const event = {
      id: "event-sample",
      threadId: thread["id"],
      occurredAt: at,
      type: "thread.settled",
      payload: thread,
    };
    expect(OrchestrationV2DomainEvent.parse({ ...event, cleanup: true })).toMatchObject({
      type: "thread.settled",
      cleanup: true,
    });
    expect(OrchestrationV2DomainEvent.safeParse({ ...event, cleanup: false }).success).toBe(false);
  });

  it("reads the accepted handoff ID and failure on a handoff request", () => {
    const { acceptedHandoffId, failure } = OrchestrationV2HandoffRequestFields;
    expect(acceptedHandoffId.parse("sample-handoff")).toBe("sample-handoff");
    expect(acceptedHandoffId.safeParse("  ").success).toBe(false);
    expect(failure.parse("Sample move failed.")).toBe("Sample move failed.");
    expect(failure.safeParse(false).success).toBe(false);
  });

  it.each(["canGoBack", "canGoForward"])("validates %s on a failed preview event", (field) => {
    const event = {
      type: "failed",
      threadId: "thread-sample",
      tabId: "tab-sample",
      createdAt: at,
      serverEpoch: "epoch-sample",
      revision: 1,
      url: "http://127.0.0.1:1/",
      title: "",
      code: -2,
      description: "Sample navigation failed.",
    };
    expect(PreviewEvent.parse({ ...event, [field]: false })).toMatchObject({ [field]: false });
    expect(PreviewEvent.safeParse({ ...event, [field]: "false" }).success).toBe(false);
  });

  it.each(["supportsStreamPcm16", "supportsConcurrentPreparation"])(
    "validates %s on speech status",
    (field) => {
      const status = {
        supported: true,
        state: "ready",
        modelId: "sample-model",
        model: "Sample model",
        size: 1,
        supportsStreaming: true,
        supportsTranslation: false,
        supportsLanguageDetection: false,
        acceleration: "cpu",
        modelUnloadTimeout: "never",
        gpuDevices: [],
      };
      expect(EnvironmentSpeechStatus.parse({ ...status, [field]: true })).toMatchObject({
        [field]: true,
      });
      expect(EnvironmentSpeechStatus.safeParse({ ...status, [field]: 1 }).success).toBe(false);
    },
  );

  it("reads changes to environment, config and session metadata", () => {
    const capabilityFields = {
      sessionKeyPairing: true,
      textGeneratorUpdates: true,
      threadGroups: true,
      runScopedThreadWait: true,
      scheduledTaskGateScripts: true,
      voicePcm16: true,
      fileAttachments: { maxUploadBytes: 2 * 1024 * 1024 * 1024, tailscalePeer: true },
    };
    expect(ExecutionEnvironmentCapabilities.parse(capabilityFields)).toMatchObject(
      capabilityFields,
    );
    expect(
      ExecutionEnvironmentCapabilities.safeParse({ ...capabilityFields, threadGroups: "yes" })
        .success,
    ).toBe(false);
    const settings = {
      promptSuggestionsEnabled: true,
      threadGroupsEnabled: false,
      backgroundCompactionEnabled: false,
      dismissedMcpSignIns: ["sample"],
      disabledAgentMcpServers: ["sample"],
    };
    expect(ServerSettings.parse(settings)).toEqual(settings);
    expect(ServerSettings.parse({})).toEqual({});
    expect(ManagedPolicySummaryLimits.shape.linkedEnvironments.parse(false)).toBe(false);
    expect(ServerProviderModel.shape.supportsAudioInput.parse(true)).toBe(true);
    expect(DeviceSession.shape.openedAs.parse("sample-device")).toBe("sample-device");
    for (const command of ["thread.popout", "chat.citeSelection"]) {
      expect(KeybindingCommand.parse(command)).toBe(command);
      expect(KeybindingCommandInput.parse(command)).toBe(command);
    }
  });

  it("reads additional HTTP and RPC failure details", () => {
    expect(EnvironmentRequestInvalidError.shape.reason.parse("project_not_empty")).toBe(
      "project_not_empty",
    );
    expect(EnvironmentRequestInvalidError.shape.reason.parse("session_key_required")).toBe(
      "session_key_required",
    );
    expect(EnvironmentAuthInvalidError.shape.credentialFailureReason.parse("session_revoked")).toBe(
      "session_revoked",
    );
    expect(GitManagerError.shape.reason.parse("not-pushed")).toBe("not-pushed");
    const mergeQueue = { state: "awaiting-checks", position: 0 };
    expect(PullRequestDetail.shape.mergeQueue.parse(mergeQueue)).toEqual(mergeQueue);
    expect(PullRequestSummary.shape.mergeQueue.parse(mergeQueue)).toEqual(mergeQueue);
    expect(
      PreviewViewerMessage.parse({ type: "unavailable", message: "Sample browser is missing." }),
    ).toEqual({
      type: "unavailable",
      message: "Sample browser is missing.",
    });
  });

  it("reads groups and handoff metadata in thread detail, shell and delta results", () => {
    const group = { id: "sample-group", name: "Sample Group" };
    const sentBundle = {
      attachmentId: "sample-bundle",
      branch: null,
      tip: "sample-tip",
      snapshot: "sample-snapshot",
    };
    const departing = {
      state: "departing",
      handoffId: "sample-handoff",
      environmentId: "sample-peer",
      label: "Sample",
      sentBundle,
    };
    expect(OrchestrationV2ThreadHandoff.parse(departing)).toEqual(departing);
    expect(
      OrchestrationV2AppThread.parse({
        ...makeAppThread(),
        group,
        movedSubagentBranches: ["sample-branch"],
      }),
    ).toMatchObject({
      group,
      movedSubagentBranches: ["sample-branch"],
    });
    expect(makeShellThread({ group }).group).toEqual(group);
    expect(OrchestrationV2ThreadShellPatch.parse({ group: null })).toMatchObject({ group: null });
    expect(
      OrchestrationV2ThreadShellPatch.safeParse({ group: { id: "bad space", name: "Sample" } })
        .success,
    ).toBe(false);
    expect(
      OrchestrationV2PendingBackgroundTask.parse({
        taskId: "sample-task",
        needsUserAction: true,
        needsUserActionAt: at,
      }),
    ).toMatchObject({
      needsUserAction: true,
      needsUserActionAt: at,
    });
    expect(OrchestrationV2Notification.shape.sourceRunId.parse("sample-run")).toBe("sample-run");
  });
});
