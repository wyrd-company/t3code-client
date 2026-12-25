// ---
// relationships:
//   demonstrates: [command-line, mcp]
//   references: [documentation, testing]
// ---
// Reproducibly capture terminal workflow recordings and screenshots for t3c and t3mcp
// against a fresh isolated pinned stock T3 Code server. Never contacts a live server.
// Usage: task docs:captures (or node scripts/docs/captureWorkflows.mjs)
import * as NodeChildProcess from "node:child_process";
import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";
import { T3Client } from "../../packages/t3code-lib/dist/index.js";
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
      `caption:${lines.join("\n").replaceAll("\\", "\\\\")}`,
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
  try {
    const envDesc = await issuer.server.environment();
    environmentLabel = envDesc.label;
    environmentId = envDesc.environmentId;
    const providers = await issuer.server.providers();
    const firstProvider = providers.find((p) => p.models.length > 0) ?? providers[0];
    sampleProvider = firstProvider?.instanceId ?? "codex";
    sampleModel = firstProvider?.models[0]?.slug ?? "gpt-6-luna";
    pairingCredential = (
      await issuer.auth.createPairingCredential({
        label: "docs-capture",
        scopes: ["orchestration:read", "orchestration:operate", "diagnostics:read"],
      })
    ).credential;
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
  const versionRes = runCli(["version"]);
  if (versionRes.status !== 0) throw new Error(`version failed: ${versionRes.stderr}`);

  const clean = (s, extra = []) =>
    sanitizeText(s, secrets, [...extra, ...baseReplacements])
      .replace(/\t+/gu, "  ")
      .trimEnd()
      .split("\n");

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

  // 2. Automation workflow capture (docs/user/t3c/assets/automation.gif)
  const createSchedJson = runCli([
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
    "--json",
  ]);
  if (createSchedJson.status !== 0)
    throw new Error(
      `schedule create failed: stdout=${createSchedJson.stdout} stderr=${createSchedJson.stderr}`,
    );
  const createdTask = JSON.parse(createSchedJson.stdout).data;
  const taskId = createdTask.id;
  const taskReplacements = [[taskId, "task-sample-1"]];

  const listSched = runCli(["schedule", "list"]);
  if (listSched.status !== 0) throw new Error(`schedule list failed: ${listSched.stderr}`);
  const showSched = runCli(["schedule", "show", taskId]);
  if (showSched.status !== 0) throw new Error(`schedule show failed: ${showSched.stderr}`);
  const provStatus = runCli(["provider", "status"]);
  if (provStatus.status !== 0) throw new Error(`provider status failed: ${provStatus.stderr}`);

  const autoFrame1 = [
    "$ t3c schedule create --title 'Sample notes' --prompt 'Summarize notes.' --every 1h --disabled",
    ...clean(listSched.stdout, taskReplacements),
  ];
  const autoFrame2 = [
    "$ t3c schedule show task-sample-1",
    ...clean(showSched.stdout, taskReplacements).slice(0, 14),
  ];
  const autoFrame3 = [
    "$ t3c provider status",
    ...clean(provStatus.stdout, taskReplacements).slice(0, 14),
  ];
  renderFrames(
    [
      { delay: 240, lines: autoFrame1 },
      { delay: 300, lines: autoFrame2 },
      { delay: 360, lines: autoFrame3 },
    ],
    NodePath.join(repository, "docs/user/t3c/assets/automation.gif"),
    "960x440",
  );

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
        params: { name: "scheduled_task_configuration", arguments: { id: taskId } },
      },
      {
        jsonrpc: "2.0",
        id: 5,
        method: "tools/call",
        params: { name: "server_storage_cleanup_report", arguments: {} },
      },
    ],
  );
  const byId = new Map(mcpSession.responses.map((r) => [r.id, r]));
  const providerReply = byId.get(2)?.result?.structuredContent;
  const hostReply = byId.get(3)?.result?.structuredContent;
  const schedReply = byId.get(4)?.result?.structuredContent;
  const cleanupReply = byId.get(5)?.result?.structuredContent;
  if (!providerReply || !hostReply || !schedReply || !cleanupReply) {
    throw new Error(`Incomplete MCP capture responses: ${JSON.stringify(mcpSession.responses)}`);
  }

  const mcpFrame1 = [
    "$ t3code-mcp tools",
    `{"tools":[${toolList
      .slice(0, 3)
      .map((t) => JSON.stringify(t))
      .join(",")}, ... (${toolList.length} tools)]}`,
  ];
  const providerPreview = {
    providers: providerReply.providers.slice(0, 2).map((p) => ({
      instanceId: p.instanceId,
      provider: p.provider,
      status: p.status,
      enabled: p.enabled,
    })),
  };
  const mcpFrame2 = [
    ...mcpFrame1,
    "",
    "$ mcp call provider_status '{}'",
    ...clean(JSON.stringify(providerPreview, null, 2)),
  ];
  const hostPreview = {
    cpuUtilization: hostReply.cpuUtilization,
    cpuCount: hostReply.cpuCount,
    memoryAvailableBytes: hostReply.memoryAvailableBytes,
    memoryTotalBytes: hostReply.memoryTotalBytes,
  };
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
    "960x440",
  );

  // 4. t3mcp inspect capture (docs/user/t3mcp/assets/t3mcp-inspect.png)
  const inspectPreview = {
    id: schedReply.id,
    title: schedReply.title,
    enabled: schedReply.enabled,
    schedule: schedReply.schedule,
    runtimeMode: schedReply.runtimeMode,
    interactionMode: schedReply.interactionMode,
  };
  const cleanupPreview = {
    report:
      cleanupReply.report === null
        ? null
        : {
            trigger: cleanupReply.report.trigger,
            bytesFreed: cleanupReply.report.bytesFreed ?? 0,
            entries: Array.isArray(cleanupReply.report.entries)
              ? cleanupReply.report.entries.length
              : 0,
          },
  };
  renderFrames(
    [
      {
        delay: 100,
        lines: [
          '$ mcp call scheduled_task_configuration \'{"id":"task-sample-1"}\'',
          ...clean(JSON.stringify(inspectPreview, null, 2), taskReplacements),
          "",
          "$ mcp call server_storage_cleanup_report '{}'",
          ...clean(JSON.stringify(cleanupPreview, null, 2)),
        ],
      },
    ],
    NodePath.join(repository, "docs/user/t3mcp/assets/t3mcp-inspect.png"),
    "960x480",
  );

  // 5. Verify library-quickstart.mjs runs cleanly against the isolated server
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
  const quickstartRes = NodeChildProcess.spawnSync(process.execPath, [qsScript], {
    cwd: qsDir,
    env: {
      ...cleanEnv,
      T3_SERVER_URL: serverUrl,
      T3_TOKEN: adminToken,
      T3_WORKSPACE: workspace,
    },
    encoding: "utf8",
  });
  if (quickstartRes.status !== 0) {
    throw new Error(`library-quickstart.mjs failed: ${quickstartRes.stderr}`);
  }

  console.log(
    JSON.stringify(
      {
        captures: [
          "docs/user/t3c/assets/auth-profiles.gif",
          "docs/user/t3c/assets/automation.gif",
          "docs/user/t3mcp/assets/t3mcp-setup.gif",
          "docs/user/t3mcp/assets/t3mcp-inspect.png",
        ],
        versionOutput: clean(versionRes.stdout),
        quickstartOutput: clean(quickstartRes.stdout),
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
