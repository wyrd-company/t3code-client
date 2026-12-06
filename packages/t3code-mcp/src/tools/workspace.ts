// ---
// relationships:
//   implements: mcp
// ---
import { schemas } from "@wyrd-company/t3code-lib";
import { z } from "zod";
import { refuseRpcError, ToolRefusal } from "../errors.ts";
import { defineTool } from "../tool.ts";

const inventoryInput = z
  .object({
    projectId: schemas.common.ProjectId.optional().describe("Read this project's defaults."),
    threadId: schemas.common.ThreadId.optional().describe(
      "Read this thread's effective overrides.",
    ),
  })
  .refine(({ projectId, threadId }) => (projectId === undefined) !== (threadId === undefined), {
    message: "Supply exactly one projectId or threadId.",
  });

export const workspaceTools = [
  defineTool(
    "thread_move_workspace",
    "Move an idle thread to a workspace on this server, retaining its id and history. Requires orchestration:operate. Target an existing project, a server-side directory, scratch, or a replacement project-directory for a missing project root. The server checks the move and detaches the old provider session. Returns threadId, projectId and cwd.",
    schemas.orchestrationThreadWorkspace.ThreadWorkspaceMoveInput,
    async ({ threadId, target }, client, signal) => {
      const { projectId, cwd } = await refuseRpcError(
        client.rpc.call("threads.moveWorkspace", { threadId, target }, signal),
        (error) =>
          error.is("OrchestrationDispatchCommandError")
            ? new ToolRefusal(
                "rpc_failed",
                "The server refused the workspace move. Check that the thread is idle and the destination is available.",
              )
            : undefined,
      );
      return { threadId, projectId, cwd };
    },
    "destructive",
  ),
  defineTool(
    "agent_tools",
    "Read effective MCP server and skill switches. Supply exactly one projectId or threadId. Requires orchestration:read. Returns MCP server names and enabled state, and skill names, enabled state and provider instance ids.",
    inventoryInput,
    async (input, client, signal) => {
      const { mcpServers, skills } = await client.rpc.call("tools.list", input, signal);
      return {
        mcpServers: mcpServers.map(({ name, enabled }) => ({ name, enabled })),
        skills: skills.map(({ name, enabled, providers }) => ({ name, enabled, providers })),
      };
    },
  ),
];
