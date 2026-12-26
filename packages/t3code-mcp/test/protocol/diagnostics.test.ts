// ---
// relationships:
//   verifies: mcp
// ---
import { afterEach, expect, it, vi } from "vite-plus/test";
import { maxTextChars } from "../../src/tools/results.ts";
import { closeProtocolFixtures, protocolFixture as fixture } from "../support/protocolFixture.ts";

afterEach(closeProtocolFixtures);

const none = { _tag: "None" } as const;
const some = <T>(value: T) => ({ _tag: "Some", value }) as const;
const at = "2026-01-01T00:00:00.000Z";
const long = `${"x".repeat(maxTextChars)}tail`;
const longName = `${"n".repeat(maxTextChars)}tail`;
const clippedName = `${"n".repeat(maxTextChars - 1)}…`;

const process = (pid: number, command: string) => ({
  pid,
  startTimeMs: 1,
  ppid: 1,
  pgid: some(pid),
  status: "S",
  cpuPercent: 0.5,
  rssBytes: 1024,
  elapsed: "00:01",
  command,
  depth: 1,
  childPids: [],
});

it("bounds the process list and its display names and commands and unwraps options", async () => {
  const { client, upstream } = await fixture();
  vi.spyOn(upstream.diagnostics, "processes").mockResolvedValue({
    serverPid: 1,
    readAt: at,
    processCount: 4,
    totalRssBytes: 4096,
    totalCpuPercent: 2,
    processes: [
      { ...process(2, long), name: longName },
      { ...process(3, "sample"), name: "Sample process" },
      process(4, "sample"),
      process(5, "sample"),
    ],
    error: none,
  });
  const result = await client.callTool({
    name: "server_processes",
    arguments: { maxProcesses: 3 },
  });
  const content = result.structuredContent as {
    processes: { pid: number; name?: string; command: string; pgid: number | null }[];
    omittedProcesses: number;
    error: unknown;
  };
  expect(content.processes.map((row) => row.pid)).toEqual([2, 3, 4]);
  expect(content.processes[0]?.name).toBe(clippedName);
  expect(content.processes[0]?.command).toHaveLength(maxTextChars);
  expect(content.processes[0]?.command.endsWith("…")).toBe(true);
  expect(content.processes[0]?.pgid).toBe(2);
  expect(content.processes[1]).toMatchObject({
    pid: 3,
    startTimeMs: 1,
    command: "sample",
    name: "Sample process",
  });
  expect(content.processes[2]).not.toHaveProperty("name");
  expect(content.omittedProcesses).toBe(1);
  expect(content.error).toBeNull();
});

it("clips the process read error message", async () => {
  const { client, upstream } = await fixture();
  vi.spyOn(upstream.diagnostics, "processes").mockResolvedValue({
    serverPid: 1,
    readAt: at,
    processCount: 0,
    totalRssBytes: 0,
    totalCpuPercent: 0,
    processes: [],
    error: some({ message: long }),
  });
  const result = await client.callTool({ name: "server_processes", arguments: {} });
  expect(result.structuredContent).toMatchObject({
    error: { message: `${"x".repeat(maxTextChars - 1)}…` },
  });
});

it("clips trace causes and log messages", async () => {
  const { client, upstream } = await fixture();
  const ids = { traceId: "trace-1", spanId: "span-1" };
  vi.spyOn(upstream.diagnostics, "traces").mockResolvedValue({
    traceFilePath: "/sample/trace.ndjson",
    scannedFilePaths: ["/sample/trace.ndjson"],
    readAt: at,
    recordCount: 2,
    parseErrorCount: 0,
    firstSpanAt: some(at),
    lastSpanAt: some(at),
    failureCount: 1,
    interruptionCount: 0,
    slowSpanThresholdMs: 1000,
    slowSpanCount: 0,
    logLevelCounts: { Warning: 1 },
    topSpansByCount: [],
    slowestSpans: [],
    commonFailures: [{ name: "sample", cause: long, count: 1, lastSeenAt: at, ...ids }],
    latestFailures: [{ name: "sample", cause: "short", durationMs: 1, endedAt: at, ...ids }],
    latestWarningAndErrorLogs: [
      { spanName: "sample", level: "Warning", message: long, seenAt: at, ...ids },
    ],
    partialFailure: none,
    error: some({ kind: "trace-file-read-failed", message: long }),
  });
  const result = await client.callTool({ name: "server_traces", arguments: {} });
  expect(result.structuredContent).toMatchObject({
    firstSpanAt: at,
    partialFailure: null,
    error: { kind: "trace-file-read-failed", message: `${"x".repeat(maxTextChars - 1)}…` },
    commonFailures: [{ cause: `${"x".repeat(maxTextChars - 1)}…` }],
    latestFailures: [{ cause: "short" }],
    latestWarningAndErrorLogs: [{ message: `${"x".repeat(maxTextChars - 1)}…` }],
  });
});

it("asks for a 30th of the default window and refuses too many buckets", async () => {
  const { client, upstream } = await fixture();
  const spy = vi
    .spyOn(upstream.diagnostics, "resourceHistory")
    .mockRejectedValue(new Error("sample"));
  await client.callTool({ name: "server_resource_history", arguments: {} });
  expect(spy).toHaveBeenCalledWith(
    { windowMs: 900_000, bucketMs: 30_000 },
    expect.any(AbortSignal),
  );

  spy.mockClear();
  const refused = await client.callTool({
    name: "server_resource_history",
    arguments: { windowMs: 3_600_000, bucketMs: 1_000 },
  });
  expect(refused.isError).toBe(true);
  expect(spy).not.toHaveBeenCalled();
});

it("bounds resource history display names and commands", async () => {
  const { client, upstream } = await fixture();
  const summary = {
    identity: { pid: 2, startTimeMs: 1 },
    ppid: 1,
    depth: 1,
    name: longName,
    command: long,
    category: "server-child" as const,
    firstSeenAt: at,
    lastSeenAt: at,
    currentCpuPercent: 0.5,
    avgCpuPercent: 0.5,
    maxCpuPercent: 0.5,
    cpuTimeMs: 10,
    currentRssBytes: 1024,
    peakRssBytes: 1024,
    ioReadBytes: 0,
    ioWriteBytes: 0,
    ioSemantics: "unavailable" as const,
    sampleCount: 1,
  };
  const source = { status: "healthy" as const, lastSampleAt: some(at), lastError: none };
  vi.spyOn(upstream.diagnostics, "resourceHistory").mockResolvedValue({
    readAt: at,
    windowMs: 900_000,
    bucketMs: 30_000,
    sampleIntervalMs: 1_000,
    retainedSampleCount: 1,
    buckets: [],
    topProcesses: [summary, { ...summary, name: "Sample process", command: "sample" }],
    health: {
      native: source,
      desktop: source,
      sidecarVersion: none,
      sidecarPid: none,
      restartCount: 0,
      collectionDurationMicros: 1,
      scannedProcessCount: 2,
      retainedProcessCount: 2,
      inaccessibleProcessCount: 0,
    },
  });
  const result = await client.callTool({ name: "server_resource_history", arguments: {} });
  expect(result.structuredContent).toMatchObject({
    topProcesses: [
      { name: clippedName, command: `${"x".repeat(maxTextChars - 1)}…` },
      { name: "Sample process", command: "sample" },
    ],
  });
});

it("advertises and forwards an incremental cursor with the same history bounds", async () => {
  const { client, upstream } = await fixture();
  const { tools } = await client.listTools();
  const tool = tools.find(({ name }) => name === "server_resource_history");
  expect(tool?.inputSchema.properties?.["sinceTimestamp"]).toMatchObject({
    type: "integer",
    minimum: 0,
  });
  const read = vi
    .spyOn(upstream.diagnostics, "resourceHistory")
    .mockRejectedValue(new Error("sample"));
  const args = { windowMs: 60_000, bucketMs: 10_000, sinceTimestamp: 0 };
  for (const sinceTimestamp of [-1, 1.5]) {
    const result = await client.callTool({
      name: "server_resource_history",
      arguments: { ...args, sinceTimestamp },
    });
    expect(result.isError).toBe(true);
  }
  expect(read).not.toHaveBeenCalled();
  await client.callTool({ name: "server_resource_history", arguments: args });
  expect(read).toHaveBeenCalledExactlyOnceWith(args, expect.any(AbortSignal));
});

it("returns report null before the first cleanup", async () => {
  const { client, upstream } = await fixture();
  vi.spyOn(upstream.diagnostics, "storageCleanupReport").mockResolvedValue(null);
  const result = await client.callTool({ name: "server_storage_cleanup_report", arguments: {} });
  expect(result.structuredContent).toEqual({ report: null });
});

it("marks every diagnostics tool read-only", async () => {
  const { client } = await fixture();
  const { tools } = await client.listTools();
  const names = new Set([
    "server_traces",
    "server_processes",
    "server_host_resources",
    "server_resource_history",
    "server_storage_cleanup_report",
  ]);
  const diagnostics = tools.filter((row) => names.has(row.name));
  expect(diagnostics).toHaveLength(names.size);
  for (const tool of diagnostics)
    expect(tool.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
});

it.each([
  {},
  { diskFreeBytes: null, diskTotalBytes: null },
  { diskFreeBytes: 10, diskTotalBytes: 20 },
  {
    diskFreeBytes: null,
    diskTotalBytes: null,
    disks: [
      { mount: "/", freeBytes: 1_234_567, totalBytes: 8_765_432, isT3Storage: true },
      { mount: "/sample", freeBytes: 123, totalBytes: 456, label: "Sample" },
    ],
  },
])("preserves optional disk measurements %j", async (disk) => {
  const { client, upstream } = await fixture();
  const data = {
    sampledAt: 10,
    cpuCount: 2,
    cpuUtilization: null,
    availableMemoryBytes: 100,
    totalMemoryBytes: 200,
    ...disk,
  };
  vi.spyOn(upstream.diagnostics, "hostResources").mockResolvedValue(data);
  const result = await client.callTool({ name: "server_host_resources", arguments: {} });
  expect(result.structuredContent).toEqual(data);
});
