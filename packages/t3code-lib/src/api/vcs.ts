// ---
// relationships:
//   implements: library
// ---
import type { RpcClient } from "../rpc/client.ts";
import type { RpcMethods } from "../rpc/registry.ts";
import type { RpcPayload, RpcSuccess } from "../rpc/spec.ts";
import { unwrapStreamItems, type DecodedStreamItem } from "./streamItems.ts";

/**
 * Repository references, worktrees and status. A failed Git command rejects
 * with a `T3RpcError` whose `GitCommandError` record can carry optional
 * `reason`: a growing set of Git failure tags such as `branch_already_exists`
 * or `ref_not_found`. Omission means the server did not recognise the cause;
 * an unknown reason string is preserved.
 *
 * With `reviewFileGroups`, call `review.getDiffPreview` with `files` and
 * `filesystem:read` to read patches for up to 32 files of one comparison.
 */
export class VcsApi {
  readonly rpc: RpcClient<RpcMethods>;

  constructor(rpc: RpcClient<RpcMethods>) {
    this.rpc = rpc;
  }

  /**
   * List repository references. The optional boolean `isAtRepositoryRoot`
   * reports whether `cwd` is the repository root. Omission does not mean false.
   * Each reference can include `upstreamRef`, an optional trimmed nonempty string
   * containing the full Git ref (for example `refs/remotes/origin/main`).
   * The field can be omitted; callers must handle omission.
   */
  listRefs(
    input: RpcPayload<RpcMethods, "vcs.listRefs">,
    signal?: AbortSignal,
  ): Promise<RpcSuccess<RpcMethods, "vcs.listRefs">> {
    return this.rpc.call("vcs.listRefs", input, signal);
  }

  /**
   * Refresh repository status. `workingTree.rootPath` is an optional nonempty
   * string containing the absolute worktree root on the server environment.
   * Each `workingTree.files[].path` is relative to that root. Paths preserve
   * whitespace; the root is omitted when the server cannot resolve it.
   * `localOnly` refreshes only the local state and does not contact the remote.
   */
  status(
    input: RpcPayload<RpcMethods, "vcs.refreshStatus"> & { omitResult?: false | undefined },
    signal?: AbortSignal,
  ): Promise<RpcSuccess<RpcMethods, "vcs.refreshStatus">> {
    return this.rpc.call("vcs.refreshStatus", input, signal);
  }

  /**
   * Create a worktree in the server's managed folder with `source-control:write`. Supply `path: null`.
   * With `createWorktreeAhead`, `ahead: true` prepares a checkout and waits for use or cleanup.
   * `startFromOrigin: true` on that request can fetch from the branch's upstream remote or origin.
   */
  createWorktree(
    input: RpcPayload<RpcMethods, "vcs.createWorktree">,
    signal?: AbortSignal,
  ): Promise<RpcSuccess<RpcMethods, "vcs.createWorktree">> {
    return this.rpc.call("vcs.createWorktree", input, signal);
  }

  /** Remove a worktree through the server. */
  removeWorktree(
    input: RpcPayload<RpcMethods, "vcs.removeWorktree">,
    signal?: AbortSignal,
  ): Promise<RpcSuccess<RpcMethods, "vcs.removeWorktree">> {
    return this.rpc.call("vcs.removeWorktree", input, signal);
  }

  /** Create a repository reference. */
  createRef(
    input: RpcPayload<RpcMethods, "vcs.createRef">,
    signal?: AbortSignal,
  ): Promise<RpcSuccess<RpcMethods, "vcs.createRef">> {
    return this.rpc.call("vcs.createRef", input, signal);
  }

  /** Switch the selected repository reference. */
  switchRef(
    input: RpcPayload<RpcMethods, "vcs.switchRef">,
    signal?: AbortSignal,
  ): Promise<RpcSuccess<RpcMethods, "vcs.switchRef">> {
    return this.rpc.call("vcs.switchRef", input, signal);
  }

  /**
   * Subscribe to repository status changes. Local status in snapshots and updates
   * carries the same optional `workingTree.rootPath` contract as `status`:
   * the absolute server-side root for relative file paths, omitted if unresolved.
   */
  watchStatus(
    input: RpcPayload<RpcMethods, "subscribeVcsStatus">,
    options?: { readonly signal?: AbortSignal },
  ): AsyncIterable<DecodedStreamItem<RpcSuccess<RpcMethods, "subscribeVcsStatus">>> {
    return unwrapStreamItems(this.rpc.stream("subscribeVcsStatus", input, options));
  }
}
