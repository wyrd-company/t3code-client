// ---
// relationships:
//   demonstrates: [command-line, mcp]
//   references: [documentation, testing]
// ---
// Reproducibly capture terminal workflow recordings for t3c and t3mcp
// against a fresh isolated pinned stock T3 Code server. Never contacts a live server.
// Usage: task docs:captures (or node scripts/docs/captureWorkflows.mjs)
import * as NodeChildProcess from "node:child_process";
import * as NodeCrypto from "node:crypto";
import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";
import {
  T3Client,
  providerInstanceId,
  runId,
  threadId,
} from "../../packages/t3code-lib/dist/index.js";
import setupServer from "../../packages/t3code-lib/test/live/globalSetup.ts";
import { sanitizeDemoOutput } from "../../packages/t3code-cli/scripts/demoSafety.ts";

const repository = NodePath.resolve(import.meta.dirname, "../..");
const cliBin = NodePath.join(repository, "packages/t3code-cli/dist/cli.js");
const mcpBin = NodePath.join(repository, "packages/t3code-mcp/dist/cli.js");
const font = process.env.CAPTURE_FONT ?? "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf";

for (const key of [
  "T3_LIVE_URL",
  "T3_LIVE_TOKEN",
  "T3_LIVE_HOME",
  "T3_LIVE_WORKSPACE",
  "T3_LIVE_KEEP",
  "T3_LIVE_QUEUED",
  "T3_SERVER_URL",
  "T3_TOKEN",
  "T3CODE_HOME",
  "T3C_CONFIG",
  "T3C_CREDENTIAL_STORE",
  "BAO_ADDR",
  "BAO_TOKEN",
  "VAULT_ADDR",
  "VAULT_TOKEN",
  "DAGU_HOME",
]) {
  delete process.env[key];
}

const root = await NodeFSP.mkdtemp("/tmp/t3c-workflow-captures-");
const configHome = NodePath.join(root, "config");
const binDir = NodePath.join(root, "bin");
await NodeFSP.mkdir(configHome, { recursive: true });
await NodeFSP.mkdir(binDir, { recursive: true });

// Put a local t3c shim on PATH so Dagu workflows invoke this checkout's built CLI.
const t3cShim = NodePath.join(binDir, "t3c");
await NodeFSP.writeFile(
  t3cShim,
  `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(cliBin)} "$@"\n`,
  { mode: 0o755 },
);

// Deterministic local ACP agent for offline capture turns (new run, continuation,
// timeout interruption, queue hold, and library quick start).
const captureStubAgent = NodePath.join(root, "captureStubAgent.mjs");
await NodeFSP.writeFile(
  captureStubAgent,
  `import * as NodeReadline from "node:readline";
const send = (message) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + "\\n");
let active;
const reply = (sessionId, text) =>
  send({
    method: "session/update",
    params: { sessionId, update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text } } },
  });
NodeReadline.createInterface({ input: process.stdin }).on("line", (line) => {
  const { id, method, params } = JSON.parse(line);
  if (method === "session/cancel") {
    if (active) {
      send({ id: active.id, result: { stopReason: "cancelled" } });
      active = undefined;
    }
    return;
  }
  if (id === undefined) return;
  if (method === "initialize") {
    send({
      id,
      result: {
        protocolVersion: 1,
        agentInfo: { name: "capture-stub", version: "1.0.0" },
        agentCapabilities: { loadSession: false },
        authMethods: [],
      },
    });
    return;
  }
  if (method === "session/new") {
    send({
      id,
      result: {
        sessionId: "capture-session",
        models: {
          currentModelId: "gpt-6-luna",
          availableModels: [{ modelId: "gpt-6-luna", name: "Sample model" }],
        },
      },
    });
    return;
  }
  if (method === "session/prompt") {
    const raw = params?.prompt?.find((part) => part.type === "text")?.text ?? "";
    const text = /\\n<user_request>\\n([\\s\\S]*)\\n<\\/user_request>$/u.exec(raw)?.[1] ?? raw;
    const sessionId = params?.sessionId ?? "capture-session";
    if (text.includes("sleep 30 seconds") || text.includes("Hold queue")) {
      active = { id, sessionId };
      return;
    }
    if (text.includes("Reply READY")) reply(sessionId, "READY");
    else if (text.includes("replace the answer with NEXT")) reply(sessionId, "NEXT");
    else if (text.includes("Reply SAMPLE")) reply(sessionId, "SAMPLE");
    else reply(sessionId, "OK");
    send({ id, result: { stopReason: "end_turn" } });
    return;
  }
  send({ id, result: {} });
});
`,
);

const cleanEnv = {
  ...process.env,
  PATH: `${binDir}:${process.env.PATH ?? ""}`,
  TMPDIR: root,
  T3C_CONFIG_HOME: configHome,
};

function requireFields(obj, keys, label) {
  if (!obj || typeof obj !== "object") {
    throw new Error(`${label} is missing or not an object.`);
  }
  const picked = {};
  for (const key of keys) {
    if (obj[key] === undefined) {
      throw new Error(
        `${label} is missing expected field "${key}". Actual keys: ${Object.keys(obj).join(", ")}`,
      );
    }
    picked[key] = obj[key];
  }
  return picked;
}

function runCli(args, input) {
  const result = NodeChildProcess.spawnSync(process.execPath, [cliBin, ...args], {
    env: cleanEnv,
    encoding: "utf8",
    ...(input === undefined ? {} : { input }),
  });
  if (result.error) throw result.error;
  return {
    status: result.status ?? 1,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
  };
}

async function callMcpStdio(args, requests) {
  const expectedIds = new Set(requests.filter((msg) => msg.id !== undefined).map((msg) => msg.id));
  return await new Promise((resolve, reject) => {
    const child = NodeChildProcess.spawn(process.execPath, [mcpBin, ...args], {
      env: cleanEnv,
      stdio: ["pipe", "pipe", "pipe"],
    });
    const responses = [];
    let buffer = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      reject(
        new Error(
          `Timed out waiting for MCP responses. Received: ${JSON.stringify(responses)} stderr=${stderr}`,
        ),
      );
    }, 20_000);
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.stdout.on("data", (chunk) => {
      buffer += chunk;
      for (let nl = buffer.indexOf("\n"); nl !== -1; nl = buffer.indexOf("\n")) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (!line) continue;
        const parsed = JSON.parse(line);
        responses.push(parsed);
        if (parsed.id !== undefined) expectedIds.delete(parsed.id);
        if (expectedIds.size === 0) child.stdin.end();
      }
    });
    child.once("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.once("exit", (code) => {
      clearTimeout(timer);
      resolve({ status: code ?? 0, responses, stderr });
    });
    for (const msg of requests) child.stdin.write(`${JSON.stringify(msg)}\n`);
  });
}

function sanitizeText(text, secrets, replacements) {
  let out = sanitizeDemoOutput(text, secrets);
  for (const [from, to] of replacements) {
    if (from) out = out.replaceAll(from, to);
  }
  for (const secret of secrets) {
    if (secret && out.includes(secret)) {
      throw new Error("Sanitized capture output still contains a secret.");
    }
  }
  return out;
}

function redactWebhookToken(value, label) {
  return typeof value === "string"
    ? value
        .replace(/\/api\/hooks\/[^/]+\/[^/?#]+/gu, `/api/hooks/task-webhook-1/<${label}>`)
        .replace(/\/webhooks\/[^/?#]+/gu, `/webhooks/<${label}>`)
    : value;
}

function renderFrames(frames, outputPath, size = "960x460") {
  const background = "#17212d";
  const args = [];
  for (const { delay, lines } of frames) {
    args.push(
      "(",
      "-delay",
      String(delay),
      "-background",
      background,
      "-fill",
      "#ecf2f8",
      "-font",
      font,
      "-pointsize",
      "16",
      "-interline-spacing",
      "4",
      "-size",
      size,
      "-gravity",
      "northwest",
      `caption:${lines.join("\n").replaceAll("\\", "\\\\").replaceAll("%", "%%")}`,
      "-bordercolor",
      background,
      "-border",
      "20",
      ")",
    );
  }
  if (outputPath.endsWith(".gif")) {
    args.push("-loop", "0");
  }
  args.push(outputPath);
  NodeChildProcess.execFileSync("magick", args, { stdio: "inherit" });
}

async function waitForCondition(check, label, timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const result = await check();
    if (result) return result;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Timed out waiting for ${label} after ${timeoutMs}ms.`);
}

let teardown;
try {
  teardown = await setupServer();
  const serverUrl = process.env.T3_LIVE_URL;
  const adminToken = process.env.T3_LIVE_TOKEN;
  const workspace = process.env.T3_LIVE_WORKSPACE;
  if (!serverUrl || !adminToken || !workspace) {
    throw new Error("Isolated test server did not export expected environment.");
  }

  const issuer = T3Client.create({ baseUrl: serverUrl, accessToken: adminToken });
  let pairingCredential;
  let environmentLabel;
  let environmentId;
  let sampleProvider;
  let sampleModel;
  let projectId;
  let existingProviders = [];
  try {
    const envDesc = await issuer.server.environment();
    environmentLabel = envDesc.label;
    environmentId = envDesc.environmentId;
    existingProviders = await issuer.server.providers();
    const firstProvider =
      existingProviders.find((p) => p.models.length > 0) ?? existingProviders[0];
    sampleProvider = firstProvider?.instanceId ?? "codex";
    sampleModel = firstProvider?.models[0]?.slug ?? "gpt-6-luna";
    pairingCredential = (
      await issuer.auth.createPairingCredential({
        label: "docs-capture",
        scopes: ["orchestration:read", "orchestration:operate", "diagnostics:read"],
      })
    ).credential;
    const project = await issuer.projects.ensure({
      workspaceRoot: workspace,
      title: "sample",
    });
    projectId = project.id;
  } finally {
    await issuer.close();
  }

  const secrets = [adminToken, pairingCredential];
  const baseReplacements = [
    [serverUrl, "https://server.example"],
    [workspace, "/workspace/sample"],
    [configHome, "~/.config/t3c"],
    [environmentId, "00000000-0000-4000-8000-000000000000"],
    [environmentLabel, "sample-host"],
  ];

  const clean = (s, extra = []) =>
    sanitizeText(s, secrets, [...extra, ...baseReplacements])
      .replace(/\t+/gu, "  ")
      .trimEnd()
      .split("\n");

  // 1. Auth & profiles workflow capture (docs/user/t3c/assets/auth-profiles.gif)
  const pairRes = runCli(
    ["auth", "pair", "--server", serverUrl, "--pairing-token-stdin", "--name", "sample"],
    `${pairingCredential}\n`,
  );
  if (pairRes.status !== 0) throw new Error(`auth pair failed: ${pairRes.stderr}`);
  const statusRes = runCli(["auth", "status"]);
  if (statusRes.status !== 0) throw new Error(`auth status failed: ${statusRes.stderr}`);
  const validateRes = runCli(["config", "validate"]);
  if (validateRes.status !== 0) throw new Error(`config validate failed: ${validateRes.stderr}`);
  const showRes = runCli(["config", "show"]);
  if (showRes.status !== 0) throw new Error(`config show failed: ${showRes.stderr}`);

  const authFrame1 = [
    "$ t3c auth pair --server https://server.example --pairing-token-stdin --name sample",
    ...clean(pairRes.stdout),
  ];
  const authFrame2 = [...authFrame1, "", "$ t3c auth status", ...clean(statusRes.stdout)];
  const authFrame3 = [
    ...authFrame2,
    "",
    "$ t3c config validate && t3c config show",
    ...clean(validateRes.stdout),
    ...clean(showRes.stdout),
  ];
  renderFrames(
    [
      { delay: 220, lines: authFrame1 },
      { delay: 280, lines: authFrame2 },
      { delay: 380, lines: authFrame3 },
    ],
    NodePath.join(repository, "docs/user/t3c/assets/auth-profiles.gif"),
    "960x420",
  );

  // 2. Scheduled tasks workflow capture (docs/user/t3c/assets/automation.gif)
  const createArgs = [
    "schedule",
    "create",
    "--title",
    "Sample notes",
    "--prompt",
    "Summarize the sample notes.",
    "--every",
    "1h",
    "--provider",
    sampleProvider,
    "--model",
    sampleModel,
    "--mode",
    "approval-required",
    "--disabled",
  ];
  const createSchedText = runCli(createArgs);
  if (createSchedText.status !== 0)
    throw new Error(`schedule create failed: ${createSchedText.stderr}`);
  const listSchedJson = runCli(["schedule", "list", "--json"]);
  if (listSchedJson.status !== 0) throw new Error("schedule list --json failed");
  const createdTask = JSON.parse(listSchedJson.stdout).data.find((t) => t.title === "Sample notes");
  if (!createdTask) throw new Error("Created scheduled task not found in schedule list.");
  const taskId = createdTask.id;
  const taskReplacements = [[taskId, "task-sample-1"]];

  const listSched = runCli(["schedule", "list"]);
  if (listSched.status !== 0) throw new Error(`schedule list failed: ${listSched.stderr}`);
  const showSched = runCli(["schedule", "show", taskId]);
  if (showSched.status !== 0) throw new Error(`schedule show failed: ${showSched.stderr}`);

  const autoFrame1 = [
    "$ t3c schedule create --title 'Sample notes' --prompt 'Summarize the sample notes.' \\",
    `    --every 1h --provider ${sampleProvider} --model ${sampleModel} \\`,
    "    --mode approval-required --disabled",
    ...clean(createSchedText.stdout, taskReplacements),
  ];
  const autoFrame2 = [
    ...autoFrame1,
    "",
    "$ t3c schedule list",
    ...clean(listSched.stdout, taskReplacements),
  ];
  const autoFrame3 = [
    "$ t3c schedule show task-sample-1",
    ...clean(showSched.stdout, taskReplacements).slice(0, 14),
  ];
  renderFrames(
    [
      { delay: 240, lines: autoFrame1 },
      { delay: 280, lines: autoFrame2 },
      { delay: 380, lines: autoFrame3 },
    ],
    NodePath.join(repository, "docs/user/t3c/assets/automation.gif"),
    "960x520",
  );

  // 3. Webhooks CLI workflow capture (docs/user/t3c/assets/webhooks.gif)
  const webhookCreate = runCli([
    "schedule",
    "create",
    "--title",
    "Sample webhook",
    "--prompt",
    "Summarize {{body.action}}.",
    "--webhook",
    "--provider",
    sampleProvider,
    "--model",
    sampleModel,
    "--mode",
    "approval-required",
    "--disabled",
    "--json",
  ]);
  if (webhookCreate.status !== 0)
    throw new Error(`webhook schedule create failed: ${webhookCreate.stderr}`);
  const webhookTaskId = JSON.parse(webhookCreate.stdout).data.id;
  const webhookReplacements = [[webhookTaskId, "task-webhook-1"]];

  const cliEndpointRes = runCli(["schedule", "endpoint", webhookTaskId, "--json"]);
  if (cliEndpointRes.status !== 0)
    throw new Error(`schedule endpoint failed: ${cliEndpointRes.stderr}`);
  const cliEndpointParsed = JSON.parse(cliEndpointRes.stdout);
  const cliEndpointData = requireFields(
    cliEndpointParsed.data,
    ["taskId", "path", "url", "connectUrl", "hasSecret"],
    "t3c schedule endpoint --json",
  );
  cliEndpointData.path = redactWebhookToken(cliEndpointData.path, "token");
  cliEndpointData.url = redactWebhookToken(cliEndpointData.url, "token");

  const cliDeliveriesRes = runCli(["schedule", "delivery", "list", webhookTaskId, "--json"]);
  if (cliDeliveriesRes.status !== 0)
    throw new Error(`schedule delivery list failed: ${cliDeliveriesRes.stderr}`);
  const cliDeliveriesParsed = JSON.parse(cliDeliveriesRes.stdout);

  const cliRotateRes = runCli(["schedule", "rotate-token", webhookTaskId, "--json"]);
  if (cliRotateRes.status !== 0)
    throw new Error(`schedule rotate-token failed: ${cliRotateRes.stderr}`);
  const cliRotateParsed = JSON.parse(cliRotateRes.stdout);
  const cliRotateEndpoint = requireFields(
    cliRotateParsed.data?.endpoint,
    ["taskId", "path", "url", "hasSecret"],
    "t3c schedule rotate-token --json endpoint",
  );
  cliRotateEndpoint.path = redactWebhookToken(cliRotateEndpoint.path, "rotated-token");
  cliRotateEndpoint.url = redactWebhookToken(cliRotateEndpoint.url, "rotated-token");

  const webhookFrame1 = [
    "$ t3c schedule endpoint task-webhook-1 --json",
    ...clean(
      JSON.stringify({ data: cliEndpointData, exitCode: cliEndpointParsed.exitCode }, null, 2),
      webhookReplacements,
    ),
  ];
  const webhookFrame2 = [
    ...webhookFrame1,
    "",
    "$ t3c schedule delivery list task-webhook-1 --json",
    ...clean(JSON.stringify(cliDeliveriesParsed), webhookReplacements),
  ];
  const webhookFrame3 = [
    "$ t3c schedule rotate-token task-webhook-1 --json",
    ...clean(
      JSON.stringify(
        { data: { endpoint: cliRotateEndpoint }, exitCode: cliRotateParsed.exitCode },
        null,
        2,
      ),
      webhookReplacements,
    ),
  ];
  renderFrames(
    [
      { delay: 240, lines: webhookFrame1 },
      { delay: 280, lines: webhookFrame2 },
      { delay: 360, lines: webhookFrame3 },
    ],
    NodePath.join(repository, "docs/user/t3c/assets/webhooks.gif"),
    "960x480",
  );

  // 4. Providers & usage CLI workflow capture (docs/user/t3c/assets/providers-and-usage.gif)
  const provListRes = runCli(["provider", "status"]);
  if (provListRes.status !== 0) throw new Error(`provider status failed: ${provListRes.stderr}`);
  const provOneRes = runCli(["provider", "status", sampleProvider, "--json"]);
  if (provOneRes.status !== 0)
    throw new Error(`provider status <id> --json failed: ${provOneRes.stderr}`);
  const provOneData = JSON.parse(provOneRes.stdout).data?.[0];
  const provOnePreview = requireFields(
    provOneData,
    ["instanceId", "driver", "status", "enabled"],
    "t3c provider status <id> --json",
  );
  const usageRes = runCli([
    "usage",
    "summary",
    "--since-day",
    "2026-01-01",
    "--until-day",
    "2026-01-02",
    "--time-zone",
    "Etc/UTC",
    "--json",
  ]);
  if (usageRes.status !== 0) throw new Error(`usage summary failed: ${usageRes.stderr}`);
  const usageParsed = JSON.parse(usageRes.stdout);
  const usagePreview = requireFields(
    usageParsed.data,
    ["sinceDay", "untilDay", "timeZone", "revision", "buckets"],
    "t3c usage summary --json",
  );

  const provFrame1 = ["$ t3c provider status", ...clean(provListRes.stdout).slice(0, 8)];
  const provFrame2 = [
    ...provFrame1,
    "",
    `$ t3c provider status ${sampleProvider} --json`,
    ...clean(JSON.stringify({ data: [provOnePreview], exitCode: 0 }, null, 2)),
  ];
  const provFrame3 = [
    "$ t3c usage summary --since-day 2026-01-01 --until-day 2026-01-02 \\",
    "    --time-zone Etc/UTC --json",
    ...clean(
      JSON.stringify(
        {
          data: {
            sinceDay: usagePreview.sinceDay,
            untilDay: usagePreview.untilDay,
            timeZone: usagePreview.timeZone,
            revision: usagePreview.revision,
            buckets: usagePreview.buckets,
          },
          exitCode: usageParsed.exitCode,
        },
        null,
        2,
      ),
    ),
  ];
  renderFrames(
    [
      { delay: 240, lines: provFrame1 },
      { delay: 280, lines: provFrame2 },
      { delay: 360, lines: provFrame3 },
    ],
    NodePath.join(repository, "docs/user/t3c/assets/providers-and-usage.gif"),
    "960x500",
  );

  // 5. t3mcp setup workflow capture (docs/user/t3mcp/assets/t3mcp-setup.gif)
  const mcpToolsRes = NodeChildProcess.spawnSync(process.execPath, [mcpBin, "tools"], {
    env: cleanEnv,
    encoding: "utf8",
  });
  if (mcpToolsRes.status !== 0) throw new Error(`t3code-mcp tools failed: ${mcpToolsRes.stderr}`);
  const toolList = JSON.parse(mcpToolsRes.stdout).tools;

  const setupMcpSession = await callMcpStdio(
    ["--profile", "sample"],
    [
      {
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-03-26",
          capabilities: {},
          clientInfo: { name: "docs-capture", version: "1.0.0" },
        },
      },
      { jsonrpc: "2.0", method: "notifications/initialized" },
      {
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: { name: "provider_status", arguments: {} },
      },
      {
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: { name: "server_host_resources", arguments: {} },
      },
    ],
  );
  const setupById = new Map(setupMcpSession.responses.map((r) => [r.id, r]));
  const providerReply = setupById.get(2)?.result?.structuredContent;
  const hostReply = setupById.get(3)?.result?.structuredContent;
  if (!providerReply || !hostReply) {
    throw new Error(`Incomplete MCP setup responses: ${JSON.stringify(setupMcpSession.responses)}`);
  }
  const providerPreview = {
    providers: providerReply.providers
      .slice(0, 2)
      .map((p) =>
        requireFields(p, ["instanceId", "driver", "status", "enabled"], "provider_status item"),
      ),
  };
  const hostPreview = requireFields(
    hostReply,
    ["cpuUtilization", "cpuCount", "availableMemoryBytes", "totalMemoryBytes"],
    "server_host_resources",
  );

  const mcpFrame1 = [
    "$ t3code-mcp tools",
    `{"tools":[${toolList
      .slice(0, 3)
      .map((t) => JSON.stringify(t))
      .join(",")}, ... (${toolList.length} tools)]}`,
  ];
  const mcpFrame2 = [
    ...mcpFrame1,
    "",
    "$ mcp call provider_status '{}'",
    ...clean(JSON.stringify(providerPreview, null, 2)),
  ];
  const mcpFrame3 = [
    "$ mcp call server_host_resources '{}'",
    ...clean(JSON.stringify(hostPreview, null, 2)),
  ];
  renderFrames(
    [
      { delay: 240, lines: mcpFrame1 },
      { delay: 320, lines: mcpFrame2 },
      { delay: 360, lines: mcpFrame3 },
    ],
    NodePath.join(repository, "docs/user/t3mcp/assets/t3mcp-setup.gif"),
    "960x500",
  );

  // Configure our deterministic local ACP stub provider (advertising gpt-6-luna)
  // and disable built-in providers so `--model gpt-6-luna` resolves uniquely to it.
  const stubProvider = "sample-agent";
  const stubModel = "gpt-6-luna";
  const sampleThreadId = threadId(`thread-${NodeCrypto.randomUUID()}`);
  const stubClient = T3Client.create({ baseUrl: serverUrl, accessToken: adminToken });
  let queuedRunId;
  try {
    const disabledBuiltin = Object.fromEntries(
      existingProviders.map((p) => [p.instanceId, { driver: p.driver, enabled: false }]),
    );
    await stubClient.rpc.call("server.updateSettings", {
      patch: {
        providerInstances: {
          ...disabledBuiltin,
          [stubProvider]: {
            driver: "acpRegistry",
            displayName: "Sample agent",
            config: {
              source: "local",
              commandPath: process.execPath,
              commandArgs: [captureStubAgent],
            },
          },
        },
      },
    });
    await waitForCondition(async () => {
      const currentProviders = await stubClient.server.providers();
      return currentProviders.find(
        (p) =>
          p.instanceId === stubProvider &&
          p.status === "ready" &&
          p.models.some((m) => m.slug === stubModel),
      );
    }, "local capture stub provider readiness");

    // Create a thread with an active run, queue a second run, and interrupt the active
    // run with holdQueue: true so thread_status genuinely reports queueHeld: true and a queued run.
    await stubClient.threads.ensure({
      threadId: sampleThreadId,
      projectId,
      title: "Sample recovery thread",
      modelSelection: { instanceId: providerInstanceId(stubProvider), model: stubModel },
      runtimeMode: "approval-required",
    });
    const firstTurn = await stubClient.threads.startTurn({
      threadId: sampleThreadId,
      text: "Hold queue sample",
    });
    const activeRun = await waitForCondition(async () => {
      const proj = await stubClient.threads.projection(sampleThreadId);
      return proj.runs.find((r) => r.status === "running" || r.status === "starting");
    }, "active run on sample recovery thread");

    await stubClient.threads.startTurn({
      threadId: sampleThreadId,
      text: "Reply READY",
    });
    const queuedRun = await waitForCondition(async () => {
      const proj = await stubClient.threads.projection(sampleThreadId);
      return proj.runs.find((r) => r.status === "queued");
    }, "queued run on sample recovery thread");
    queuedRunId = queuedRun.id;

    await stubClient.threads.interrupt(sampleThreadId, runId(activeRun.id), {
      holdQueue: true,
    });
    await firstTurn.completion.catch(() => undefined);
    await waitForCondition(async () => {
      const status = await stubClient.threads.status(sampleThreadId);
      return status.queueHeld === true && status.queuedRuns.length > 0;
    }, "held queue state on sample recovery thread");
  } finally {
    await stubClient.close();
  }

  // 6. t3mcp webhook inspection & held queue recovery capture (docs/user/t3mcp/assets/t3mcp-inspect.gif)
  const inspectMcpSession = await callMcpStdio(
    ["--profile", "sample"],
    [
      {
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-03-26",
          capabilities: {},
          clientInfo: { name: "docs-capture", version: "1.0.0" },
        },
      },
      { jsonrpc: "2.0", method: "notifications/initialized" },
      {
        jsonrpc: "2.0",
        id: 4,
        method: "tools/call",
        params: { name: "scheduled_task_endpoint", arguments: { id: webhookTaskId } },
      },
      {
        jsonrpc: "2.0",
        id: 5,
        method: "tools/call",
        params: { name: "scheduled_task_deliveries", arguments: { id: webhookTaskId } },
      },
      {
        jsonrpc: "2.0",
        id: 6,
        method: "tools/call",
        params: { name: "rotate_scheduled_task_webhook", arguments: { id: webhookTaskId } },
      },
      {
        jsonrpc: "2.0",
        id: 7,
        method: "tools/call",
        params: { name: "thread_status", arguments: { threadId: sampleThreadId } },
      },
      {
        jsonrpc: "2.0",
        id: 8,
        method: "tools/call",
        params: { name: "thread_queue_resume", arguments: { threadId: sampleThreadId } },
      },
    ],
  );
  const inspectById = new Map(inspectMcpSession.responses.map((r) => [r.id, r]));
  const endpointReply = inspectById.get(4)?.result?.structuredContent;
  const deliveriesReply = inspectById.get(5)?.result?.structuredContent;
  const rotatedReply = inspectById.get(6)?.result?.structuredContent;
  const threadStatusReply = inspectById.get(7)?.result?.structuredContent;
  const queueResumeReply = inspectById.get(8)?.result?.structuredContent;
  if (
    !endpointReply ||
    !deliveriesReply ||
    !rotatedReply ||
    !threadStatusReply ||
    !queueResumeReply
  ) {
    throw new Error(
      `Incomplete MCP inspect responses: ${JSON.stringify(inspectMcpSession.responses)}`,
    );
  }
  const endpointPreview = requireFields(
    endpointReply,
    ["taskId", "path", "url", "connectUrl", "hasSecret"],
    "scheduled_task_endpoint",
  );
  endpointPreview.path = redactWebhookToken(endpointPreview.path, "token");
  endpointPreview.url = redactWebhookToken(endpointPreview.url, "token");
  const rotatedPreview = requireFields(
    rotatedReply,
    ["taskId", "path", "url", "hasSecret"],
    "rotate_scheduled_task_webhook",
  );
  rotatedPreview.path = redactWebhookToken(rotatedPreview.path, "rotated-token");
  rotatedPreview.url = redactWebhookToken(rotatedPreview.url, "rotated-token");
  const deliveriesPreview = requireFields(
    deliveriesReply,
    ["deliveries"],
    "scheduled_task_deliveries",
  );
  const statusPreview = requireFields(
    threadStatusReply,
    ["queueHeld", "queuedRuns", "pendingRequests"],
    "thread_status",
  );
  if (
    statusPreview.queueHeld !== true ||
    !Array.isArray(statusPreview.queuedRuns) ||
    statusPreview.queuedRuns.length < 1
  ) {
    throw new Error(
      `Expected held queue with at least one queued run, got: ${JSON.stringify(statusPreview)}`,
    );
  }
  const resumePreview = requireFields(queueResumeReply, ["threadId"], "thread_queue_resume");
  const inspectReplacements = [
    ...webhookReplacements,
    [sampleThreadId, "thread-sample-1"],
    ...(queuedRunId ? [[queuedRunId, "run-queued-1"]] : []),
  ];

  const inspectFrame1 = [
    '$ mcp call scheduled_task_endpoint \'{"id":"task-webhook-1"}\'',
    ...clean(JSON.stringify(endpointPreview, null, 2), inspectReplacements),
    "",
    '$ mcp call scheduled_task_deliveries \'{"id":"task-webhook-1"}\'',
    ...clean(JSON.stringify(deliveriesPreview), inspectReplacements),
  ];
  const inspectFrame2 = [
    '$ mcp call rotate_scheduled_task_webhook \'{"id":"task-webhook-1"}\'',
    ...clean(JSON.stringify(rotatedPreview, null, 2), inspectReplacements),
  ];
  const inspectFrame3 = [
    '$ mcp call thread_status \'{"threadId":"thread-sample-1"}\'',
    ...clean(
      JSON.stringify(
        {
          queueHeld: statusPreview.queueHeld,
          queuedRuns: statusPreview.queuedRuns.map((r) => ({
            id: r.id,
            status: r.status,
            queueHeld: r.queueHeld,
          })),
          pendingRequests: statusPreview.pendingRequests,
        },
        null,
        2,
      ),
      inspectReplacements,
    ),
    "",
    '$ mcp call thread_queue_resume \'{"threadId":"thread-sample-1"}\'',
    ...clean(JSON.stringify(resumePreview, null, 2), inspectReplacements),
  ];
  renderFrames(
    [
      { delay: 280, lines: inspectFrame1 },
      { delay: 260, lines: inspectFrame2 },
      { delay: 380, lines: inspectFrame3 },
    ],
    NodePath.join(repository, "docs/user/t3mcp/assets/t3mcp-inspect.gif"),
    "960x520",
  );

  // 7. Dagu real workflow runs capture (docs/user/t3c/assets/dagu-workflow.gif)
  const daguHome = NodePath.join(root, "dagu-home");
  await NodeFSP.mkdir(daguHome, { recursive: true });
  const successYaml = NodePath.join(daguHome, "sample-success.yaml");
  const continuationYaml = NodePath.join(daguHome, "sample-continuation.yaml");
  const timeoutYaml = NodePath.join(daguHome, "sample-timeout.yaml");
  await NodeFSP.copyFile(
    NodePath.join(repository, "docs/user/t3c/examples/dagu-verification.yaml"),
    successYaml,
  );
  await NodeFSP.copyFile(
    NodePath.join(repository, "docs/user/t3c/examples/dagu-continuation.yaml"),
    continuationYaml,
  );
  await NodeFSP.copyFile(
    NodePath.join(repository, "docs/user/t3c/examples/dagu-verification.yaml"),
    timeoutYaml,
  );

  const daguEnv = {
    ...cleanEnv,
    SAMPLE_T3_TOKEN: adminToken,
    SAMPLE_T3_SERVER_URL: serverUrl,
  };
  const runDagu = (args) => {
    const res = NodeChildProcess.spawnSync("dagu", ["--dagu-home", daguHome, ...args], {
      env: daguEnv,
      encoding: "utf8",
      timeout: 90_000,
    });
    if (res.error) throw res.error;
    return { status: res.status ?? 1, stdout: res.stdout ?? "", stderr: res.stderr ?? "" };
  };

  const findFiles = async (dir) => {
    const found = [];
    for (const entry of await NodeFSP.readdir(dir, { withFileTypes: true })) {
      const full = NodePath.join(dir, entry.name);
      if (entry.isDirectory()) found.push(...(await findFiles(full)));
      else found.push(full);
    }
    return found;
  };
  const readDaguRun = async (dagName, runKey) => {
    const hist = JSON.parse(runDagu(["history", dagName, "--format", "json"]).stdout);
    const statusRes = runDagu(["status", "--run-id", runKey, dagName]);
    const files = await findFiles(NodePath.join(daguHome, "logs", dagName));
    const outFile = files.find(
      (f) => NodePath.basename(f).startsWith("subject.") && f.endsWith(".out"),
    );
    const errFile = files.find(
      (f) => NodePath.basename(f).startsWith("subject.") && f.endsWith(".err"),
    );
    if (!outFile || !errFile) {
      throw new Error(
        `Missing subject stdout/stderr logs for ${dagName}. Found: ${files.join(", ")}`,
      );
    }
    return {
      status: hist[0]?.status ?? "unknown",
      statusText: statusRes.stdout,
      stdout: (await NodeFSP.readFile(outFile, "utf8")).trim(),
      stderr: (await NodeFSP.readFile(errFile, "utf8")).trim(),
    };
  };

  const daguVal1 = runDagu(["validate", successYaml]);
  if (daguVal1.status !== 0) throw new Error(`dagu validate failed: ${daguVal1.stderr}`);
  const daguStart1 = runDagu([
    "start",
    "--run-id",
    "sample-success",
    "--params",
    JSON.stringify({ PROJECT: workspace, PROMPT: "Reply SAMPLE only.", TIMEOUT: "120s" }),
    successYaml,
  ]);
  if (daguStart1.status !== 0) {
    throw new Error(`dagu start sample-success failed: ${daguStart1.stdout}\n${daguStart1.stderr}`);
  }
  const run1 = await readDaguRun("sample-success", "sample-success");
  const threadMatch = /^Thread:\s+(\S+)/mu.exec(run1.stderr);
  if (!threadMatch || run1.stdout !== "SAMPLE") {
    throw new Error(
      `Unexpected dagu sample-success output. stdout=${JSON.stringify(run1.stdout)} stderr=${JSON.stringify(run1.stderr)}`,
    );
  }
  const daguThreadId = threadMatch[1];

  const daguStart2 = runDagu([
    "start",
    "--run-id",
    "sample-continuation",
    "--params",
    JSON.stringify({
      THREAD: daguThreadId,
      PROMPT: "Pushback: replace the answer with NEXT only.",
      TIMEOUT: "120s",
    }),
    continuationYaml,
  ]);
  if (daguStart2.status !== 0) {
    throw new Error(
      `dagu start sample-continuation failed: ${daguStart2.stdout}\n${daguStart2.stderr}`,
    );
  }
  const run2 = await readDaguRun("sample-continuation", "sample-continuation");
  if (run2.stdout !== "NEXT" || !run2.stderr.includes(daguThreadId)) {
    throw new Error(
      `Unexpected dagu sample-continuation output. stdout=${JSON.stringify(run2.stdout)} stderr=${JSON.stringify(run2.stderr)}`,
    );
  }

  const daguStart3 = runDagu([
    "start",
    "--run-id",
    "sample-timeout",
    "--params",
    JSON.stringify({
      PROJECT: workspace,
      PROMPT: "Use the shell tool to sleep 30 seconds, then reply SAMPLE only.",
      TIMEOUT: "1s",
    }),
    timeoutYaml,
  ]);
  if (daguStart3.status !== 1) {
    throw new Error(`Expected dagu sample-timeout exit 1, got ${daguStart3.status}`);
  }
  const run3 = await readDaguRun("sample-timeout", "sample-timeout");
  if (
    !run3.stderr.includes("t3c: Timed out; interruption requested.") ||
    !run3.statusText.includes("exit status 6")
  ) {
    throw new Error(
      `Unexpected dagu sample-timeout result. status=${JSON.stringify(run3.statusText)} stderr=${JSON.stringify(run3.stderr)}`,
    );
  }

  const daguReplacements = [
    [daguHome, "/tmp/sample-dagu"],
    [daguThreadId, "thread-dagu-1"],
  ];
  const timeoutThreadMatch = /^Thread:\s+(\S+)/mu.exec(run3.stderr);
  if (timeoutThreadMatch) daguReplacements.push([timeoutThreadMatch[1], "thread-dagu-2"]);

  const daguFrame1 = [
    "$ dagu --dagu-home /tmp/sample-dagu start --run-id sample-success \\",
    '    --params \'{"PROJECT":"/workspace/sample","PROMPT":"Reply SAMPLE only.","TIMEOUT":"120s"}\' \\',
    "    /tmp/sample-dagu/sample-success.yaml",
    `dagu history status: ${run1.status}  (launcher exit ${daguStart1.status})`,
    `step.subject stdout: ${run1.stdout}`,
    ...clean(run1.stderr, daguReplacements).map((line) => `step.subject stderr: ${line}`),
  ];
  const daguFrame2 = [
    "$ dagu --dagu-home /tmp/sample-dagu start --run-id sample-continuation \\",
    '    --params \'{"THREAD":"thread-dagu-1","PROMPT":"Pushback: ...","TIMEOUT":"120s"}\' \\',
    "    /tmp/sample-dagu/sample-continuation.yaml",
    `dagu history status: ${run2.status}  (launcher exit ${daguStart2.status})`,
    `step.subject stdout: ${run2.stdout}`,
    ...clean(run2.stderr, daguReplacements).map((line) => `step.subject stderr: ${line}`),
  ];
  const daguFrame3 = [
    "$ dagu --dagu-home /tmp/sample-dagu start --run-id sample-timeout \\",
    '    --params \'{"PROJECT":"/workspace/sample","PROMPT":"...sleep 30s...","TIMEOUT":"1s"}\' \\',
    "    /tmp/sample-dagu/sample-timeout.yaml",
    `dagu history status: ${run3.status}  (launcher exit ${daguStart3.status}, step exit status 6)`,
    `step.subject stdout: ${run3.stdout === "" ? "<empty>" : run3.stdout}`,
    ...clean(run3.stderr, daguReplacements).map((line) => `step.subject stderr: ${line}`),
  ];
  renderFrames(
    [
      { delay: 280, lines: daguFrame1 },
      { delay: 280, lines: daguFrame2 },
      { delay: 380, lines: daguFrame3 },
    ],
    NodePath.join(repository, "docs/user/t3c/assets/dagu-workflow.gif"),
    "960x440",
  );

  // 8. Library quickstart run + capture (docs/user/t3c/assets/library-quickstart.gif)
  const qsDir = NodePath.join(root, "quickstart-consumer");
  await NodeFSP.mkdir(NodePath.join(qsDir, "node_modules/@wyrd-company"), { recursive: true });
  await NodeFSP.symlink(
    NodePath.join(repository, "packages/t3code-lib"),
    NodePath.join(qsDir, "node_modules/@wyrd-company/t3code-lib"),
    "dir",
  );
  const qsScript = NodePath.join(qsDir, "library-quickstart.mjs");
  await NodeFSP.copyFile(
    NodePath.join(repository, "docs/user/t3c/examples/library-quickstart.mjs"),
    qsScript,
  );
  const qsArgsEnv = {
    ...cleanEnv,
    T3_SERVER_URL: serverUrl,
    T3_TOKEN: adminToken,
    T3_WORKSPACE: workspace,
    T3_PROVIDER: stubProvider,
    T3_MODEL: stubModel,
    T3_PROMPT: "Reply READY",
  };
  const quickstartRes = NodeChildProcess.spawnSync(process.execPath, [qsScript], {
    cwd: qsDir,
    env: qsArgsEnv,
    encoding: "utf8",
    timeout: 90_000,
  });
  if (quickstartRes.status !== 0) {
    throw new Error(`library-quickstart.mjs failed: ${quickstartRes.stderr}`);
  }
  const qsLines = clean(quickstartRes.stdout);
  const finalJsonLine = qsLines.at(-1) ?? "";
  const finalResult = JSON.parse(finalJsonLine);
  if (finalResult.state !== "completed" || !qsLines.includes("READY")) {
    throw new Error(
      `library-quickstart.mjs did not complete a turn cleanly. stdout=${JSON.stringify(qsLines)}`,
    );
  }
  const qsCmdLines = [
    '$ T3_SERVER_URL=https://server.example T3_TOKEN="$SESSION_TOKEN" \\',
    "    T3_WORKSPACE=/workspace/sample \\",
    `    T3_PROVIDER=${stubProvider} T3_MODEL=${stubModel} T3_PROMPT="Reply READY" \\`,
    "    node library-quickstart.mjs",
  ];
  const qsFrame1 = [...qsCmdLines, qsLines[0] ?? ""];
  const qsFrame2 = [...qsCmdLines, ...qsLines.slice(0, 2)];
  const qsFrame3 = [...qsCmdLines, ...qsLines];
  renderFrames(
    [
      { delay: 220, lines: qsFrame1 },
      { delay: 260, lines: qsFrame2 },
      { delay: 380, lines: qsFrame3 },
    ],
    NodePath.join(repository, "docs/user/t3c/assets/library-quickstart.gif"),
    "960x380",
  );

  console.log(
    JSON.stringify(
      {
        captures: [
          "docs/user/t3c/assets/auth-profiles.gif",
          "docs/user/t3c/assets/automation.gif",
          "docs/user/t3c/assets/webhooks.gif",
          "docs/user/t3c/assets/providers-and-usage.gif",
          "docs/user/t3c/assets/dagu-workflow.gif",
          "docs/user/t3c/assets/library-quickstart.gif",
          "docs/user/t3mcp/assets/t3mcp-setup.gif",
          "docs/user/t3mcp/assets/t3mcp-inspect.gif",
        ],
        daguRuns: {
          success: { status: run1.status, stdout: run1.stdout, exit: daguStart1.status },
          continuation: { status: run2.status, stdout: run2.stdout, exit: daguStart2.status },
          timeout: { status: run3.status, launcherExit: daguStart3.status },
        },
        heldQueueVerified: {
          queueHeld: statusPreview.queueHeld,
          queuedRunCount: statusPreview.queuedRuns.length,
        },
        quickstartRanWithModel: true,
        quickstartProvider: stubProvider,
        quickstartModel: stubModel,
        quickstartOutput: qsLines,
        mcpToolCount: toolList.length,
      },
      null,
      2,
    ),
  );
} finally {
  await teardown?.();
  await NodeFSP.rm(root, { recursive: true, force: true });
}
