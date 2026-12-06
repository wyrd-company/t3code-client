// ---
// relationships:
//   implements: command-line
// ---
import { schemas, T3PreconditionError } from "@wyrd-company/t3code-lib";
import type { InvocationHandler } from "../../main.ts";

export const threadMove: InvocationHandler = async ([threadId], command, invocation) => {
  const { project, directory, projectDirectory, scratch } = command.optsWithGlobals();
  const targets = [
    ...(project === undefined ? [] : [{ type: "project", projectId: project }]),
    ...(directory === undefined ? [] : [{ type: "directory", path: directory }]),
    ...(projectDirectory === undefined
      ? []
      : [{ type: "project-directory", path: projectDirectory }]),
    ...(scratch === true ? [{ type: "scratch" }] : []),
  ];
  const input = schemas.orchestrationThreadWorkspace.ThreadWorkspaceMoveInput.safeParse({
    threadId,
    target: targets[0],
  });
  if (targets.length !== 1 || !input.success)
    throw new T3PreconditionError("Choose one workspace destination and supply a thread id.");

  invocation.errorContext = "dispatch";
  const { projectId, cwd } = await (
    await invocation.client()
  ).rpc.call("threads.moveWorkspace", input.data);
  const data = { threadId: input.data.threadId, projectId, cwd };
  invocation.output.finish({ data, exitCode: 0 }, [data.threadId, projectId, cwd].join("\t"));
};
