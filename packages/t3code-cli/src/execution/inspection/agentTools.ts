// ---
// relationships:
//   implements: command-line
// ---
import { schemas, T3PreconditionError } from "@wyrd-company/t3code-lib";
import type { InvocationHandler } from "../../main.ts";

export const agentTools: InvocationHandler = async (_, command, invocation) => {
  const { project, thread } = command.optsWithGlobals();
  const input = schemas.agentTools.AgentToolsListInput.safeParse(
    project === undefined ? { threadId: thread } : { projectId: project },
  );
  if ((project === undefined) === (thread === undefined) || !input.success)
    throw new T3PreconditionError("Choose one of --project or --thread with a nonempty id.");

  const inventory = await (await invocation.client()).rpc.call("tools.list", input.data);
  const data = {
    mcpServers: inventory.mcpServers.map(({ name, enabled }) => ({ name, enabled })),
    skills: inventory.skills.map(({ name, enabled, providers }) => ({ name, enabled, providers })),
  };
  const state = (enabled: boolean) => (enabled ? "enabled" : "disabled");
  const text = [
    ...data.mcpServers.map(({ name, enabled }) => ["mcp", name, state(enabled)].join("\t")),
    ...data.skills.map(({ name, enabled, providers }) =>
      ["skill", name, state(enabled), ...providers].join("\t"),
    ),
  ].join("\n");
  invocation.output.finish({ data, exitCode: 0 }, text);
};
