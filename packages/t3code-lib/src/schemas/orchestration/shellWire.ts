/** The client decoder for the opt-in v1 shell format in upstream orchestrationV2ShellWire.ts. */
import { z } from "zod";
import { isWireRecord, wireIdTable } from "./wireIdTable.ts";

type JsonObject = Record<string, unknown>;
const isObject = isWireRecord;
const LINEAGE_NULL_KEYS = ["parentThreadId", "relationshipToParent"];

const threadDefaults = {
  createdBy: "user",
  creationSource: "web",
  runtimeMode: "full-access",
  interactionMode: "default",
  branch: null,
  worktreePath: null,
  forkedFrom: null,
  activeProviderThreadId: null,
  latestRunId: null,
  latestRunRequestedAt: null,
  latestRunStartedAt: null,
  latestRunCompletedAt: null,
  latestRunStopRequested: false,
  latestRunBackgroundWake: false,
  latestRunQuiet: false,
  activeRunId: null,
  activityRunStartedAt: null,
  activityRunStatus: null,
  blockedOnThreadWait: false,
  status: "idle",
  lastError: null,
  lastErrorClass: null,
  lastErrorCode: null,
  usageLimitResetAt: null,
  pendingRuntimeRequest: null,
  pendingGuestMessageCount: 0,
  latestVisibleMessage: null,
  latestUserMessageAt: null,
  latestUserAuthoredMessageAt: null,
  hasActionableProposedPlan: false,
  pendingBackgroundTasks: [],
  providerInstanceHistory: [],
  goal: null,
  itemCount: 0,
  archivedAt: null,
  settledOverride: null,
  settledAt: null,
  unsettledAt: null,
  snoozedUntil: null,
  snoozedAt: null,
  limitRecovery: null,
  pinnedAt: null,
  autoSettleDisabledAt: null,
  pinOrderKey: null,
  lastVisitedAt: null,
  opens: null,
  titleRegeneration: null,
  lastTitleRegeneration: null,
  deletedAt: null,
};

function applyDefaults(row: JsonObject, defaults: JsonObject): void {
  for (const [key, value] of Object.entries(defaults)) {
    if (!Object.hasOwn(row, key)) row[key] = Array.isArray(value) ? [] : value;
  }
}

function expandThreadShell(row: JsonObject): void {
  applyDefaults(row, threadDefaults);
  if (
    !("providerInstanceId" in row) &&
    isObject(row["modelSelection"]) &&
    typeof row["modelSelection"]["instanceId"] === "string"
  ) {
    row["providerInstanceId"] = row["modelSelection"]["instanceId"];
  }
  if (!("visibleItemCount" in row) && typeof row["itemCount"] === "number") {
    row["visibleItemCount"] = row["itemCount"];
  }
  if (!("updatedAt" in row)) {
    const baseline = typeof row["settledAt"] === "string" ? row["settledAt"] : row["createdAt"];
    if (typeof baseline === "string") row["updatedAt"] = baseline;
  }
  if (!("lineage" in row)) {
    if (typeof row["id"] === "string") {
      row["lineage"] = {
        parentThreadId: null,
        relationshipToParent: null,
        rootThreadId: row["id"],
      };
    }
  } else if (isObject(row["lineage"])) {
    for (const key of LINEAGE_NULL_KEYS) {
      if (!(key in row["lineage"])) row["lineage"][key] = null;
    }
    if (!("rootThreadId" in row["lineage"]) && typeof row["id"] === "string") {
      row["lineage"]["rootThreadId"] = row["id"];
    }
  }
}

function expandProjectShell(row: JsonObject): void {
  applyDefaults(row, { defaultModelSelection: null, scripts: [] });
  if (!("updatedAt" in row) && typeof row["createdAt"] === "string") {
    row["updatedAt"] = row["createdAt"];
  }
}

const PROJECT_INTERN_KEYS = ["id", "workspaceRoot"];
const THREAD_INTERN_KEYS = [
  "id",
  "projectId",
  "providerInstanceId",
  "branch",
  "worktreePath",
  "activeProviderThreadId",
  "latestRunId",
  "activeRunId",
];

function expandSnapshotStrings(
  container: JsonObject,
  ids: readonly string[],
  invalid: () => void,
): void {
  const resolve = (value: unknown): unknown => {
    if (typeof value !== "number") return value;
    const resolved = ids[value];
    if (resolved === undefined) invalid();
    return resolved;
  };
  const expandModelSelection = (selection: unknown) => {
    if (!isObject(selection)) return;
    if ("instanceId" in selection) selection["instanceId"] = resolve(selection["instanceId"]);
    if ("model" in selection) selection["model"] = resolve(selection["model"]);
  };
  const expandProject = (project: JsonObject) => {
    for (const key of PROJECT_INTERN_KEYS) {
      if (key in project) project[key] = resolve(project[key]);
    }
    expandModelSelection(project["defaultModelSelection"]);
  };
  const expandThread = (thread: JsonObject) => {
    for (const key of THREAD_INTERN_KEYS) {
      if (key in thread) thread[key] = resolve(thread[key]);
    }
    expandModelSelection(thread["modelSelection"]);
    if (isObject(thread["lineage"])) {
      if ("parentThreadId" in thread["lineage"]) {
        thread["lineage"]["parentThreadId"] = resolve(thread["lineage"]["parentThreadId"]);
      }
      if ("rootThreadId" in thread["lineage"]) {
        thread["lineage"]["rootThreadId"] = resolve(thread["lineage"]["rootThreadId"]);
      }
    }
    if (Array.isArray(thread["providerInstanceHistory"])) {
      for (let i = 0; i < thread["providerInstanceHistory"].length; i++) {
        thread["providerInstanceHistory"][i] = resolve(thread["providerInstanceHistory"][i]);
      }
    }
  };
  const expandCounts = (entries: unknown) => {
    if (!Array.isArray(entries)) return;
    for (const entry of entries) {
      if (isObject(entry) && "projectId" in entry) entry["projectId"] = resolve(entry["projectId"]);
    }
  };

  if (Array.isArray(container["projects"])) {
    for (const project of container["projects"]) if (isObject(project)) expandProject(project);
  }
  if (Array.isArray(container["threads"])) {
    for (const thread of container["threads"]) if (isObject(thread)) expandThread(thread);
  }
  if (Array.isArray(container["archivedThreads"])) {
    for (const thread of container["archivedThreads"]) if (isObject(thread)) expandThread(thread);
  }
  if (isObject(container["olderSettled"])) {
    expandCounts(container["olderSettled"]["counts"]);
  }
  expandCounts(container["counts"]);
}

const shellArrays = ["projects", "threads", "archivedThreads"] as const;

export const CompactShellOptions = {
  compactShell: z.boolean().optional(),
  compactIds: z.boolean().optional(),
};

type ShellTarget =
  | { kind: "snapshot"; key?: "snapshot"; arrays: readonly string[] }
  | { kind: "thread"; key: "thread" }
  | { kind: "project"; key: "project" };

const streamTargets: Readonly<Record<string, ShellTarget>> = {
  snapshot: { kind: "snapshot", key: "snapshot", arrays: shellArrays },
  "thread.updated": { kind: "thread", key: "thread" },
  "project.updated": { kind: "project", key: "project" },
};

export function withShellWire<S extends z.ZodType>(
  schema: S,
  arrays: readonly string[] | "stream" = shellArrays,
) {
  return z.preprocess((raw, context) => {
    if (!isObject(raw)) return raw;
    const target: ShellTarget | undefined =
      arrays === "stream"
        ? typeof raw["kind"] === "string" && Object.hasOwn(streamTargets, raw["kind"])
          ? streamTargets[raw["kind"]]
          : undefined
        : { kind: "snapshot", arrays };
    if (
      target === undefined ||
      (!Object.hasOwn(raw, "ids") && !Object.hasOwn(raw, "compactShell"))
    ) {
      return raw;
    }
    const invalid = () =>
      context.addIssue({ code: "custom", message: "Invalid compact shell frame." });
    const ids =
      target["kind"] === "snapshot" ? wireIdTable(raw["ids"], z.string(), invalid) : undefined;
    if (raw["compactShell"] !== undefined && raw["compactShell"] !== true) invalid();
    const decoded = structuredClone(raw);
    delete decoded["ids"];
    delete decoded["compactShell"];
    const row = target.key === undefined ? decoded : decoded[target.key];
    if (!isObject(row)) return decoded;
    if (target["kind"] === "snapshot") {
      if (ids !== undefined) expandSnapshotStrings(row, ids, invalid);
      if (raw["compactShell"] === true) {
        for (const key of target.arrays) {
          if (!Object.hasOwn(row, key)) row[key] = [];
        }
        for (const key of shellArrays) {
          const rows = row[key];
          if (Array.isArray(rows)) {
            for (const entry of rows) {
              if (isObject(entry))
                (key === "projects" ? expandProjectShell : expandThreadShell)(entry);
            }
          }
        }
      }
    } else if (raw["compactShell"] === true) {
      (target["kind"] === "thread" ? expandThreadShell : expandProjectShell)(row);
    }
    return decoded;
  }, schema);
}
