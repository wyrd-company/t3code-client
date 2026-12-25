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
import { T3Client, providerInstanceId, threadId } from "../../packages/t3code-lib/dist/index.js";
import setupServer from "../../packages/t3code-lib/test/live/globalSetup.ts";
import { sanitizeDemoOutput } from "../../packages/t3code-cli/scripts/demoSafety.ts";

const repository = NodePath.resolve(import.meta.dirname, "../..");
const cliBin = NodePath.join(repository, "packages/t3code-cli/dist/cli.js");
const mcpBin = NodePath.join(repository, "packages/t3code-mcp/dist/cli.js");
const stubAgent = NodePath.join(repository, "packages/t3code-lib/test/live/stubAcpAgent.mjs");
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
await NodeFSP.mkdir(configHome, { recursive: true });
const cleanEnv = {
  ...process.env,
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

function renderFrames(frames, outputPath, size = "960x440") {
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
  let stubProvider;
  let stubModel;
  let sampleThreadId;
  try {
    const envDesc = await issuer.server.environment();
    environmentLabel = envDesc.label;
    environmentId = envDesc.environmentId;
    const providers = await issuer.server.providers();
    const firstProvider = providers.find((p) => p.models.length > 0) ?? providers[0];
    sampleProvider = firstProvider?.instanceId ?? "codex";
    sampleModel = firstProvider?.models[0]?.slug ?? "gpt-6-luna";

    // Register the repository's deterministic local ACP stub provider so the
    // library quick start completes a real end-to-end turn with zero network calls.
    const stubLog = NodePath.join(root, "stub-agent.log");
    await NodeFSP.writeFile(stubLog, "");
    await issuer.rpc.call("server.updateSettings", {
      patch: {
        providerInstances: {
          "sample-agent": {
            driver: "acpRegistry",
            displayName: "Sample agent",
            config: {
              source: "local",
              commandPath: process.execPath,
              commandArgs: [stubAgent, stubLog, "watch-example"],
            },
          },
        },
      },
    });
    const probeDeadline = Date.now() + 60_000;
    while (Date.now() < probeDeadline) {
      const currentProviders = await issuer.server.providers();
      const found = currentProviders.find(
        (p) => p.instanceId === "sample-agent" && p.status === "ready" && p.models.length > 0,
      );
      if (found) {
        stubProvider = found.instanceId;
        stubModel = found.models[0].slug;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    if (!stubProvider || !stubModel) {
      throw new Error("Local stub ACP provider did not become ready within 60s.");
    }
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
    sampleThreadId = threadId(`thread-${NodeCrypto.randomUUID()}`);
    await issuer.threads.ensure({
      threadId: sampleThreadId,
      projectId: project.id,
      title: "Sample recovery thread",
      modelSelection: { instanceId: providerInstanceId(sampleProvider), model: sampleModel },
      runtimeMode: "approval-required",
    });
    await issuer.threads.stopThread(sampleThreadId, { reason: "Capture queue recovery example" });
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
    [sampleThreadId, "thread-sample-1"],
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
  // Run the exact displayed command in text mode so each command shows its own real output.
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
  if (listSchedJson.status !== 0) throw new Error(`schedule list --json failed`);
  const createdTask = JSON.parse(listSchedJson.stdout).data.find((t) => t.title === "Sample notes");
  if (!createdTask) throw new Error("Created scheduled task not found in schedule list.");
  const taskId = createdTask.id;
  const taskReplacements = [[taskId, "task-sample-1"]];

  const listSched = runCli(["schedule", "list"]);
  if (listSched.status !== 0) throw new Error(`schedule list failed: ${listSched.stderr}`);
  const showSched = runCli(["schedule", "show", taskId]);
  if (showSched.status !== 0) throw new Error(`schedule show failed: ${showSched.stderr}`);

  const autoFrame1 = [
    `$ t3c schedule create --title 'Sample notes' --prompt 'Summarize the sample notes.' \\`,
    `    --every 1h --provider ${sampleProvider} --model ${sampleModel} \\`,
    `    --mode approval-required --disabled`,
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

  // Create a webhook task for t3mcp webhook inspection capture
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

  // 3. t3mcp setup workflow capture (docs/user/t3mcp/assets/t3mcp-setup.gif)
  const mcpToolsRes = NodeChildProcess.spawnSync(process.execPath, [mcpBin, "tools"], {
    env: cleanEnv,
    encoding: "utf8",
  });
  if (mcpToolsRes.status !== 0) throw new Error(`t3code-mcp tools failed: ${mcpToolsRes.stderr}`);
  const toolList = JSON.parse(mcpToolsRes.stdout).tools;

  const mcpSession = await callMcpStdio(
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
  const byId = new Map(mcpSession.responses.map((r) => [r.id, r]));
  const providerReply = byId.get(2)?.result?.structuredContent;
  const hostReply = byId.get(3)?.result?.structuredContent;
  const endpointReply = byId.get(4)?.result?.structuredContent;
  const deliveriesReply = byId.get(5)?.result?.structuredContent;
  const rotatedReply = byId.get(6)?.result?.structuredContent;
  const threadStatusReply = byId.get(7)?.result?.structuredContent;
  const queueResumeReply = byId.get(8)?.result?.structuredContent;
  if (
    !providerReply ||
    !hostReply ||
    !endpointReply ||
    !deliveriesReply ||
    !rotatedReply ||
    !threadStatusReply ||
    !queueResumeReply
  ) {
    throw new Error(`Incomplete MCP capture responses: ${JSON.stringify(mcpSession.responses)}`);
  }

  // Validate every displayed field exists on the live tool responses.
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

  // 4. t3mcp webhook inspection & queue recovery capture (docs/user/t3mcp/assets/t3mcp-inspect.gif)
  const redactWebhookToken = (value, label) =>
    typeof value === "string"
      ? value
          .replace(/\/api\/hooks\/[^/]+\/[^/?#]+/gu, `/api/hooks/task-webhook-1/<${label}>`)
          .replace(/\/webhooks\/[^/?#]+/gu, `/webhooks/<${label}>`)
      : value;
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
  const resumePreview = requireFields(queueResumeReply, ["threadId"], "thread_queue_resume");
  const webhookReplacements = [[webhookTaskId, "task-webhook-1"]];

  const inspectFrame1 = [
    '$ mcp call scheduled_task_endpoint \'{"id":"task-webhook-1"}\'',
    ...clean(JSON.stringify(endpointPreview, null, 2), webhookReplacements),
    "",
    '$ mcp call scheduled_task_deliveries \'{"id":"task-webhook-1"}\'',
    ...clean(JSON.stringify(deliveriesPreview), webhookReplacements),
  ];
  const inspectFrame2 = [
    '$ mcp call rotate_scheduled_task_webhook \'{"id":"task-webhook-1"}\'',
    ...clean(JSON.stringify(rotatedPreview, null, 2), webhookReplacements),
  ];
  const inspectFrame3 = [
    '$ mcp call thread_status \'{"threadId":"thread-sample-1"}\'',
    ...clean(JSON.stringify(statusPreview, null, 2)),
    "",
    '$ mcp call thread_queue_resume \'{"threadId":"thread-sample-1"}\'',
    ...clean(JSON.stringify(resumePreview, null, 2)),
  ];
  renderFrames(
    [
      { delay: 280, lines: inspectFrame1 },
      { delay: 260, lines: inspectFrame2 },
      { delay: 360, lines: inspectFrame3 },
    ],
    NodePath.join(repository, "docs/user/t3mcp/assets/t3mcp-inspect.gif"),
    "960x440",
  );

  // 5. Dagu workflow capture (docs/user/t3c/assets/dagu-workflow.gif)
  const daguHome = NodePath.join(root, "dagu-home");
  await NodeFSP.mkdir(daguHome, { recursive: true });
  await NodeFSP.copyFile(
    NodePath.join(repository, "docs/user/t3c/examples/dagu-verification.yaml"),
    NodePath.join(daguHome, "sample-success.yaml"),
  );
  await NodeFSP.copyFile(
    NodePath.join(repository, "docs/user/t3c/examples/dagu-continuation.yaml"),
    NodePath.join(daguHome, "sample-continuation.yaml"),
  );
  const daguValidate1 = NodeChildProcess.spawnSync(
    "dagu",
    ["--dagu-home", daguHome, "validate", NodePath.join(daguHome, "sample-success.yaml")],
    { env: cleanEnv, encoding: "utf8" },
  );
  if (daguValidate1.status !== 0)
    throw new Error(`dagu validate verification failed: ${daguValidate1.stderr}`);
  const daguValidate2 = NodeChildProcess.spawnSync(
    "dagu",
    ["--dagu-home", daguHome, "validate", NodePath.join(daguHome, "sample-continuation.yaml")],
    { env: cleanEnv, encoding: "utf8" },
  );
  if (daguValidate2.status !== 0)
    throw new Error(`dagu validate continuation failed: ${daguValidate2.stderr}`);
  const daguDry = NodeChildProcess.spawnSync(
    "dagu",
    [
      "--dagu-home",
      daguHome,
      "dry",
      "--params",
      '{"PROJECT":"/workspace/sample","PROMPT":"Reply SAMPLE only.","TIMEOUT":"120s"}',
      NodePath.join(daguHome, "sample-success.yaml"),
    ],
    {
      env: {
        ...cleanEnv,
        SAMPLE_T3_TOKEN: "sample-secret-token",
        SAMPLE_T3_SERVER_URL: "https://server.example",
      },
      encoding: "utf8",
    },
  );
  if (daguDry.status !== 0) {
    throw new Error(`dagu dry failed: ${daguDry.stderr || daguDry.stdout}`);
  }
  const daguDryLines = clean(daguDry.stdout, [[daguHome, "/tmp/sample-dagu"]])
    .filter(
      (line) => !line.includes("Creating example DAGs") && !line.includes("Example DAGs created"),
    )
    .filter((line) => !line.includes("log: /tmp/sample-dagu/logs/"));
  const daguVer = NodeChildProcess.spawnSync("dagu", ["version"], {
    env: cleanEnv,
    encoding: "utf8",
  });
  const daguReplacements = [[daguHome, "/tmp/sample-dagu"]];
  const daguFrame1 = [
    "$ dagu version",
    ...clean(daguVer.stdout || daguVer.stderr, daguReplacements),
    "",
    "$ dagu --dagu-home /tmp/sample-dagu validate /tmp/sample-dagu/sample-success.yaml",
    ...clean(daguValidate1.stdout || "DAG spec is valid", daguReplacements),
  ];
  const daguFrame2 = [
    ...daguFrame1,
    "",
    "$ dagu --dagu-home /tmp/sample-dagu validate /tmp/sample-dagu/sample-continuation.yaml",
    ...clean(daguValidate2.stdout || "DAG spec is valid", daguReplacements),
  ];
  const daguFrame3 = [
    '$ dagu --dagu-home /tmp/sample-dagu dry --params \'{"PROJECT":"/workspace/sample",...}\' \\',
    "    /tmp/sample-dagu/sample-success.yaml",
    ...daguDryLines.slice(0, 12),
  ];
  renderFrames(
    [
      { delay: 220, lines: daguFrame1 },
      { delay: 260, lines: daguFrame2 },
      { delay: 380, lines: daguFrame3 },
    ],
    NodePath.join(repository, "docs/user/t3c/assets/dagu-workflow.gif"),
    "960x480",
  );

  // 6. Library quickstart run + capture (docs/user/t3c/assets/library-quickstart.gif)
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
  const qsCmd1 = `$ T3_SERVER_URL=https://server.example T3_TOKEN="$SESSION_TOKEN" T3_WORKSPACE=/workspace/sample \\`;
  const qsCmd2 = `    T3_PROVIDER=${stubProvider} T3_MODEL=${stubModel} T3_PROMPT="Reply READY" node library-quickstart.mjs`;
  const qsFrame1 = [qsCmd1, qsCmd2, qsLines[0] ?? ""];
  const qsFrame2 = [qsCmd1, qsCmd2, ...qsLines.slice(0, 2)];
  const qsFrame3 = [qsCmd1, qsCmd2, ...qsLines];
  renderFrames(
    [
      { delay: 220, lines: qsFrame1 },
      { delay: 260, lines: qsFrame2 },
      { delay: 380, lines: qsFrame3 },
    ],
    NodePath.join(repository, "docs/user/t3c/assets/library-quickstart.gif"),
    "960x360",
  );

  console.log(
    JSON.stringify(
      {
        captures: [
          "docs/user/t3c/assets/auth-profiles.gif",
          "docs/user/t3c/assets/automation.gif",
          "docs/user/t3c/assets/dagu-workflow.gif",
          "docs/user/t3c/assets/library-quickstart.gif",
          "docs/user/t3mcp/assets/t3mcp-setup.gif",
          "docs/user/t3mcp/assets/t3mcp-inspect.gif",
        ],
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
