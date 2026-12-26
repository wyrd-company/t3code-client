// ---
// relationships:
//   verifies: command-line
//   references: docs/specifications/command-line.cli.json
// ---
import * as NodeFS from "node:fs";
import { describe, expect, it } from "vite-plus/test";

type Command = {
  name: string;
  summary?: string;
  subcommands?: Command[];
  output?: { modes: { name: string }[]; "exit-codes": { code: number; meaning: string }[] };
};

const surface = JSON.parse(
  NodeFS.readFileSync(
    new URL("../../docs/specifications/command-line.cli.json", import.meta.url),
    "utf8",
  ),
) as { commands: Command[] };

function commands(nodes: Command[], prefix = ""): [string, Command][] {
  return nodes.flatMap((node) => {
    const path = `${prefix} ${node.name}`.trim();
    return [[path, node] as [string, Command], ...commands(node.subcommands ?? [], path)];
  });
}

const entries = commands(surface.commands);

describe("normative CLI surface content", () => {
  it("retains the complete exit meanings in all four execution commands", () => {
    const meanings = [
      "Completed.",
      "Unexpected CLI error.",
      "Usage error.",
      "Run failed or rolled back.",
      "Interrupted or cancelled, including by signal.",
      "Timed out and run still active; thread id reported.",
      "Timed out and CLI interrupted the run.",
      "Blocked on user input or approval.",
      "Server unreachable or connection lost.",
      "Credential rejected or scope missing.",
      "Thread, project or model not found.",
    ];
    const outputs = entries.filter(([, node]) => node.output !== undefined);
    expect(outputs.map(([path]) => path)).toEqual([
      "run",
      "thread start",
      "thread send",
      "thread wait",
      "requests watch",
    ]);
    const commonExitCodes = meanings.map((meaning, code) => ({ code, meaning }));
    const idConflict = {
      code: 11,
      meaning:
        "An ID conflicts with an earlier command or was already rejected. JSON reports id_conflict.",
    };
    for (const [path, node] of outputs.filter(([path]) => path !== "requests watch")) {
      const expected =
        path === "thread start" || path === "thread send"
          ? [...commonExitCodes, idConflict]
          : commonExitCodes;
      expect(node.output?.["exit-codes"], path).toEqual(expected);
    }
  });

  it("lists the request watch's streaming modes and exit codes", () => {
    const watch = entries.find(([path]) => path === "requests watch")?.[1];
    expect(watch?.output?.modes.map(({ name }) => name)).toEqual(["text", "json"]);
    expect(watch?.output?.["exit-codes"].map(({ code }) => code)).toEqual([1, 2, 4, 8, 9, 10]);
  });

  it("retains every complete command summary", () => {
    expect(
      Object.fromEntries(
        entries.flatMap(([path, node]) => (node.summary ? [[path, node.summary]] : [])),
      ),
    ).toEqual({
      run: "Dispatch a prompt and wait for its run.",
      "thread start": "Create a thread and run, then print the thread id.",
      "thread send": "Send a prompt to an existing thread.",
      "thread wait": "Wait for the selected thread run.",
      "thread read": "Read the transcript with oversized-transcript detail fallback.",
      "thread list": "List server threads.",
      "thread find": "Find a T3 Code thread by provider instance and native session id.",
      "thread status": "Show a thread's runs, queue, pending requests and background work.",
      "thread requests": "List a thread's pending approvals and questions.",
      "thread usage": "Show provider context and turn usage for a thread.",
      "thread diff": "Print a thread's checkpoint diff.",
      "thread search": "Search thread messages across threads or within one thread.",
      "thread move": "Move an idle thread to a workspace on the selected server.",
      "thread stop": "Request native Stop for the thread.",
      "thread tag": "Add or remove one tag on a thread.",
      "thread queue": "Control queued messages.",
      "thread queue resume": "Request Resume for all held queued messages.",
      "thread queue start": "Request Start for a selected queued message.",
      "thread interrupt": "Interrupt the thread's active run with the library.",
      "thread respond": "Answer a user-input request or decide an approval.",
      "project list": "List projects.",
      "project ensure": "Find or create the project for a workspace directory.",
      "config validate": "Validate the CLI settings without contacting OpenBao or Vault.",
      "config show": "Show the effective CLI settings with secret values redacted.",
      "auth pair": "Validate and store a server profile credential.",
      "auth status": "Probe every profile and report its metadata and current marker.",
      "auth switch": "Select the current profile.",
      "auth logout": "Remove credentials for the named or current profile.",
      "server info": "Show environment descriptor, providers and models.",
      "server pressure": "Read one host pressure measurement from the selected server.",
      tools: "Inspect effective agent tools.",
      "tools list": "List effective MCP server and skill switches for a project or thread.",
      requests: "Follow server requests.",
      "requests watch": "Report pending approvals and questions as JSON lines.",
      "schedule list": "List scheduled tasks.",
      "schedule show": "Show one scheduled task.",
      "schedule create": "Create a scheduled task.",
      "schedule update": "Change a scheduled task and keep omitted settings.",
      "schedule enable": "Enable a scheduled task.",
      "schedule disable": "Disable a scheduled task.",
      "schedule delete": "Delete a scheduled task.",
      "schedule run": "Start a scheduled task's run now.",
      "schedule endpoint": "Show a webhook task's endpoint.",
      "schedule rotate-token": "Replace a webhook task's URL token.",
      "schedule delivery list": "List a webhook task's recorded deliveries.",
      "schedule delivery show": "Show one recorded webhook delivery.",
      "provider status":
        "Show provider authentication, installation, availability and usage limits.",
      "usage summary": "Show historical token usage and cost.",
      version:
        "Show CLI, library and target versions with an informational reachable-server verdict.",
    });
  });

  it("contains no null values, including stray comma-split keys", () => {
    function check(value: unknown, path: string): void {
      expect(value, path).not.toBeNull();
      if (value !== null && typeof value === "object") {
        for (const [key, child] of Object.entries(value)) check(child, `${path}/${key}`);
      }
    }
    check(surface, "");
  });
});
