// ---
// relationships:
//   verifies: library-facades
// ---
import * as NodeCrypto from "node:crypto";
import * as NodeFSP from "node:fs/promises";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import { WebSocket as WsWebSocket } from "ws";
import { describe, expect, it } from "vite-plus/test";
import { T3Client, T3RpcError, type ProjectId } from "../../src/index.ts";
import type { WebSocketConstructor } from "../../src/internal/websocket.ts";

const baseUrl = process.env["T3_LIVE_URL"];
const token = process.env["T3_LIVE_TOKEN"];

describe.skipIf(!baseUrl || !token)("live optional project file reads", () => {
  it("reads existing and absent optional files and retains required-file errors", async () => {
    const cwd = await NodeFSP.mkdtemp(NodePath.join(NodeOS.tmpdir(), "t3code-file-read-"));
    const client = T3Client.create({
      baseUrl: baseUrl ?? "",
      accessToken: token ?? "",
      webSocket: WsWebSocket as unknown as WebSocketConstructor,
    });
    try {
      await NodeFSP.writeFile(NodePath.join(cwd, "present.txt"), "sample");
      const present = await client.projects.files.read({
        cwd,
        relativePath: "present.txt",
        allowMissing: true,
      });
      expect(present).toMatchObject({
        relativePath: "present.txt",
        contents: "sample",
        byteLength: 6,
        truncated: false,
      });
      expect(present.exists).not.toBe(false);
      expect(
        await client.projects.files.read({ cwd, relativePath: "absent.txt", allowMissing: true }),
      ).toEqual({
        relativePath: "absent.txt",
        contents: "",
        byteLength: 0,
        truncated: false,
        exists: false,
      });
      for (const payload of [
        { cwd, relativePath: "absent.txt" },
        { cwd, relativePath: "absent.txt", allowMissing: false },
      ]) {
        await expect(client.projects.files.read(payload)).rejects.toBeInstanceOf(T3RpcError);
      }
    } finally {
      await client.close();
      await NodeFSP.rm(cwd, { recursive: true, force: true });
    }
  });

  it("round trips binary bytes and refuses a stale file write", async () => {
    const client = T3Client.create({
      baseUrl: baseUrl ?? "",
      accessToken: token ?? "",
      webSocket: WsWebSocket as unknown as WebSocketConstructor,
    });
    let cwd: string | undefined;
    let projectId: ProjectId | undefined;
    try {
      cwd = await NodeFSP.mkdtemp(
        NodePath.join((await client.server.getConfig()).cwd, "t3code-file-write-"),
      );
      const project = await client.projects.create({
        title: "Sample file writes",
        workspaceRoot: cwd,
      });
      projectId = project.id;
      expect((await client.server.environment()).capabilities.base64FileTransfer).toBe(true);
      const binary = { cwd, relativePath: "sample.bin", encoding: "base64" } as const;
      const bytes = Buffer.from([0x00, 0x80, 0xff, 0x0a]);
      await client.projects.files.write({ ...binary, contents: bytes.toString("base64") });
      expect(await NodeFSP.readFile(NodePath.join(cwd, binary.relativePath))).toEqual(bytes);
      const read = await client.projects.files.read(binary);
      expect(read).toMatchObject({ byteLength: bytes.length, truncated: false });
      expect(Buffer.from(read.contents, "base64")).toEqual(bytes);
      await expect(
        client.projects.files.read({ cwd, relativePath: binary.relativePath }),
      ).rejects.toMatchObject({ record: { _tag: "ProjectReadFileError", failure: "binary_file" } });

      const text = { cwd, relativePath: "notes.txt" };
      const textPath = NodePath.join(cwd, text.relativePath);
      await client.projects.files.write({ ...text, contents: "initial\n" });
      const previous = await client.projects.files.read(text);
      const digest = NodeCrypto.createHash("sha256")
        .update(previous.contents, "utf8")
        .digest("hex");
      const guarded = { ...text, ifRevisions: [`${previous.contents.length}:${digest}`] };
      await client.projects.files.write({ ...guarded, contents: "first edit\n" });
      await expect(
        client.projects.files.write({ ...guarded, contents: "stale edit\n" }),
      ).rejects.toMatchObject({
        record: { _tag: "ProjectWriteFileError", failure: "changed_on_disk" },
      });
      expect(await NodeFSP.readFile(textPath, "utf8")).toBe("first edit\n");
    } finally {
      try {
        if (projectId !== undefined) await client.projects.delete(projectId);
      } finally {
        await client.close();
        if (cwd !== undefined) await NodeFSP.rm(cwd, { recursive: true, force: true });
      }
    }
  });
});
