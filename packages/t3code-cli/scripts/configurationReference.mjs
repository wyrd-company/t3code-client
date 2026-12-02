// ---
// relationships:
//   implements: configuration
// ---
import * as NodeChildProcess from "node:child_process";
import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";
import { parse } from "yaml";

export async function syncConfigurationReference(repository, check) {
  const specDir = NodePath.join(repository, "docs/specifications");
  const raw = await NodeFSP.readFile(
    NodePath.join(specDir, "configuration.schema.v1.json"),
    "utf8",
  );
  const spec = parse(await NodeFSP.readFile(NodePath.join(specDir, "configuration.yml"), "utf8"));
  const schema = JSON.parse(raw);
  const page = `---
product: t3c
title: Credential settings
order: 4
relationships:
  references: configuration
---

<!-- Generated from the credential configuration specification. -->

# Credential settings

${spec.description.trim()}

| YAML setting | Environment | Flag | Values and defaults |
| --- | --- | --- | --- |
${rows(schema.properties).join("\n")}

Download the [credential configuration JSON Schema](assets/configuration.schema.v1.json).
`;
  const directory = NodePath.join(repository, "docs/user/t3c");
  const formatted = NodeChildProcess.execFileSync(
    "pnpm",
    ["exec", "vp", "fmt", "--stdin-filepath=docs/user/t3c/credential-settings.md"],
    { cwd: repository, input: page, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] },
  );
  for (const [path, expected] of [
    ["credential-settings.md", formatted],
    ["assets/configuration.schema.v1.json", raw],
  ]) {
    const file = NodePath.join(directory, path);
    if (check) {
      if ((await NodeFSP.readFile(file, "utf8")) !== expected) {
        throw new Error(`Generated configuration reference differs: ${path}. Run task docs.`);
      }
    } else await NodeFSP.writeFile(file, expected);
  }
}

function rows(fields, parent = []) {
  return Object.entries(fields).flatMap(([key, field]) => {
    const path = [...parent, key];
    if (field.properties) return rows(field.properties, path);
    const name = path.join("-");
    const env = [
      `T3C_${name.toUpperCase().replaceAll("-", "_")}`,
      ...(field["x-env-aliases"] ?? []),
    ];
    const choices = field.enum ? ` Values ${field.enum.map(code).join(", ")}.` : "";
    const fallback = field.default === undefined ? "" : ` Defaults to ${code(field.default)}.`;
    return [
      `| ${code(path.join("."))} | ${env.map(code).join(", ")} | ${field.writeOnly ? "—" : code(`--${name}`)} | ${field.description}${choices}${fallback} |`,
    ];
  });
}

function code(value) {
  return `\`${value}\``;
}
