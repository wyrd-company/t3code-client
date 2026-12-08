import { z } from "zod";
import { IsoDateTime, ProjectId, TrimmedNonEmptyString } from "../common.ts";
import { RepositoryIdentity, ThreadEnvMode } from "../environment.ts";
import {
  ProjectFaviconPath,
  ProjectScript,
  ProjectTrackedFolders,
  ReceivedProjectIcon,
} from "../projects.ts";
import { ModelSelection } from "./model.ts";

/** Project summary shared by the shell and the application project APIs. */
export const OrchestrationProjectShell = z.looseObject({
  id: ProjectId,
  title: TrimmedNonEmptyString,
  /** Set once someone renames the project; a folder-default title can equal the repository name. */
  hasCustomTitle: z.boolean().optional(),
  workspaceRoot: TrimmedNonEmptyString,
  repositoryIdentity: RepositoryIdentity.nullable().optional(),
  defaultModelSelection: ModelSelection.nullable(),
  defaultThreadEnvMode: ThreadEnvMode.nullable().optional(),
  autoPull: z.boolean().optional(),
  faviconPath: ProjectFaviconPath.nullable().optional(),
  projectIcon: ReceivedProjectIcon.nullable().optional(),
  scripts: z.array(ProjectScript),
  /** Absent from older servers; that means a single-folder project. */
  trackedFolders: ProjectTrackedFolders.optional(),
  pinnedAt: IsoDateTime.nullable().optional(),
  archivedAt: IsoDateTime.nullable().optional(),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type OrchestrationProjectShell = z.infer<typeof OrchestrationProjectShell>;
