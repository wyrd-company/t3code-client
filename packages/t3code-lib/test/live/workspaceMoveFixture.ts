// ---
// relationships:
//   verifies: testing
// ---
import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";
import { commandId, messageId, schemas, threadId } from "../../src/index.ts";
import { modelSelection } from "./liveClient.ts";
import { startScratchServer } from "./peerServer.ts";

/** Real stock history imported from a synthetic transcript, with no agent run. */
export async function workspaceMoveFixture() {
  let sourceRoot = "";
  let destinationRoot = "";
  const sessionId = "00000000-0000-4000-8000-000000000011";
  const server = await startScratchServer("t3-workspace-move-", async (home) => {
    sourceRoot = NodePath.join(home, "source");
    destinationRoot = NodePath.join(home, "destination");
    const timestamp = new Date().toISOString();
    const sessionDir = NodePath.join(
      home,
      ".codex",
      "sessions",
      ...timestamp.slice(0, 10).split("-"),
    );
    await Promise.all(
      [sourceRoot, destinationRoot, sessionDir].map((dir) =>
        NodeFSP.mkdir(dir, { recursive: true }),
      ),
    );
    const skill = NodePath.join(sourceRoot, ".claude", "skills", "sample-skill");
    await NodeFSP.mkdir(skill, { recursive: true });
    await NodeFSP.writeFile(
      NodePath.join(skill, "SKILL.md"),
      "---\nname: sample-skill\ndescription: Sample local skill\n---\n",
    );
    const rows = [
      { type: "session_meta", payload: { id: sessionId, cwd: sourceRoot } },
      { type: "event_msg", payload: { type: "user_message", message: "Sample archived question" } },
      { type: "event_msg", payload: { type: "agent_message", message: "Sample archived answer" } },
    ];
    await NodeFSP.writeFile(
      NodePath.join(sessionDir, `rollout-sample-${sessionId}.jsonl`),
      rows.map((row) => JSON.stringify({ timestamp, ...row })).join("\n") + "\n",
    );
    return {};
  });
  try {
    const { client } = server;
    const source = await client.projects.create({
      workspaceRoot: sourceRoot,
      title: "Sample source",
    });
    const destination = await client.projects.create({
      workspaceRoot: destinationRoot,
      title: "Sample destination",
    });
    await client.rpc.call("agentSessions.import", {
      projectId: source.id,
      expectedWorkspaceRoot: source.workspaceRoot,
    });
    const id = threadId(`import:codex:${sessionId}`);
    await client.rpc.call("server.updateSettings", {
      patch: {
        mcpServers: { sample: { transport: { type: "stdio", command: "sample-private-command" } } },
        projectSettingsOverrides: {
          [source.id]: {
            mcpServers: { sample: { enabled: false } },
            disabledSkills: { "sample-skill": true },
          },
        },
        providerInstances: {
          claudeAgent: {
            driver: schemas.common.ProviderDriverKind.parse("claudeAgent"),
            enabled: true,
            config: { binaryPath: NodePath.join(sourceRoot, "sample-missing-claude") },
          },
        },
      },
    });
    await client.threads.dispatch({
      type: "thread.tool-overrides.set",
      commandId: commandId("sample-workspace-tools"),
      threadId: id,
      toolOverrides: { mcpServers: { sample: true }, skills: { "sample-skill": true } },
    });
    const busy = await client.threads.create({
      projectId: source.id,
      title: "Sample unfinished work",
      modelSelection,
      runtimeMode: "approval-required",
    });
    await client.threads.dispatch({
      type: "message.dispatch",
      commandId: commandId("sample-workspace-queued-command"),
      messageId: messageId("sample-workspace-queued-message"),
      threadId: busy.id,
      text: "Sample queued check",
      createdBy: "user",
      creationSource: "web",
      attachments: [],
      dispatchMode: { type: "defer_start" },
    });
    return { server, source, destination, id, busy: busy.id };
  } catch (error) {
    await server.stop();
    throw error;
  }
}
