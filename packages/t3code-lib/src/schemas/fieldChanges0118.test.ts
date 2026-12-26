import { describe, expect, it } from "vite-plus/test";
import environment from "../../test/fixtures/environment.json" with { type: "json" };
import config from "../../test/fixtures/server-config.json" with { type: "json" };
import { AuthClientSession } from "./auth.ts";
import { ExecutionEnvironmentDescriptor } from "./environment.ts";
import { EnvironmentRequestInvalidError } from "./httpErrors.ts";
import { OrchestrationV2CommandOutputFrame } from "./orchestration/commandOutput.ts";
import { OrchestrationV2Notification } from "./orchestration/messages.ts";
import { ModelSelection } from "./orchestration/model.ts";
import { ProviderAuthInteraction, ProviderAuthResponse } from "./providerSetup.ts";
import {
  SourceControlPublishHostInput,
  SourceControlPublishRepositoryInput,
} from "./sourceControl.ts";
import {
  ScheduledTaskWebhookFilter,
  ScheduledTaskWebhookFilterRecord,
} from "./scheduledTaskSchedule.ts";
import { ServerConfig, ServerConfigStreamEvent } from "./server.ts";
import { UsageProviderKind } from "./usage.ts";

const at = "2030-01-01T00:00:00.000Z";
const telemetry = { effectiveTier: "minimal", configuredTier: "full", paused: true };

describe("stock 0.1.18 existing calls", () => {
  it("types observed capabilities and rejects invalid capability fields", () => {
    const descriptor = ExecutionEnvironmentDescriptor.parse(environment);
    expect(descriptor.capabilities).toMatchObject({
      base64FileTransfer: true,
      createWorktreeAhead: true,
      projectMcpServerEdits: true,
      telemetryTiers: true,
      cloudMintKeyManifests: true,
      reviewFileGroups: true,
      wrappedHistory: true,
    });
    expect(
      ExecutionEnvironmentDescriptor.safeParse({
        ...environment,
        capabilities: { ...environment.capabilities, reviewFileGroups: 1 },
      }).success,
    ).toBe(false);
  });

  it("decodes config telemetry in its initial config and both settings updates", () => {
    expect(ServerConfig.parse(config)).toMatchObject({
      pastedSecretReferences: true,
      observability: {
        telemetry: { effectiveTier: "minimal", configuredTier: "minimal" },
      },
      settings: {
        agentFeedback: { mode: "on-request" },
        deleteOldToolCalls: false,
        eagerMcpServers: [],
      },
    });
    for (const [type, fields] of [
      ["settingsUpdated", { settings: {} }],
      ["settingsPatched", { set: {} }],
    ] as const) {
      const event = {
        version: 1,
        type,
        payload: { ...fields, telemetry, relayTracingAllowed: false },
      };
      expect(ServerConfigStreamEvent.parse(event)).toEqual(event);
      const malformed = {
        ...event,
        payload: { ...event.payload, telemetry: { ...telemetry, paused: "yes" } },
      };
      expect(ServerConfigStreamEvent.safeParse(malformed).success).toBe(false);
    }
    expect(
      ServerConfigStreamEvent.parse({
        version: 1,
        type: "snapshotUnchanged",
        serverTime: at,
      }),
    ).toMatchObject({ type: "snapshotUnchanged", serverTime: at });
  });

  it("accepts plaintext sign-in storage only with a boolean decision", () => {
    expect(ProviderAuthInteraction.parse({ type: "plaintextStorage", id: "flow-1" })).toEqual({
      type: "plaintextStorage",
      id: "flow-1",
    });
    expect(ProviderAuthResponse.parse({ type: "plaintextStorage", allow: false })).toEqual({
      type: "plaintextStorage",
      allow: false,
    });
    expect(ProviderAuthResponse.safeParse({ type: "plaintextStorage", allow: "yes" }).success).toBe(
      false,
    );
  });

  it("keeps legacy webhook filters readable while rejecting malformed writes", () => {
    for (const path of ["body.", "body..action", "body. .action"]) {
      const filter = { op: "exists", path };
      expect(ScheduledTaskWebhookFilterRecord.parse(filter)).toEqual(filter);
      expect(ScheduledTaskWebhookFilter.safeParse(filter).success).toBe(false);
    }
    expect(
      ScheduledTaskWebhookFilter.parse({ op: "exists", path: "body.items.[].id" }),
    ).toMatchObject({
      path: "body.items.[].id",
    });
  });

  it("retains notification source details through legacy and current discriminators", () => {
    const summary = { outcome: "completed", summary: "Sample work" };
    expect(
      OrchestrationV2Notification.parse({
        ...summary,
        source: { kind: "background_command", commandCount: 2 },
        threads: [{ threadId: "sample-thread" }],
      }),
    ).toMatchObject({
      source: { kind: "command", commandCount: 2 },
      threads: [{ threadId: "sample-thread" }],
    });
    expect(
      OrchestrationV2Notification.parse({
        ...summary,
        source: { kind: "system", launchedThreadId: "sample-thread" },
      }),
    ).toMatchObject({ source: { kind: "system", launchedThreadId: "sample-thread" } });
    expect(
      OrchestrationV2Notification.parse({
        ...summary,
        source: { kind: "monitor", approvalBatch: { total: 2, lines: ["Approved"] } },
      }),
    ).toMatchObject({
      source: { kind: "monitor", approvalBatch: { total: 2, lines: ["Approved"] } },
    });
    expect(
      OrchestrationV2Notification.safeParse({
        ...summary,
        source: { kind: "command", commandCount: 0 },
      }).success,
    ).toBe(false);
  });

  it("keeps unavailable command output paths nullable and validates a reported path", () => {
    const frame = { kind: "replace", text: "Sample preview", truncated: false, running: false };
    expect(
      OrchestrationV2CommandOutputFrame.parse({ ...frame, savedOutputPath: null }).savedOutputPath,
    ).toBeNull();
    expect(OrchestrationV2CommandOutputFrame.parse(frame).savedOutputPath).toBeUndefined();
    expect(
      OrchestrationV2CommandOutputFrame.safeParse({ ...frame, savedOutputPath: 1 }).success,
    ).toBe(false);
  });

  it("preserves source-control paths and resolves the legacy model provider on a null instance", () => {
    const input = {
      cwd: "/srv/sample ",
      provider: "github",
      repository: "example",
      visibility: "private",
    };
    expect(SourceControlPublishRepositoryInput.parse(input).cwd).toBe(input.cwd);
    expect(SourceControlPublishRepositoryInput.safeParse({ ...input, cwd: "  " }).success).toBe(
      false,
    );
    const hostInput = { cwd: input.cwd, provider: input.provider };
    expect(SourceControlPublishHostInput.parse(hostInput).cwd).toBe(input.cwd);
    expect(SourceControlPublishHostInput.safeParse({ ...hostInput, cwd: "  " }).success).toBe(
      false,
    );
    expect(ModelSelection.parse({ provider: "sample", model: "demo", instanceId: null })).toEqual({
      instanceId: "sample",
      model: "demo",
    });
  });

  it("recognizes GitHub Copilot usage and the speech model mismatch reason", () => {
    expect(UsageProviderKind.parse("githubCopilot")).toBe("githubCopilot");
    expect(
      EnvironmentRequestInvalidError.parse({
        _tag: "EnvironmentRequestInvalidError",
        code: "invalid_request",
        reason: "speech_model_unmatched",
        traceId: "trace-1",
      }),
    ).toMatchObject({ reason: "speech_model_unmatched" });
  });

  it("validates the device key on a user session while allowing older session rows", () => {
    const session = {
      sessionId: "sample-session",
      subject: "sample-subject",
      scopes: ["orchestration:read"],
      method: "dpop-access-token",
      client: { label: "Example", deviceType: "desktop" },
      issuedAt: at,
      expiresAt: at,
      lastConnectedAt: null,
      connected: false,
      current: false,
    };
    const bound = { ...session, proofKeyThumbprint: "sample-thumbprint" };
    expect(AuthClientSession.parse(bound).proofKeyThumbprint).toBe("sample-thumbprint");
    expect(AuthClientSession.parse(session).proofKeyThumbprint).toBeUndefined();
    expect(AuthClientSession.safeParse({ ...session, proofKeyThumbprint: 42 }).success).toBe(false);
  });
});
