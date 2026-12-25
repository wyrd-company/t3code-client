import crypto from "node:crypto";
import { T3Client, providerInstanceId, threadId } from "@wyrd-company/t3code-lib";

const baseUrl = process.env.T3_SERVER_URL ?? "http://127.0.0.1:3773";
const accessToken = process.env.T3_TOKEN;
const workspaceRoot = process.env.T3_WORKSPACE ?? "/srv/sample";
const model = process.env.T3_MODEL;
const provider = process.env.T3_PROVIDER ?? "codex";
const prompt = process.env.T3_PROMPT ?? "Reply with HELLO only.";

if (!accessToken) {
  throw new Error("Set T3_TOKEN to a valid T3 Code session token before running this script.");
}

const client = T3Client.create({
  baseUrl,
  accessToken,
  clientLabel: "example-app",
});

try {
  const environment = await client.server.environment();
  console.log(
    JSON.stringify({
      label: environment.label,
      serverVersion: environment.serverVersion,
      protocol: environment.orchestrationProtocolVersion,
    }),
  );

  const project = await client.projects.ensure({
    workspaceRoot,
    title: "sample",
  });
  console.log(JSON.stringify({ projectId: project.id, title: project.title }));

  if (!model) {
    const projects = await client.projects.list();
    console.log(JSON.stringify({ projects: projects.length }));
  } else {
    const id = threadId(`thread-${crypto.randomUUID()}`);
    const thread = await client.threads.ensure({
      threadId: id,
      projectId: project.id,
      title: "Sample conversation",
      modelSelection: { instanceId: providerInstanceId(provider), model },
      runtimeMode: "auto",
    });

    const turn = await client.threads.startTurn({
      threadId: thread.id,
      text: prompt,
    });
    let wroteDelta = false;
    let endedWithNewline = true;
    for await (const item of turn.events()) {
      switch (item.kind) {
        case "assistant-delta":
          process.stdout.write(item.delta);
          wroteDelta = true;
          endedWithNewline = item.delta.endsWith("\n");
          break;
        case "approval-requested":
          await client.threads.respondToApproval({
            threadId: thread.id,
            requestId: item.requestId,
            decision: "accept",
          });
          break;
        case "user-input-requested":
          await client.threads.respondToUserInput({
            threadId: thread.id,
            requestId: item.requestId,
            answers: Object.fromEntries(item.questions.map((q) => [q.id, "yes"])),
          });
          break;
      }
    }
    if (wroteDelta && !endedWithNewline) process.stdout.write("\n");
    const outcome = await turn.completion;
    console.log(JSON.stringify({ threadId: thread.id, state: outcome.state }));
  }
} finally {
  await client.close();
}
