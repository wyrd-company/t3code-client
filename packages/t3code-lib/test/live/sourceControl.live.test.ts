// ---
// relationships:
//   verifies: library-wire
// ---
/**
 * The source control repository and sign-in methods on an owned stock server with
 * its own `HOME`. A local `glab` stub and a local bare repository play the forge.
 * The GitHub driver's calls name a host under `.invalid`, so no call reaches a forge.
 * No test finishes a sign-in, since that needs a forge's device flow.
 */
import * as NodeFS from "node:fs";
import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { schemas, type T3Client } from "../../src/index.ts";
import { hasLiveServer, refusal } from "./liveClient.ts";
import { createLocalForge, gitLabProjectCases, type LocalForge } from "./localForge.ts";
import { startScratchServer, withScopes, type PeerServer } from "./peerServer.ts";

const provider = "gitlab";
const noDriver = { provider: "example-forge", host: "forge.example.invalid" };
const github = { provider: "github", host: "github.invalid" };
const repository = "sample/repository";

describe.skipIf(!hasLiveServer)("source control methods with a local forge stub", () => {
  let root: string;
  let createCalls: string;
  let forge: LocalForge;
  let peer: PeerServer;
  let client: T3Client;

  const destination = (name: string) => NodePath.join(root, "clones", name);

  beforeAll(async () => {
    peer = await startScratchServer("t3code-lib-source-control-", async (home) => {
      root = home;
      createCalls = NodePath.join(root, "create-calls.log");
      const issue = JSON.stringify([
        {
          iid: 7,
          title: "Sample issue",
          web_url: "https://gitlab.invalid/sample/repository/-/issues/7",
          state: "opened",
          created_at: "2026-01-02T03:04:05.000Z",
          updated_at: "2026-01-02T03:04:05.000Z",
        },
      ]);
      forge = await createLocalForge(root, [
        `  "api projects/sample%2Frepository/issues?scope=all&per_page=2&iids[]=7&iids[]=8") echo '${issue}' ;;`,
        ...gitLabProjectCases(root, createCalls),
      ]);
      return { ...forge.environment, T3CODE_GITHUB_APP_CLIENT_ID: "" };
    });
    client = peer.client;
  });

  afterAll(() => peer?.stop());

  it("resolves a GitLab publication host and refuses a changed host before creating a repository", async () => {
    const target = { cwd: forge.cwd, provider };
    await withScopes(peer, ["orchestration:read"], async (reader) => {
      await expect(reader.rpc.call("sourceControl.publishHost", target)).resolves.toEqual({
        host: "gitlab.invalid",
      });
      await expect(
        reader.rpc.call("sourceControl.publishHost", { ...target, provider: "github" }),
      ).resolves.toEqual({ host: null });
    });
    const remotes = forge.git(forge.cwd, "remote", "-v");
    expect(
      await refusal(
        client.rpc.call("sourceControl.publishRepository", {
          ...target,
          repository: "sample/refused",
          visibility: "private",
          expectedHost: "other.invalid",
        }),
      ),
    ).toMatchObject({
      _tag: "SourceControlRepositoryError",
      operation: "publishRepository",
      detail: expect.stringContaining("GitLab destination could not be confirmed"),
    });
    expect(NodeFS.existsSync(createCalls)).toBe(false);
    expect(forge.git(forge.cwd, "remote", "-v")).toBe(remotes);
  });

  it("reads a GitLab issue summary batch and omits a missing key", async () => {
    const project = await client.projects.create({ title: "Sample", workspaceRoot: forge.cwd });
    await withScopes(peer, ["orchestration:read"], async (reader) => {
      await expect(
        reader.rpc.call("issues.summaries", {
          tracker: schemas.issues.IssueTrackerKind.parse("gitlab"),
          projectId: project.id,
          host: "gitlab.invalid",
          scope: repository,
          keys: ["7", "8"],
        }),
      ).resolves.toMatchObject([
        {
          key: "7",
          displayKey: "#7",
          host: "gitlab.invalid",
          scope: repository,
          title: "Sample issue",
        },
      ]);
    });
  });

  it("looks up a repository, and refuses one that the forge does not have", async () => {
    await expect(
      client.rpc.call("sourceControl.lookupRepository", { provider, repository }),
    ).resolves.toEqual({
      provider,
      nameWithOwner: repository,
      url: "https://gitlab.invalid/sample/repository",
      sshUrl: "git@gitlab.invalid:sample/repository.git",
    });
    expect(
      await refusal(
        client.rpc.call("sourceControl.lookupRepository", {
          provider,
          repository: "sample/absent",
        }),
      ),
    ).toMatchObject({
      _tag: "SourceControlRepositoryError",
      provider,
      operation: "lookupRepository",
    });
  });

  it("clones a repository by name and by URL", async () => {
    const byName = await client.rpc.call("sourceControl.cloneRepository", {
      provider,
      repository,
      destinationPath: destination("by-name"),
      protocol: "ssh",
    });
    expect(byName).toEqual({
      cwd: destination("by-name"),
      remoteUrl: "git@gitlab.invalid:sample/repository.git",
      repository: expect.objectContaining({ nameWithOwner: repository }),
    });
    expect(NodeFS.existsSync(NodePath.join(byName.cwd, "sample.txt"))).toBe(true);

    const byUrl = await client.rpc.call("sourceControl.cloneRepository", {
      remoteUrl: "git@gitlab.invalid:sample/repository.git",
      destinationPath: destination("by-url"),
    });
    expect(byUrl.repository).toBeNull();
    expect(NodeFS.existsSync(NodePath.join(byUrl.cwd, "sample.txt"))).toBe(true);
  });

  it("refuses a clone into a used folder, or with no source", async () => {
    expect(
      await refusal(
        client.rpc.call("sourceControl.cloneRepository", {
          remoteUrl: "git@gitlab.invalid:sample/repository.git",
          destinationPath: forge.cwd,
        }),
      ),
    ).toMatchObject({ _tag: "SourceControlRepositoryError", operation: "cloneRepository" });
    expect(
      await refusal(
        client.rpc.call("sourceControl.cloneRepository", {
          destinationPath: destination("no-source"),
        }),
      ),
    ).toMatchObject({ _tag: "SourceControlRepositoryError", operation: "cloneRepository" });
  });

  it("keeps a URL's credential out of a failed clone", async () => {
    const record = await refusal(
      client.rpc.call("sourceControl.cloneRepository", {
        remoteUrl: "https://sample:sample-password@gitlab.invalid/sample/repository.git",
        destinationPath: destination("with-password"),
      }),
    );
    expect(record).toMatchObject({ _tag: "SourceControlRepositoryError" });
    expect(JSON.stringify(record)).not.toContain("sample-password");
  });

  it("publishes a repository with commits", async () => {
    const cwd = NodePath.join(root, "to-publish");
    await NodeFSP.mkdir(cwd);
    forge.git(cwd, "init", "--initial-branch=main");
    await NodeFSP.writeFile(NodePath.join(cwd, "sample.txt"), "first\n");
    forge.git(cwd, "add", "sample.txt");
    forge.git(cwd, "commit", "-m", "Initial");
    const result = await client.rpc.call("sourceControl.publishRepository", {
      cwd,
      provider,
      repository: "sample/published",
      visibility: "private",
      remoteName: "forge",
      protocol: "ssh",
    });
    expect(result).toEqual({
      repository: expect.objectContaining({ nameWithOwner: "sample/published" }),
      remoteName: "forge",
      remoteUrl: "git@gitlab.invalid:sample/published.git",
      branch: "main",
      status: "pushed",
    });
    expect(NodeFS.readFileSync(createCalls, "utf8")).toContain("visibility=private");
    expect(forge.git(NodePath.join(root, "sample/published.git"), "rev-parse", "main")).toBe(
      forge.git(cwd, "rev-parse", "main"),
    );
  });

  it("publishes an empty repository as a remote only", async () => {
    const cwd = NodePath.join(root, "to-publish-empty");
    await NodeFSP.mkdir(cwd);
    forge.git(cwd, "init", "--initial-branch=main");
    await expect(
      client.rpc.call("sourceControl.publishRepository", {
        cwd,
        provider,
        repository: "sample/published-empty",
        visibility: "public",
      }),
    ).resolves.toMatchObject({ remoteName: "origin", status: "remote_added" });
    expect(forge.git(cwd, "remote", "get-url", "origin")).toBe(
      "git@gitlab.invalid:sample/published-empty.git",
    );
  });

  it("reads repository access with no forge sign-in", async () => {
    for (const forgeHost of [noDriver, github]) {
      const access = { ...forgeHost, repository };
      await expect(client.rpc.call("sourceControl.appAccess", access)).resolves.toEqual({
        status: "signed-out",
      });
      await expect(client.rpc.call("sourceControl.starred", access)).resolves.toBe(false);
    }
  });

  it("answers false to a star with no forge sign-in", async () => {
    for (const forgeHost of [noDriver, github]) {
      await expect(
        client.rpc.call("sourceControl.star", { ...forgeHost, repository }),
      ).resolves.toBe(false);
    }
  });

  it.each(["signInStart", "signInWait", "signInCancel"] as const)(
    "refuses %s for a provider with no driver",
    async (method) => {
      expect(await refusal(client.rpc.call(`sourceControl.${method}`, noDriver))).toMatchObject({
        _tag: "SourceControlSignInError",
        ...noDriver,
        reason: "unsupported",
      });
    },
  );

  it("refuses a GitHub sign-in on a server with no app, and has nothing to wait for", async () => {
    expect(await refusal(client.rpc.call("sourceControl.signInStart", github))).toMatchObject({
      _tag: "SourceControlSignInError",
      reason: "unsupported",
    });
    expect(await refusal(client.rpc.call("sourceControl.signInWait", github))).toMatchObject({
      _tag: "SourceControlSignInError",
      reason: "not-started",
    });
    await expect(client.rpc.call("sourceControl.signInCancel", github)).resolves.toBeUndefined();
  });

  it("holds each method to its scope", async () => {
    await withScopes(peer, ["orchestration:read"], async (reader) => {
      await expect(
        reader.rpc.call("sourceControl.lookupRepository", { provider, repository }),
      ).resolves.toMatchObject({ nameWithOwner: repository });
      await expect(reader.rpc.call("sourceControl.signInCancel", github)).rejects.toMatchObject({
        requiredScope: "settings:write",
      });
      await expect(
        reader.rpc.call("sourceControl.cloneRepository", {
          remoteUrl: "git@gitlab.invalid:sample/repository.git",
          destinationPath: destination("refused"),
        }),
      ).rejects.toMatchObject({ requiredScope: "source-control:write" });
      expect(NodeFS.existsSync(destination("refused"))).toBe(false);
      await expect(
        reader.rpc.call("sourceControl.star", { ...github, repository }),
      ).rejects.toMatchObject({ requiredScope: "source-control:write" });
    });
  });
});
