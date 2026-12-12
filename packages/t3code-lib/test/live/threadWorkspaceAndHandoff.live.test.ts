// ---
// relationships:
//   verifies: library
// ---
import * as NodeCrypto from "node:crypto";
import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { T3HttpError, schemas, threadId, type T3Client } from "../../src/index.ts";
import {
  connect,
  firstItem,
  hasLiveServer,
  modelSelection,
  refusal,
  waitFor,
} from "./liveClient.ts";
import { gitWith, isolatedGit } from "./localForge.ts";
import { startPeerServer } from "./peerServer.ts";

const ownsServer = hasLiveServer && Boolean(process.env["T3_LIVE_HOME"]);

async function createProject(client: T3Client, title: string) {
  const { cwd } = await client.server.getConfig();
  const workspaceRoot = await NodeFSP.mkdtemp(`${cwd}/sample-project-`);
  return client.projects.create({ title, workspaceRoot });
}

async function createThread(client: T3Client, name: string) {
  const project = await createProject(client, name);
  const id = threadId(NodeCrypto.randomUUID());
  await client.threads.ensure({
    threadId: id,
    projectId: project.id,
    title: name,
    modelSelection,
    runtimeMode: "approval-required",
    interactionMode: "default",
  });
  return { id, project };
}

describe.skipIf(!ownsServer)("stock workspace, handoff, preview and voice", () => {
  let client: T3Client;
  beforeAll(() => {
    client = connect();
  });
  afterAll(async () => {
    await client?.close();
  });

  it("moves an idle thread to a project and uses a directory within it", async () => {
    const { id, project } = await createThread(client, "Sample original");
    await expect(
      client.routes.call("projects.mutate", {
        body: {
          type: "project.delete",
          commandId: schemas.common.CommandId.parse(NodeCrypto.randomUUID()),
          projectId: project.id,
        },
      }),
    ).rejects.toMatchObject({ reason: "project_not_empty" });
    const destination = await createProject(client, "Sample destination");
    const moved = await client.rpc.call("threads.moveWorkspace", {
      threadId: id,
      target: { type: "project", projectId: destination.id },
    });
    expect(moved).toEqual({ projectId: destination.id, cwd: destination.workspaceRoot });
    expect((await client.threads.projection(id)).thread.projectId).toBe(destination.id);

    const directory = await NodeFSP.mkdtemp(`${moved.cwd}/sample-`);
    await expect(
      client.rpc.call("threads.moveWorkspace", {
        threadId: id,
        target: { type: "directory", path: directory },
      }),
    ).resolves.toEqual({ projectId: destination.id, cwd: directory });
    expect((await client.threads.projection(id)).thread.worktreePath).toBe(directory);
    await client.threads.archive(id);
    await expect(client.shell.worktreeThreadIds(directory)).resolves.toContain(id);
    await expect(client.shell.worktreeThreadIds(moved.cwd)).resolves.toContain(id);
    await client.threads.unarchive(id);

    const scratch = await client.rpc.call("threads.moveWorkspace", {
      threadId: id,
      target: { type: "scratch" },
    });
    expect(scratch.projectId).not.toBe(destination.id);
    expect((await NodeFSP.stat(scratch.cwd)).isDirectory()).toBe(true);
    expect((await client.threads.projection(id)).thread.projectId).toBe(scratch.projectId);
  });

  it("repairs an idle thread's missing project directory", async () => {
    const { id, project } = await createThread(client, "Sample repair");
    const replacement = `${project.workspaceRoot}-moved`;
    await NodeFSP.rename(project.workspaceRoot, replacement);
    await expect(
      client.rpc.call("threads.moveWorkspace", {
        threadId: id,
        target: { type: "project-directory", path: replacement },
      }),
    ).resolves.toEqual({ projectId: project.id, cwd: replacement });
    expect(await client.projects.get(project.id)).toMatchObject({ workspaceRoot: replacement });
  });

  it("moves a thread through a limited link and adopts it on the destination", async () => {
    const source = await startPeerServer();
    try {
      const destination = await startPeerServer();
      try {
        const environmentId = (await destination.client.server.environment()).environmentId;
        expect((await source.client.server.environment()).capabilities.threadWorkspaceMoves).toBe(
          true,
        );
        expect((await destination.client.server.environment()).capabilities.threadImport).toBe(
          true,
        );
        const { credential } = await destination.client.auth.createPairingCredential({
          label: "Sample handoff",
          scopes: ["orchestration:read", "orchestration:operate"],
        });
        await source.client.peerLinks.link({
          url: destination.baseUrl,
          pairingCode: credential,
          access: "approval-required",
        });
        const { id, project } = await createThread(source.client, "Sample source");
        const { projectId } = await destination.client.projects.createNew({
          name: "Sample target",
        });
        await expect(
          source.client.rpc.call("threadHandoff.options", { threadId: id }),
        ).resolves.toMatchObject({
          options: [
            {
              environmentId,
              projectId: null,
              reason: expect.stringContaining("not a Git repository with a commit"),
            },
          ],
        });
        expect(
          await refusal(source.client.rpc.call("threadHandoff.cancel", { threadId: id })),
        ).toMatchObject({
          _tag: "ThreadHandoffError",
          reason: "refused",
        });
        const handoff = { threadId: id, environmentId, projectId };
        await expect(
          refusal(source.client.rpc.call("threadHandoff.start", handoff)),
        ).resolves.toMatchObject({
          _tag: "ThreadHandoffError",
          reason: "refused",
          message: expect.stringContaining("not a git checkout with a commit"),
        });

        const failed = (await source.client.threads.projection(id)).thread.handoff;
        if (
          !failed ||
          schemas.common.isUnknownVariant<"state">(failed) ||
          failed.state !== "failed"
        ) {
          throw new Error("Expected the stock server to record the failed move.");
        }
        expect(
          await refusal(
            source.client.rpc.call("threadHandoff.cancel", {
              threadId: id,
              handoffId: "sample-stale",
            }),
          ),
        ).toMatchObject({ _tag: "ThreadHandoffError", reason: "refused" });
        expect((await source.client.threads.projection(id)).thread.handoff).toEqual(failed);
        await expect(
          source.client.rpc.call("threadHandoff.cancel", {
            threadId: id,
            handoffId: failed.handoffId,
          }),
        ).resolves.toEqual({});
        expect((await source.client.threads.projection(id)).thread.handoff).toBeUndefined();

        const cwd = project.workspaceRoot;
        const git = gitWith(isolatedGit);
        git(cwd, "init", "--initial-branch=sample-handoff");
        git(cwd, "commit", "--allow-empty", "-m", "Sample base");
        const contents = "Sample untracked work\n";
        await NodeFSP.writeFile(NodePath.join(cwd, "sample.txt"), contents);
        const started = await source.client.rpc.call("threadHandoff.start", handoff);
        expect(started).toMatchObject({ environmentId });
        const departed = await waitFor(
          async () => {
            const handoff = (await source.client.threads.projection(id)).thread.handoff;
            if (!handoff || schemas.common.isUnknownVariant<"state">(handoff)) return undefined;
            return handoff.state === "departed" || handoff.state === "failed" ? handoff : undefined;
          },
          "the source handoff to finish",
          { timeoutMs: 30_000, intervalMs: 100 },
        );
        expect(
          departed.state,
          "lastError" in departed ? String(departed.lastError) : undefined,
        ).toBe("departed");
        if (departed.state !== "departed") throw new Error("The thread did not depart.");
        const importedId = departed.threadId;
        const imported = (await destination.client.threads.projection(importedId)).thread;
        expect(imported).toMatchObject({
          projectId,
          linkOrigin: { access: "approval-required" },
        });
        if (imported.worktreePath === null) throw new Error("Expected an imported worktree.");
        await expect(
          NodeFSP.readFile(NodePath.join(imported.worktreePath, "sample.txt"), "utf8"),
        ).resolves.toBe(contents);
        await expect(
          destination.client.rpc.call("threadHandoff.adopt", { threadId: importedId }),
        ).resolves.toEqual({});
        expect(
          (await destination.client.threads.projection(importedId)).thread.linkOrigin?.adopted,
        ).toBe(true);
      } finally {
        await destination.stop();
      }
    } finally {
      await source.stop();
    }
  }, 120_000);

  it("acknowledges the thread viewer's HTML preview theme", async () => {
    expect((await client.server.environment()).capabilities.htmlPreviewTheme).toBe(true);
    const { id } = await createThread(client, "Sample theme");
    await expect(
      firstItem(
        client.rpc.stream(
          "subscribeHtmlPreviewTheme",
          {
            threadId: id,
            theme: { appearance: "light", colors: { "--sample": "#fff" } },
          },
          { signal: AbortSignal.timeout(10_000) },
        ),
        (value) => value,
      ),
    ).resolves.toBe(true);
  });

  it("unloads the voice model or reports that speech is unavailable on this host", async () => {
    const speech = await client.routes.call("voice.status");
    if (speech.supported) {
      await expect(client.routes.call("voice.unloadModel")).resolves.toBeUndefined();
      expect(await client.routes.call("voice.status")).toMatchObject({
        modelLoadState: "unloaded",
      });
    } else {
      const unload = client.routes.call("voice.unloadModel");
      await expect(unload).rejects.toBeInstanceOf(T3HttpError);
      await expect(unload).rejects.toMatchObject({
        body: { reason: "speech_unavailable" },
      });
    }
  });
});
