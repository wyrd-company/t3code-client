// ---
// relationships:
//   verifies: command-line
// ---
import * as NodeChildProcess from "node:child_process";
import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";
import { promisify } from "node:util";
import { ProfileManager } from "@wyrd-company/t3code-lib";
import { expect, it } from "vite-plus/test";
import { workspaceMoveFixture } from "../../../t3code-lib/test/live/workspaceMoveFixture.ts";

const execFile = promisify(NodeChildProcess.execFile);

it("moves a thread with its history, reads effective tools and samples host pressure through a paired profile", async () => {
  const { server, source, destination, id, busy } = await workspaceMoveFixture();
  const { client } = server;
  try {
    const { cwd } = await client.server.getConfig();
    const profileHome = NodePath.join(cwd, "sample-cli-profiles");
    const manager = new ProfileManager({ configDir: profileHome });
    const read = await client.auth.createPairingCredential({
      label: "Sample reader",
      scopes: ["orchestration:read"],
    });
    const operate = await client.auth.createPairingCredential({
      label: "Sample mover",
      scopes: ["orchestration:read", "orchestration:operate"],
    });
    await manager.pair({ name: "reader", url: server.baseUrl }, read.credential);
    await manager.pair({ name: "mover", url: server.baseUrl }, operate.credential);
    const env = { ...process.env, T3C_CONFIG_HOME: profileHome, T3_SERVER_URL: "", T3_TOKEN: "" };
    const run = async (profile: string, args: string[], expected = 0) => {
      await manager.switch(profile);
      const result = await execFile(process.execPath, ["dist/cli.js", ...args, "--json"], {
        env,
        timeout: 45_000,
      }).then(
        ({ stdout }) => ({ code: 0, stdout }),
        (error: { code: number; stdout: string }) => ({ code: error.code, stdout: error.stdout }),
      );
      expect(result.code).toBe(expected);
      return JSON.parse(result.stdout);
    };
    expect(await run("reader", ["tools", "list", "--project", source.id])).toMatchObject({
      data: {
        mcpServers: [{ name: "sample", enabled: false }],
        skills: expect.arrayContaining([
          { name: "sample-skill", enabled: false, providers: ["claudeAgent"] },
        ]),
      },
    });
    expect(await run("reader", ["tools", "list", "--thread", id])).toMatchObject({
      data: {
        mcpServers: [{ name: "sample", enabled: true }],
        skills: expect.arrayContaining([
          { name: "sample-skill", enabled: true, providers: ["claudeAgent"] },
        ]),
      },
    });
    const command = (thread: string) => ["thread", "move", thread, "--project", destination.id];
    expect(await run("reader", command(id), 9)).toMatchObject({
      error: { code: "rpc_failed", message: expect.stringContaining("required scope missing") },
    });
    expect(await run("mover", command(busy), 1)).toMatchObject({ error: { code: "rpc_failed" } });
    expect((await client.threads.projection(busy)).thread.projectId).toBe(source.id);
    const history = (await client.threads.transcript(id)).items;
    expect(history).toContainEqual(
      expect.objectContaining({
        item: expect.objectContaining({ text: "Sample archived question" }),
      }),
    );
    expect(await run("mover", command(id))).toEqual({
      exitCode: 0,
      data: { threadId: id, projectId: destination.id, cwd: destination.workspaceRoot },
    });
    const directory = await NodeFSP.mkdtemp(
      NodePath.join(destination.workspaceRoot, "sample-dir-"),
    );
    expect(await run("mover", ["thread", "move", id, "--directory", directory])).toMatchObject({
      data: { threadId: id, projectId: destination.id, cwd: directory },
    });
    expect(
      await run("mover", ["thread", "move", id, "--directory", directory + "-absent"], 1),
    ).toMatchObject({ error: { code: "rpc_failed" } });
    expect((await client.threads.projection(id)).thread).toMatchObject({
      id,
      projectId: destination.id,
      worktreePath: directory,
    });
    expect((await client.threads.transcript(id)).items).toEqual(history);
    const pressure = await run("reader", ["server", "pressure"]);
    expect(pressure.exitCode).toBe(0);
    expect(Object.keys(pressure.data).sort()).toEqual(["cpu", "disk", "io", "memory"]);
    for (const level of Object.values(pressure.data))
      expect(["none", "elevated", "severe"]).toContain(level);
  } finally {
    await server.stop();
  }
});
