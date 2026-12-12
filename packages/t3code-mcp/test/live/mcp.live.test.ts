// ---
// relationships:
//   verifies: mcp
// ---
import { mkdir, mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { T3Client, providerInstanceId, schemas } from "@wyrd-company/t3code-lib";
import { expect, it } from "vite-plus/test";

it("serves additive tools through stdio against an isolated stock server without agent runs", async () => {
  const baseUrl = process.env["T3_LIVE_URL"]!;
  const token = process.env["T3_LIVE_TOKEN"]!;
  const upstream = T3Client.create({ baseUrl, accessToken: token });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["dist/cli.js", "serve", "--server", baseUrl],
    env: {
      ...Object.fromEntries(
        Object.entries(process.env).filter(
          (entry): entry is [string, string] => entry[1] !== undefined,
        ),
      ),
      T3_TOKEN: token,
    },
    stderr: "pipe",
  });
  const mcp = new Client({ name: "sample-live-client", version: "1.0.0" });
  const root = await mkdtemp(join(tmpdir(), "t3code-mcp-live-"));
  let project: Awaited<ReturnType<T3Client["projects"]["ensure"]>> | undefined;
  let thread: Awaited<ReturnType<T3Client["threads"]["create"]>> | undefined;
  let treeThread: Awaited<ReturnType<T3Client["threads"]["create"]>> | undefined;
  let nestedThread: Awaited<ReturnType<T3Client["threads"]["create"]>> | undefined;
  let task: Awaited<ReturnType<T3Client["scheduledTasks"]["upsert"]>> | undefined;
  let terminalOpen = false;
  async function call(name: string, args: Record<string, unknown>) {
    const result = await mcp.callTool({ name, arguments: args });
    expect(Boolean(result.isError)).toBe(false);
    return result.structuredContent as Record<string, unknown>;
  }
  try {
    await mcp.connect(transport);
    project = await upstream.projects.ensure({ workspaceRoot: root, title: "Sample" });
    const selection = { instanceId: providerInstanceId("codex"), model: "gpt-6-luna" };
    thread = await upstream.threads.create({
      projectId: project.id,
      title: "Sample",
      modelSelection: selection,
    });
    task = await upstream.scheduledTasks.upsert({
      title: "Sample disabled webhook",
      prompt: "Reply with SAMPLE only.",
      enabled: false,
      projectId: project.id,
      threadId: thread.id,
      workspaceStrategy: { type: "root" },
      modelSelection: selection,
      runtimeMode: "approval-required",
      interactionMode: "default",
      schedule: { type: "webhook" },
    });
    const id = task.id;
    const endpoint = await call("scheduled_task_endpoint", { id });
    expect(new URL(String(endpoint["url"]))["origin"] === new URL(baseUrl).origin).toBe(true);
    expect(typeof endpoint["path"]).toBe("string");
    const response = await fetch(String(endpoint["url"]), {
      method: "POST",
      body: "{}",
      headers: { "content-type": "application/json" },
    });
    await response.body?.cancel();
    expect(response.status).toBe(409);
    const deliveries = await call("scheduled_task_deliveries", { id });
    const rows = deliveries["deliveries"] as { id: string; outcome: string }[];
    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0]?.outcome).toBe("disabled");
    const delivery = await call("scheduled_task_delivery", { id, deliveryId: rows[0]!.id });
    expect(delivery["outcome"]).toBe("disabled");
    const changed = await call("configure_scheduled_task", {
      id,
      configuration: { threadId: null, runtimeMode: "full-access" },
    });
    expect(changed["threadId"]).toBeNull();
    expect(changed["threadMode"]).toBe("new_thread");
    const config = await call("scheduled_task_configuration", { id });
    expect(config["enabled"]).toBe(false);
    expect(config["runtimeMode"]).toBe("full-access");
    expect(config["runCount"]).toBe(0);
    const rotated = await call("rotate_scheduled_task_webhook", { id });
    expect(rotated["path"] !== endpoint["path"]).toBe(true);
    const old = await fetch(String(endpoint["url"]), { method: "POST", body: "{}" });
    await old.body?.cancel();
    expect(old.status).toBe(404);
    await upstream.scheduledTasks.update(id, {
      schedule: { type: "interval", everyMs: 3_600_000 },
      gateScript: "exit 1",
    });
    expect(await call("scheduled_task_configuration", { id })).toMatchObject({
      gateScript: "exit 1",
      enabled: false,
    });
    await upstream.scheduledTasks.update(id, { gateScript: null });
    expect(await call("scheduled_task_configuration", { id })).not.toHaveProperty("gateScript");
    const threadInput = { threadId: thread.id };
    expect((await call("thread_status", threadInput))["activeRun"]).toBeNull();
    expect(await call("thread_stop", { ...threadInput, reason: "" })).toEqual(threadInput);
    expect(await call("thread_queue_resume", threadInput)).toEqual(threadInput);
    const invalidStart = await mcp.callTool({
      name: "thread_queue_start",
      arguments: { ...threadInput, runId: "sample-absent-run" },
    });
    expect(invalidStart).toMatchObject({
      isError: true,
      structuredContent: { error: { code: "rpc_failed" } },
    });
    const superseded = await mcp.callTool({
      name: "thread_force_stop",
      arguments: { ...threadInput, runId: "sample-absent-run" },
    });
    expect(superseded).toMatchObject({
      isError: true,
      structuredContent: { error: { code: "superseded" } },
    });
    const afterControls = await upstream.threads.projection(thread.id);
    expect(afterControls.runs).toEqual([]);
    expect(afterControls.providerThreads).toEqual([]);
    expect(afterControls.messages).toEqual([]);
    expect((await upstream.threads.get(thread.id))?.status).toBe("idle");
    expect((await call("thread_approvals", threadInput))["approvals"]).toEqual([]);
    expect((await call("thread_usage", threadInput))["providerTurns"]).toEqual([]);
    expect((await call("thread_diff", threadInput))["diff"]).toBe("");
    expect(
      (await call("thread_search_content", { ...threadInput, query: "sample-absent-needle" }))[
        "totalMatches"
      ],
    ).toBe(0);
    const family = await call("thread_family", threadInput);
    expect((family["threads"] as { id: string }[]).map((row) => row.id)).toEqual([thread.id]);
    expect((await call("thread_family", { threadId: "sample-absent-thread" }))["threads"]).toEqual(
      [],
    );
    expect(await call("worktree_threads", { worktreePath: join(root, "sample-absent") })).toEqual({
      threadIds: [],
    });
    const worktreePath = join(root, "sample-tree");
    const nestedPath = join(worktreePath, "nested");
    await mkdir(nestedPath, { recursive: true });
    treeThread = await upstream.threads.create({
      projectId: project.id,
      title: "Sample tree",
      modelSelection: selection,
      worktreePath,
      branch: "sample-tree",
    });
    expect(await call("worktree_threads", { worktreePath })).toEqual({
      threadIds: [treeThread.id],
    });
    await upstream.threads.archive(treeThread.id);
    expect(await call("worktree_threads", { worktreePath })).toEqual({
      threadIds: [treeThread.id],
    });
    nestedThread = await upstream.threads.create({
      projectId: project.id,
      title: "Sample nested tree",
      modelSelection: selection,
      worktreePath: nestedPath,
      branch: "sample-nested-tree",
    });
    const ownerIds = [treeThread.id, nestedThread.id].sort();
    const owners = await call("worktree_threads", { worktreePath });
    expect((owners["threadIds"] as string[]).sort()).toEqual(ownerIds);
    expect(await call("worktree_threads", { worktreePath: nestedPath })).toEqual({
      threadIds: [nestedThread.id],
    });
    if (process.platform !== "win32") {
      const alias = join(root, "sample-alias");
      await symlink(worktreePath, alias);
      const aliases = await call("worktree_threads", { worktreePath: alias });
      expect((aliases["threadIds"] as string[]).sort()).toEqual(ownerIds);
    }
    await upstream.threads.unarchive(treeThread.id);
    const tag = `sample-tag-${Date.now()}`;
    expect(await call("thread_tag", { ...threadInput, tag: ` ${tag} `, tagged: true })).toEqual({
      threadId: thread.id,
      tags: [tag],
    });
    expect(await upstream.threads.setTag(treeThread.id, tag, true)).toEqual([tag]);
    const tagged = await call("tagged_threads", { tag, limit: 1 });
    expect(tagged).toMatchObject({ total: 2, truncated: true });
    expect(tagged["threads"]).toHaveLength(1);
    expect(
      ((await call("tagged_threads", { tag }))["threads"] as { threadId: string }[])
        .map((row) => row.threadId)
        .sort(),
    ).toEqual([thread.id, treeThread.id].sort());
    expect(await call("thread_tag", { ...threadInput, tag, tagged: false })).toEqual({
      threadId: thread.id,
      tags: [],
    });
    expect(await call("tagged_threads", { tag: tag.toUpperCase() })).toMatchObject({ total: 0 });
    const terminal = { threadId: thread.id, terminalId: "sample-terminal" };
    await upstream.terminal.open({ ...terminal, cwd: root });
    terminalOpen = true;
    await upstream.terminal.write({ ...terminal, data: "echo sample-$((40 + 2))-line\n" });
    let output = "";
    for (let attempt = 0; attempt < 100 && !output.includes("sample-42-line"); attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      output = String((await call("terminal_output", terminal))["output"]);
    }
    expect(output).toContain("sample-42-line");
    expect(output).not.toContain("\u001b");
    const tail = await call("terminal_output", { ...terminal, maxChars: 5 });
    expect(tail).toMatchObject({ truncated: true, status: "running" });
    expect(String(tail["output"])).toHaveLength(5);
    const listed = await call("thread_terminals", { threadId: thread.id });
    expect((listed["terminals"] as { terminalId: string }[]).map((row) => row.terminalId)).toEqual([
      "sample-terminal",
    ]);
    const absentTerminal = await mcp.callTool({
      name: "terminal_output",
      arguments: { threadId: thread.id, terminalId: "sample-absent" },
    });
    expect(absentTerminal).toMatchObject({
      isError: true,
      structuredContent: { error: { code: "not_found" } },
    });
    const providers = await call("provider_status", {});
    expect(Array.isArray(providers["providers"])).toBe(true);
    const day = new Date().toISOString().slice(0, 10);
    const usage = await call("usage_summary", {
      sinceDay: day,
      untilDay: day,
      timeZone: "Etc/UTC",
      awaitRefresh: true,
      maxStaleMs: 60_000,
    });
    // Do not print host transcript paths or usage rows, including on failure.
    expect(Array.isArray(usage["buckets"])).toBe(true);
    expect(Array.isArray(usage["sources"])).toBe(true);
    expect(typeof usage["contractVersion"]).toBe("number");
    // Do not print process command lines, trace paths or causes, including on failure.
    const tree = await call("server_processes", { maxProcesses: 1 });
    expect(typeof tree["serverPid"]).toBe("number");
    const processRows = tree["processes"] as {
      pid: number;
      startTimeMs: number;
      command: string;
    }[];
    expect(processRows).toHaveLength(1);
    expect(
      processRows.every(
        ({ pid, startTimeMs, command }) =>
          Number.isInteger(pid) && Number.isInteger(startTimeMs) && typeof command === "string",
      ),
    ).toBe(true);
    expect(typeof tree["omittedProcesses"]).toBe("number");
    const traces = await call("server_traces", {});
    expect(typeof traces["recordCount"]).toBe("number");
    expect(Array.isArray(traces["latestFailures"])).toBe(true);
    const host = await call("server_host_resources", {});
    expect(host["cpuCount"]).toBeGreaterThan(0);
    for (const field of ["diskFreeBytes", "diskTotalBytes"]) {
      expect(field in host).toBe(true);
      expect(host[field] === null || Number.isSafeInteger(host[field])).toBe(true);
    }
    const history = await call("server_resource_history", { windowMs: 60_000, bucketMs: 10_000 });
    expect(history["windowMs"]).toBe(60_000);
    expect(Array.isArray(history["buckets"])).toBe(true);
    const top = history["topProcesses"] as unknown[];
    expect(top.length).toBeGreaterThan(0);
    expect(
      top.every(
        (row) => schemas.resourceTelemetry.ResourceTelemetryProcessSummary.safeParse(row).success,
      ),
    ).toBe(true);
    const cleanup = await call("server_storage_cleanup_report", {});
    expect("report" in cleanup).toBe(true);
    const missing = await mcp.callTool({
      name: "thread_status",
      arguments: { threadId: "sample-absent-thread" },
    });
    expect(missing).toMatchObject({
      isError: true,
      structuredContent: { error: { code: "not_found" } },
    });
  } finally {
    await mcp.close();
    try {
      if (task) await upstream.scheduledTasks.delete(task.id);
      if (terminalOpen && thread)
        await upstream.terminal.close({ threadId: thread.id, terminalId: "sample-terminal" });
      if (treeThread) await upstream.threads.delete(treeThread.id);
      if (nestedThread) await upstream.threads.delete(nestedThread.id);
      if (thread) await upstream.threads.delete(thread.id);
      if (project) await upstream.projects.delete(project.id, { force: true });
    } finally {
      await upstream.close();
      await rm(root, { recursive: true, force: true });
    }
  }
});
