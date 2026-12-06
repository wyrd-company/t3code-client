import { expect, it } from "vite-plus/test";
import { rpcMethods } from "../../rpc/registry.ts";

it("validates all four workspace move targets and decodes the resulting project and directory", () => {
  const spec = rpcMethods["threads.moveWorkspace"];
  for (const target of [
    { type: "project", projectId: "project-1" },
    { type: "scratch" },
    { type: "directory", path: "/sample" },
    { type: "project-directory", path: "/sample" },
  ]) {
    const input = { threadId: "thread-1", target };
    expect(spec.payload.parse(input)).toEqual(input);
  }
  expect(
    spec.payload.safeParse({ threadId: "thread-1", target: { type: "project" } }).success,
  ).toBe(false);
  expect(spec.success.parse({ projectId: "project-1", cwd: "/sample" })).toEqual({
    projectId: "project-1",
    cwd: "/sample",
  });
  expect(spec.success.safeParse({ projectId: "project-1" }).success).toBe(false);
});
