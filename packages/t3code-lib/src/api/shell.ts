// ---
// relationships:
//   implements: library
// ---
/**
 * ShellApi: the lightweight cross-thread view (projects and thread shells,
 * active and archived) as a snapshot over HTTP or a resumable live stream
 * over RPC.
 */
import { T3InterruptedError, type T3DecodeError } from "../errors.ts";
import { callRoute } from "../http/client.ts";
import { httpRoutes } from "../http/registry.ts";
import type { RpcClient } from "../rpc/client.ts";
import type { RpcMethods } from "../rpc/registry.ts";
import type { ThreadId } from "../schemas/common.ts";
import type {
  OrchestrationV2ShellSnapshot,
  OrchestrationV2ArchivedShellSnapshot,
  OrchestrationV2ShellStreamItem,
} from "../schemas/orchestration/shell.ts";
import type {
  OrchestrationV2GetOlderSettledThreadsInput,
  OrchestrationV2OlderSettledThreadsPage,
  OrchestrationV2ThreadFamily,
} from "../schemas/orchestration/shellOmittedRows.ts";
import type { HttpTransport } from "../transport/http.ts";
import { isKnownVariant } from "./threadProjection.ts";
import { shouldResubscribe } from "./watchRetry.ts";

/**
 * A `snapshot` with `resolvedRepositoryIdentityRoots` is a metadata-only refresh: apply the
 * repository identities of its projects for those roots, and keep the threads already held.
 */
export type ShellWatchItem =
  | Exclude<OrchestrationV2ShellStreamItem, { unknown: true }>
  | { readonly kind: "decode-error"; readonly error: T3DecodeError }
  | { readonly kind: "reconnected"; readonly afterSequence: number };

/**
 * Rows a snapshot leaves out. Send `omitIdleSubagents` only to servers that advertise
 * `shellThreadFamilies`, and `omitOlderSettled` only to servers that advertise `shellOlderSettled`.
 */
export interface ShellOmitOptions {
  /** Read these rows with `threadFamily` and `worktreeThreadIds`. */
  readonly omitIdleSubagents?: boolean;
  /**
   * Counts pageable rows in `snapshot.olderSettled`. Read them with `olderSettledThreads`. Stock 0.1.18 can also omit settled workflow-step threads older than the cutoff that keeps the 25 newest settled threads, counting those steps for this cutoff. The count and page exclude workflow steps.
   */
  readonly omitOlderSettled?: boolean;
}

export interface ShellWatchOptions extends ShellOmitOptions {
  readonly afterSequence?: number;
  /** Event-log ID from the same snapshot or synchronization marker as `afterSequence`. */
  readonly eventLogId?: string;
  /**
   * With a cursor, a gap the server cannot replay answers one `snapshot-required` item, and the
   * subscription ends: read `snapshot()` and watch again from its sequence and event-log ID. Without it,
   * the server sends a socket snapshot instead.
   */
  readonly httpSnapshotFallback?: boolean;
  readonly signal?: AbortSignal;
}

export function loadShellSnapshot(
  http: HttpTransport,
  signal?: AbortSignal,
  options: ShellOmitOptions = {},
): Promise<OrchestrationV2ShellSnapshot> {
  const query = {
    ...(options.omitIdleSubagents === true ? { omitIdleSubagents: "1" as const } : {}),
    ...(options.omitOlderSettled === true ? { omitOlderSettled: "1" as const } : {}),
  };
  return callRoute(http, httpRoutes["orchestration.shellSnapshot"], { query }, { signal });
}

/**
 * Live and archived cross-thread snapshots. Thread shells carry optional
 * `latestRunStopRequested`: whether the latest run has an interruption request.
 * Optional `blockedOnThreadWait` reports whether the active run is blocked on
 * thread-wait work. Older servers can omit these fields. Reading them does not
 * request a stop or change wait behavior. Optional `lastErrorCode` is the current
 * provider failure code, or null when none applies; older servers can omit it.
 * A pending runtime request summary carries optional boolean `blocking`: false
 * for an async question the run can keep working past. Older servers can omit
 * it. Reading this metadata does not answer a request or change run behavior.
 * Linked pull request snapshot authors carry optional boolean `isBot` through
 * shell snapshots and updates. True, false, omission and unknown actor metadata
 * survive; malformed values fail decoding. This metadata does not grant permissions.
 * To request compact rows, use `orchestration.shellSnapshot` with `compactShell: "1"` and
 * `compactIds: "1"`. The library restores omitted defaults and interned IDs. On the typed
 * `orchestration.subscribeShell` stream, `acceptShellDeltas` enables `cursor` and `thread.patched`.
 * Merge patch fields into the cached row, and use the cursor to advance the replay position.
 */
export class ShellApi {
  readonly http: HttpTransport;
  readonly rpc: RpcClient<RpcMethods>;

  constructor(http: HttpTransport, rpc: RpcClient<RpcMethods>) {
    this.http = http;
    this.rpc = rpc;
  }

  /** Projects plus active and archived thread shells, over HTTP. */
  snapshot(
    signal?: AbortSignal,
    options?: ShellOmitOptions,
  ): Promise<OrchestrationV2ShellSnapshot> {
    return loadShellSnapshot(this.http, signal, options);
  }

  /** Archived thread shells and projects, over RPC. The server has no live archived stream. */
  archivedSnapshot(signal?: AbortSignal): Promise<OrchestrationV2ArchivedShellSnapshot> {
    return this.rpc.call("orchestration.getArchivedShellSnapshot", {}, signal);
  }

  /**
   * The active threads that share this thread's root, in any run state: the root, its forks and
   * their subagent trees. An unknown thread has an empty family.
   */
  threadFamily(threadId: ThreadId, signal?: AbortSignal): Promise<OrchestrationV2ThreadFamily> {
    return this.rpc.call("orchestration.getThreadFamily", { threadId }, signal);
  }

  /**
   * Threads on a worktree path, including subagent children a snapshot can leave out.
   * Stock T3 Code 0.1.14 includes archived threads. Older servers may omit them.
   */
  async worktreeThreadIds(worktreePath: string, signal?: AbortSignal): Promise<ThreadId[]> {
    const { threadIds } = await this.rpc.call(
      "orchestration.getWorktreeThreadIds",
      { worktreePath },
      signal,
    );
    return threadIds;
  }

  /** A page of older settled threads below the cursor; `limit: 0` fills only `counts`. */
  olderSettledThreads(
    input: OrchestrationV2GetOlderSettledThreadsInput,
    signal?: AbortSignal,
  ): Promise<OrchestrationV2OlderSettledThreadsPage> {
    return this.rpc.call("orchestration.getOlderSettledThreads", input, signal);
  }

  /**
   * Subscribes with `orchestration.subscribeShell`. After a dropped socket it resubscribes from the last cursor and yields `reconnected` first. The cursor moves on an authoritative snapshot, a sequenced update, or a `synchronized` marker with a verified `throughSequence`.
   *
   * Start from `afterSequence` to replay changes from a cursor. If the server cannot replay the gap, it sends a socket snapshot by default. With `httpSnapshotFallback`, it sends one `snapshot-required` item and ends the subscription. Read `snapshot()` and watch again with its `snapshotSequence` as `afterSequence` and its `eventLogId` when present.
   *
   * `omitIdleSubagents` and `omitOlderSettled` leave rows out as `snapshot` does. Abort with `signal` to end the watch quietly.
   */
  watch(options: ShellWatchOptions = {}): AsyncIterable<ShellWatchItem> {
    const rpc = this.rpc;
    return {
      async *[Symbol.asyncIterator]() {
        const { signal } = options;
        let afterSequence = options.afterSequence;
        let eventLogId = options.eventLogId;
        let resumed = false;
        for (;;) {
          if (signal?.aborted) return;
          let received = false;
          try {
            const payload = {
              requestCompletionMarker: true,
              ...(afterSequence === undefined
                ? {}
                : { afterSequence, ...(eventLogId === undefined ? {} : { eventLogId }) }),
              ...(afterSequence !== undefined && options.httpSnapshotFallback === true
                ? { httpSnapshotFallback: true as const }
                : {}),
              ...(options.omitIdleSubagents === undefined
                ? {}
                : { omitIdleSubagents: options.omitIdleSubagents }),
              ...(options.omitOlderSettled === undefined
                ? {}
                : { omitOlderSettled: options.omitOlderSettled }),
            };
            const stream = rpc.stream(
              "orchestration.subscribeShell",
              payload,
              signal === undefined ? {} : { signal },
            );
            for await (const item of stream) {
              if (!received && resumed) {
                yield { kind: "reconnected", afterSequence: afterSequence ?? 0 };
              }
              received = true;
              if (item.kind === "decode-error") {
                yield item;
                continue;
              }
              const value = item.value;
              if (!isKnownVariant(value)) continue;
              if (value.kind === "snapshot") {
                // A marked snapshot only refreshes project identities. Its rows and its sequence
                // are not authoritative, so it does not move the cursor past later deltas.
                if (value.resolvedRepositoryIdentityRoots === undefined) {
                  afterSequence = value.snapshot.snapshotSequence;
                  eventLogId = value.snapshot.eventLogId;
                }
              } else if (value.kind === "synchronized") {
                eventLogId = value.eventLogId ?? eventLogId;
                if (value.throughSequence !== undefined) {
                  afterSequence = Math.max(afterSequence ?? 0, value.throughSequence);
                }
              } else if (value.kind !== "snapshot-required") {
                if (afterSequence !== undefined && value.sequence <= afterSequence) continue;
                afterSequence = value.sequence;
              }
              yield value;
            }
            return;
          } catch (error) {
            if (signal?.aborted || error instanceof T3InterruptedError) return;
            if (shouldResubscribe(error, rpc.connection.state, received)) {
              resumed = true;
              continue;
            }
            throw error;
          }
        }
      },
    };
  }
}
