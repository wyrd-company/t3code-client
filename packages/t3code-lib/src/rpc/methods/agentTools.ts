// ---
// relationships:
//   implements: library
// ---
import { z } from "zod";
import { AgentMcpServers, AgentToolsList, AgentToolsListInput } from "../../schemas/agentTools.ts";
import {
  McpGatewayServerInput,
  McpGatewayServers,
  McpGatewaySignInCompleteInput,
  McpGatewaySignInStartResult,
  McpServerIcons,
} from "../../schemas/mcpGateway.ts";
import { ProviderMcpSignInCompleteResult } from "../../schemas/providerMcpSignIn.ts";
import { VoidSuccess, defineMethod } from "../spec.ts";

export const agentToolsMethods = {
  /** Lists effective MCP server and skill switches for the environment, project or thread. */
  "tools.list": defineMethod({
    payload: AgentToolsListInput,
    success: AgentToolsList,
    stream: false,
    scope: "orchestration:read",
  }),
  /** Reads servers from local agent configs, which can reveal commands and private addresses. */
  "tools.agentMcpServers": defineMethod({
    payload: z.looseObject({}),
    success: AgentMcpServers,
    stream: false,
    scope: "providers:manage",
  }),
  /** Reads the environment's MCP gateway status and configured servers. */
  "mcpGateway.servers": defineMethod({
    payload: z.looseObject({}),
    success: McpGatewayServers,
    stream: false,
    scope: "orchestration:read",
  }),
  /** Reads cached icons for configured MCP servers. */
  "mcpGateway.serverIcons": defineMethod({
    payload: z.looseObject({}),
    success: McpServerIcons,
    stream: false,
    scope: "orchestration:read",
  }),
  /**
   * Starts an OAuth flow for an environment MCP server. T3 contacts that server and its
   * authorization provider, then returns a browser approval URL. Requires `providers:manage`.
   */
  "mcpGateway.signIn.start": defineMethod({
    payload: McpGatewayServerInput,
    success: McpGatewaySignInStartResult,
    stream: false,
    scope: "providers:manage",
  }),
  /**
   * Exchanges the browser callback, stores the gateway credential and reconnects eligible
   * active agent sessions. Requires `providers:manage`.
   */
  "mcpGateway.signIn.complete": defineMethod({
    payload: McpGatewaySignInCompleteInput,
    success: ProviderMcpSignInCompleteResult,
    stream: false,
    scope: "providers:manage",
  }),
  /**
   * Clears the gateway's stored credential and ends active relays to this MCP server. Requires `providers:manage`.
   */
  "mcpGateway.signOut": defineMethod({
    payload: McpGatewayServerInput,
    success: VoidSuccess,
    stream: false,
    scope: "providers:manage",
  }),
} as const;
