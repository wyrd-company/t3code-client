// ---
// relationships:
//   verifies: tool-scope
// ---
import { execFileSync } from "node:child_process";
import { TARGET_T3_CODE_VERSION } from "@wyrd-company/t3code-lib";
import { expect, it } from "vite-plus/test";
import { serverBin } from "../../../t3code-lib/test/live/globalSetup.ts";
import stock from "../fixtures/stockCommands.json" with { type: "json" };

it("records the pinned stock CLI's complete public command tree", () => {
  const runStock = (...args: string[]) =>
    execFileSync(process.execPath, [serverBin(), ...args], { encoding: "utf8", timeout: 10_000 });
  expect(stock.reference).toContain(`t3code v${TARGET_T3_CODE_VERSION},`);
  expect(runStock("--version").trim()).toBe(`t3 v${TARGET_T3_CODE_VERSION}`);

  // Fish completions declare each public command with one predicate per ancestor.
  // Flag completions begin with a dash or declare a flag before -a.
  const commandDeclarations = /^complete -c t3 -n '(.*?)' -f -a '([a-z][\w-]*)' -d /gmu;
  const parentPredicate = /^__fish_seen_subcommand_from ([\w-]+)$/u;
  const paths = [...runStock("--completions", "fish").matchAll(commandDeclarations)].map(
    ([, condition, command]) => {
      const parents = condition
        ?.split("; and ")
        .flatMap((predicate) => parentPredicate.exec(predicate)?.[1] ?? []);
      return [...(parents ?? []), command].join(" ");
    },
  );
  expect(paths.sort()).toEqual(stock.commands);
});
