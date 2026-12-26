// ---
// relationships:
//   implements: library
// ---
/**
 * ProjectsApi: projects as the shell snapshot sees them, idempotent `ensure`
 * keyed by the normalised workspace root, mutations through
 * `projects.mutate`, thin typed wrappers over the `projects.*` file RPCs,
 * and the server-side Scratch, new-project and thread-folder creators.
 */
import * as NodePath from "node:path";
import { callRoute } from "../http/client.ts";
import { httpRoutes } from "../http/registry.ts";
import type { RpcClient } from "../rpc/client.ts";
import type { RpcMethods } from "../rpc/registry.ts";
import type { ProjectId, ThreadId } from "../schemas/common.ts";
import type { ModelSelection } from "../schemas/orchestration/model.ts";
import type { OrchestrationProjectShell } from "../schemas/orchestration/shell.ts";
import type {
  ProjectSnapshot,
  Project,
  ProjectCreateFromThreadInput,
  ProjectCreateFromThreadResult,
  ProjectCreateNewInput,
  ProjectCreateNewResult,
  ProjectEnsureScratchResult,
  ProjectListEntriesInput,
  ProjectListEntriesResult,
  ProjectListIgnoredFilesInput,
  ProjectListIgnoredFilesResult,
  ProjectReadFileInput,
  ProjectReadFileResult,
  ProjectScript,
  ProjectSearchContentsInput,
  ProjectSearchContentsResult,
  ProjectSearchEntriesInput,
  ProjectSearchEntriesResult,
  ProjectAddedFolders,
  ProjectUpdatePayload,
  ProjectWriteFileInput,
  ProjectWriteFileResult,
} from "../schemas/projects.ts";
import type { HttpTransport } from "../transport/http.ts";
import { isMissingResourceError, type CommandDispatcher } from "./dispatch.ts";
import { loadShellSnapshot } from "./shell.ts";

export interface ProjectCreateInput {
  readonly projectId?: ProjectId;
  readonly title: string;
  readonly workspaceRoot: string;
  readonly createWorkspaceRootIfMissing?: boolean;
  readonly defaultModelSelection?: ModelSelection | null;
  readonly scripts?: ProjectScript[];
  /** Folders by absolute path besides the home folder. Older servers drop it. */
  readonly trackedFolders?: ProjectAddedFolders;
}

export interface ProjectEnsureInput {
  readonly workspaceRoot: string;
  readonly title: string;
  readonly createWorkspaceRootIfMissing?: boolean;
}

/**
 * `trackedFolders` replaces the whole list. `trackFolders` and `untrackFolders` change the list
 * as the server has it, so two clients' edits do not undo each other.
 */
export type ProjectMetaUpdate = ProjectUpdatePayload & {
  readonly trackFolders?: ProjectAddedFolders;
  readonly untrackFolders?: string[];
};

export interface ProjectFilesApi {
  /** List active project summaries from the shell snapshot. */
  /** List workspace entries. */
  list(input: ProjectListEntriesInput, signal?: AbortSignal): Promise<ProjectListEntriesResult>;
  /** List untracked files git ignores under `cwd`, without wholly ignored folders. */
  listIgnored(
    input: ProjectListIgnoredFilesInput,
    signal?: AbortSignal,
  ): Promise<ProjectListIgnoredFilesResult>;
  /** Read with `filesystem:read`. `allowMissing` reports absence. With `base64FileTransfer`, `encoding: "base64"` reads file bytes. */
  read(input: ProjectReadFileInput, signal?: AbortSignal): Promise<ProjectReadFileResult>;
  /**
   * Write a workspace file with `filesystem:write`. `encoding: "base64"` writes file bytes on servers
   * with `base64FileTransfer`. On stock 0.1.18, `ifRevisions` leaves a changed or deleted file as it is.
   */
  write(input: ProjectWriteFileInput, signal?: AbortSignal): Promise<ProjectWriteFileResult>;
  /** Search workspace entry names. */
  searchEntries(
    input: ProjectSearchEntriesInput,
    signal?: AbortSignal,
  ): Promise<ProjectSearchEntriesResult>;
  /** Search workspace file contents. */
  searchContents(
    input: ProjectSearchContentsInput,
    signal?: AbortSignal,
  ): Promise<ProjectSearchContentsResult>;
}

/** Absolute, no trailing separators: the key `ensure` and `findByWorkspaceRoot` compare on. */
export function normalizeWorkspaceRoot(workspaceRoot: string): string {
  const trimmed = workspaceRoot.trim().replace(/[\\/]+$/u, "");
  return NodePath.resolve(trimmed.length === 0 ? "/" : trimmed);
}

/**
 * Project discovery, creation, mutations and files.
 *
 * `projects.update(id, { pinned, archived })` sets or clears `pinnedAt` and
 * `archivedAt` on servers that advertise the `projectOrganization` environment
 * capability; older servers drop both fields. Archiving keeps threads and files,
 * and `projects.list` still returns an archived project with its `archivedAt`.
 *
 * Project repository identities can include `origin.remoteUrl`, an optional
 * trimmed nonempty string naming the checkout remote when its repository differs
 * from the canonical repository. Omission does not imply a missing remote.
 *
 * `projects.files.read({ cwd, relativePath, allowMissing: true })` returns
 * empty contents, zero byteLength, truncated false and `exists: false` for an
 * absent file. Omitted or false `allowMissing` retains the missing-file error.
 * The optional boolean result field `exists` can be omitted by the server;
 * omission does not mean that the file is absent.
 *
 * With `base64FileTransfer`, set `encoding: "base64"` to read or write
 * file bytes. Stock 0.1.18 accepts `ifRevisions` to keep a changed or deleted
 * file as it is, returning `changed_on_disk` when the write is refused.
 *
 * `projects.files.listIgnored({ cwd })` lists the untracked files git ignores
 * under `cwd`. Each entry has a nonempty `path` that preserves leading and trailing whitespace and a nonnegative integer `byteLength`.
 * The server leaves out wholly ignored folders and ignored
 * symbolic links, and caps the list; `truncated` is true when more files
 * matched than it returned. A directory outside a repository returns no files.
 * A malformed file entry is left out and the other entries remain. A missing or
 * non-directory `cwd` fails with `ProjectListEntriesError`.
 */
export class ProjectsApi {
  readonly files: ProjectFilesApi;

  readonly http: HttpTransport;
  readonly rpc: RpcClient<RpcMethods>;
  readonly dispatcher: CommandDispatcher;

  constructor(http: HttpTransport, rpc: RpcClient<RpcMethods>, dispatcher: CommandDispatcher) {
    this.http = http;
    this.rpc = rpc;
    this.dispatcher = dispatcher;
    this.files = {
      list: (input, signal) => rpc.call("projects.listEntries", input, signal),
      listIgnored: (input, signal) => rpc.call("projects.listIgnoredFiles", input, signal),
      read: (input, signal) => rpc.call("projects.readFile", input, signal),
      write: (input, signal) => rpc.call("projects.writeFile", input, signal),
      searchEntries: (input, signal) => rpc.call("projects.searchEntries", input, signal),
      searchContents: (input, signal) => rpc.call("projects.searchContents", input, signal),
    };
  }

  /** List active project summaries from the shell snapshot. */
  async list(signal?: AbortSignal): Promise<OrchestrationProjectShell[]> {
    return (await loadShellSnapshot(this.http, signal)).projects;
  }

  /** The full project records over `GET /api/projects`. */
  snapshot(signal?: AbortSignal): Promise<ProjectSnapshot> {
    return callRoute(this.http, httpRoutes["projects.snapshot"], undefined, { signal });
  }

  /** Find a project summary by id; return undefined when absent. */
  async get(
    projectId: ProjectId,
    signal?: AbortSignal,
  ): Promise<OrchestrationProjectShell | undefined> {
    return (await this.list(signal)).find((project) => project.id === projectId);
  }

  /** Find a project using its normalized absolute workspace root. */
  async findByWorkspaceRoot(
    workspaceRoot: string,
    signal?: AbortSignal,
  ): Promise<OrchestrationProjectShell | undefined> {
    const key = normalizeWorkspaceRoot(workspaceRoot);
    return (await this.list(signal)).find(
      (project) => normalizeWorkspaceRoot(project.workspaceRoot) === key,
    );
  }

  /** Create a project with a generated id unless the caller supplies one. */
  create(input: ProjectCreateInput, signal?: AbortSignal): Promise<Project> {
    return this.rpc.call(
      "projects.mutate",
      {
        type: "project.create",
        commandId: this.dispatcher.newCommandId(),
        projectId: input.projectId ?? this.dispatcher.newProjectId(),
        title: input.title,
        workspaceRoot: input.workspaceRoot,
        ...(input.createWorkspaceRootIfMissing === undefined
          ? {}
          : { createWorkspaceRootIfMissing: input.createWorkspaceRootIfMissing }),
        ...(input.defaultModelSelection === undefined
          ? {}
          : { defaultModelSelection: input.defaultModelSelection }),
        ...(input.scripts === undefined ? {} : { scripts: input.scripts }),
        ...(input.trackedFolders === undefined ? {} : { trackedFolders: input.trackedFolders }),
      },
      signal,
    );
  }

  /** Finds the project for `workspaceRoot` or creates it; renames it only when the title differs. */
  async ensure(
    input: ProjectEnsureInput,
    signal?: AbortSignal,
  ): Promise<OrchestrationProjectShell> {
    const existing = await this.findByWorkspaceRoot(input.workspaceRoot, signal);
    if (!existing) return this.create(input, signal);
    if (existing.title === input.title) return existing;
    return this.update(existing.id, { title: input.title }, signal);
  }

  /**
   * Finds or creates the environment's Scratch project, rooted at
   * `ServerConfig.scratchWorkspaceRoot`. Fails with
   * `OrchestrationDispatchCommandError` when the server offers no Scratch folder.
   */
  ensureScratch(signal?: AbortSignal): Promise<ProjectEnsureScratchResult> {
    return this.rpc.call("projects.ensureScratch", {}, signal);
  }

  /**
   * Creates a project from just a name: the server makes a folder under
   * `ServerConfig.newProjectsRoot` with a first commit, then the project.
   * `commitError` says why the commit failed; the project exists either way.
   */
  createNew(input: ProjectCreateNewInput, signal?: AbortSignal): Promise<ProjectCreateNewResult> {
    return this.rpc.call("projects.createNew", input, signal);
  }

  /**
   * Turns a No project thread's own folder into a project, in place, and moves every
   * thread working in that folder into it. Calling it again finishes a partial move.
   * Fails with `OrchestrationDispatchCommandError` when the thread has no own Scratch
   * folder or a thread to move still has work in progress. Servers advertise this with
   * the `threadProjectFromScratch` environment capability.
   */
  createFromThread(
    input: ProjectCreateFromThreadInput,
    signal?: AbortSignal,
  ): Promise<ProjectCreateFromThreadResult> {
    return this.rpc.call("projects.createFromThread", input, signal);
  }

  /** Update the selected project metadata. */
  update(projectId: ProjectId, patch: ProjectMetaUpdate, signal?: AbortSignal): Promise<Project> {
    return this.rpc.call(
      "projects.mutate",
      { ...patch, type: "project.update", commandId: this.dispatcher.newCommandId(), projectId },
      signal,
    );
  }

  /**
   * Delete the project and, with force, its threads. Requires orchestration:operate.
   * Resolves when the project is already gone.
   * Pass the confirmed thread IDs and their shell snapshot sequence together to
   * guard against deleting an unconfirmed thread that changed after the snapshot.
   */
  async delete(
    projectId: ProjectId,
    options: {
      readonly force?: boolean;
      readonly expectedThreadIds?: readonly ThreadId[];
      readonly snapshotSequence?: number;
    } = {},
    signal?: AbortSignal,
  ): Promise<void> {
    try {
      await this.rpc.call(
        "projects.mutate",
        {
          type: "project.delete",
          commandId: this.dispatcher.newCommandId(),
          projectId,
          ...(options.force === undefined ? {} : { force: options.force }),
          ...(options.expectedThreadIds === undefined
            ? {}
            : { expectedThreadIds: [...options.expectedThreadIds] }),
          ...(options.snapshotSequence === undefined
            ? {}
            : { snapshotSequence: options.snapshotSequence }),
        },
        signal,
      );
    } catch (error) {
      if (!isMissingResourceError(error)) throw error;
    }
  }
}
