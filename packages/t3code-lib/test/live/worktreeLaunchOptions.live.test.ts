import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { connect, firstItem, hasLiveServer, modelSelection } from "./liveClient.ts";
import { gitWith, isolatedGit } from "./localForge.ts";

describe.skipIf(!hasLiveServer || !process.env["T3_LIVE_HOME"])(
  "stock worktree launch options",
  () => {
    it("resolves a base for a plain project and negotiates the project check stage", async () => {
      const client = connect();
      const { cwd } = await client.server.getConfig();
      const root = await NodeFSP.mkdtemp(NodePath.join(cwd, "sample-plain-project-"));
      const repository = NodePath.join(root, "sample-repository");
      const git = gitWith(isolatedGit);
      try {
        await NodeFSP.mkdir(repository);
        git(repository, "init", "--initial-branch=sample-base");
        await NodeFSP.writeFile(NodePath.join(repository, "sample.txt"), "Sample file\n");
        git(repository, "add", "sample.txt");
        git(repository, "commit", "-m", "Sample commit");
        const { id: projectId } = await client.projects.create({
          title: "Sample project",
          workspaceRoot: root,
        });
        try {
          const launched = await client.threads.launch({
            projectId,
            title: "Sample worktree",
            modelSelection,
            workspace: {
              type: "worktree",
              plainProjectBaseRef: "sample-base",
              branch: "sample-task",
              repositories: [{ path: repository }],
              discoveredOptional: true,
            },
          });
          const { threadId } = launched;
          const setup = (includeProjectCheck: boolean) =>
            firstItem(
              client.rpc.stream(
                "subscribeWorktreeSetup",
                { threadId, includeProjectCheck },
                {
                  signal: AbortSignal.timeout(15_000),
                },
              ),
              (value) => (value?.phase === "done" ? value : undefined),
            );
          const proved = await setup(true);
          expect(proved.baseRef).toBe("sample-base");
          expect(proved.stages[0]).toMatchObject({ id: "check-project", status: "done" });
          expect((await setup(false)).stages.map(({ id }) => id)).not.toContain("check-project");
          expect(proved.worktreePath).toBeTruthy();
          const worktreePath = proved.worktreePath!;
          await expect(
            NodeFSP.readFile(
              NodePath.join(worktreePath, "sample-repository", "sample.txt"),
              "utf8",
            ),
          ).resolves.toBe("Sample file\n");
        } finally {
          await client.projects.delete(projectId, { force: true });
        }
      } finally {
        await client.close();
        await NodeFSP.rm(root, { recursive: true, force: true, maxRetries: 3 });
      }
    }, 30_000);
  },
);
