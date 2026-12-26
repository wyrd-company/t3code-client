// A local ACP agent for the live tests. It speaks newline-delimited JSON-RPC on
// stdio, reaches nothing outside the process and appends each request to the file
// named by its first argument, so a test can read what the server sent. A prompt
// asks the server for permission to run a sample command, and its turn ends when
// the server answers or cancels.
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodeReadline from "node:readline";

const log = process.argv[2];
const watchExample = process.argv[3] === "watch-example";
const loadHistory = process.argv[3] === "load-history";
const refusedProvider = "sample-refused";
const sessions = [{ sessionId: "sample-session", cwd: process.cwd(), title: "Sample session" }];
const providers = new Map([
  ["main", { apiType: "openai", baseUrl: "https://example.invalid/v1" }],
  [refusedProvider, null],
]);

const results = {
  initialize: () => ({
    // The approval demo ends prompts with a reply, using ACP v1 completion semantics.
    protocolVersion: watchExample ? 1 : 2,
    agentInfo: { name: "sample-agent", version: "1.0.0" },
    agentCapabilities: {
      loadSession: loadHistory,
      providers: {},
      auth: { logout: {} },
      sessionCapabilities: { list: {}, delete: {}, resume: {}, close: {} },
    },
    authMethods: [],
  }),
  "session/new": () => ({
    sessionId: "sample-probe",
    models: {
      currentModelId: "sample-model",
      availableModels: [{ modelId: "sample-model", name: "Sample model" }],
    },
  }),
  "session/list": () => ({ sessions, nextCursor: null }),
  "session/delete": ({ sessionId }) => {
    const index = sessions.findIndex((session) => session.sessionId === sessionId);
    if (index >= 0) sessions.splice(index, 1);
    return {};
  },
  "session/resume": () => ({}),
  "session/load": ({ sessionId }) => {
    send({
      method: "session/update",
      params: {
        sessionId,
        update: {
          sessionUpdate: "user_message_chunk",
          content: { type: "text", text: "Sample prompt" },
        },
      },
    });
    replyWithText(sessionId, "Sample history");
    return {};
  },
  "session/close": () => ({}),
  "auth/logout": () => ({}),
  "providers/list": () => ({
    providers: [...providers].map(([providerId, current]) => ({
      providerId,
      supported: ["openai"],
      required: false,
      current,
    })),
  }),
  "providers/set": ({ providerId, apiType, baseUrl }) => {
    providers.set(providerId, { apiType, baseUrl });
    return {};
  },
  "providers/disable": ({ providerId }) => {
    providers.set(providerId, null);
    return {};
  },
};

// The server starts a new process for each management call, so state comes from the log.
for (const line of NodeFS.readFileSync(log, "utf8").split("\n").filter(Boolean)) {
  const { method, params } = JSON.parse(line);
  const replayed = method.startsWith("session/delete") || method.startsWith("providers/");
  if (replayed && params?.providerId !== refusedProvider) {
    results[method]?.(params ?? {});
  }
}

const send = (message) =>
  process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
const permissionId = "sample-permission";
const questionId = "sample-question";
let prompt;

/** Runs a sample tool call that needs permission; the prompt's answer waits for it. */
function startPrompt(id, { sessionId, prompt: parts }) {
  const input = parts?.find((part) => part.type === "text")?.text ?? "";
  const text = /\n<user_request>\n([\s\S]*)\n<\/user_request>$/u.exec(input)?.[1] ?? input;
  if (watchExample && text.startsWith("Reply READY")) {
    replyWithText(sessionId, "READY");
    send({ id, result: { stopReason: "end_turn" } });
    return;
  }
  if (watchExample && text.startsWith("Review this approval.")) {
    const request = JSON.parse(text.split("\n").at(-1));
    const approved = request.request.kind === "command" && request.item?.prompt === "echo sample";
    replyWithText(sessionId, approved ? "APPROVE" : "DECLINE");
    send({ id, result: { stopReason: "end_turn" } });
    return;
  }
  if (text.startsWith("Ask a sample question.")) {
    prompt = { id, sessionId };
    send({
      id: questionId,
      method: "elicitation/create",
      params: {
        sessionId,
        mode: "form",
        message: "Sample question",
        requestedSchema: {
          type: "object",
          properties: { color: { type: "string", title: "Color", description: "Choose a color." } },
          required: ["color"],
        },
      },
    });
    return;
  }
  const command = watchExample && text === "Request a held approval." ? "echo held" : "echo sample";
  const toolCall = {
    toolCallId: "sample-tool",
    title: "Run sample",
    kind: "execute",
    status: "pending",
    rawInput: { command },
  };
  prompt = { id, sessionId, command };
  send({
    method: "session/update",
    params: { sessionId, update: { sessionUpdate: "tool_call", ...toolCall } },
  });
  send({
    id: permissionId,
    method: "session/request_permission",
    params: {
      sessionId,
      toolCall,
      options: [
        { optionId: "allow", name: "Allow", kind: "allow_once" },
        { optionId: "reject", name: "Reject", kind: "reject_once" },
      ],
    },
  });
}

function replyWithText(sessionId, text) {
  send({
    method: "session/update",
    params: {
      sessionId,
      update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text } },
    },
  });
}

function endPrompt(stopReason) {
  if (prompt === undefined) return;
  send({ id: prompt.id, result: { stopReason } });
  prompt = undefined;
}

NodeReadline.createInterface({ input: process.stdin }).on("line", (line) => {
  const { id, method, params, result } = JSON.parse(line);
  if (method === undefined) {
    if (id === questionId) endPrompt("end_turn");
    if (id === permissionId) {
      if (watchExample && prompt && result?.outcome?.optionId === "allow") {
        // Only commands chosen by the fixture above can reach this shell.
        const output = NodeChildProcess.execFileSync("/bin/sh", ["-c", prompt.command], {
          encoding: "utf8",
        });
        replyWithText(prompt.sessionId, output.trim());
      }
      endPrompt(result?.outcome?.outcome === "cancelled" ? "cancelled" : "end_turn");
    }
    return;
  }
  NodeFS.appendFileSync(log, `${JSON.stringify({ method, params })}\n`);
  if (method === "session/cancel") endPrompt("cancelled");
  if (id === undefined) return;
  if (method === "session/prompt") {
    startPrompt(id, params ?? {});
    return;
  }
  if (params?.providerId === refusedProvider) {
    // A failure that quotes its request, as an agent's diagnostic can.
    const error = { code: -32603, message: "Refused.", data: { headers: params.headers } };
    process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id, error })}\n`);
    return;
  }
  const handler = results[method];
  const reply = handler
    ? { result: handler(params ?? {}) }
    : { error: { code: -32601, message: `Method not found: ${method}` } };
  process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id, ...reply })}\n`);
});
