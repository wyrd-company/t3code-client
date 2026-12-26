// ---
// relationships:
//   implements: documentation
//   references: library-reference
// ---
import * as NodeFSP from "node:fs/promises";
import { parseDocument } from "yaml";

/** Only the References group inside Developers belongs to the generated library reference. */
export async function syncNavigation(path, pages, check = false) {
  const document = parseDocument(await NodeFSP.readFile(path, "utf8"));
  if (document.errors.length) throw new Error("Invalid docs/user/docs.yml.");
  const nav = document.getIn(["products", "t3c", "nav"])?.toJSON();
  if (!Array.isArray(nav)) throw new Error("Expected t3c navigation in docs/user/docs.yml.");
  const referenceGroup = {
    group: "References",
    pages: pages.map((page) => page.filename.replace(/\.md$/u, "")),
  };
  const indexes = nav.flatMap((entry, index) => (entry.section === "Developers" ? [index] : []));
  if (indexes.length > 1) throw new Error("Duplicate Developers navigation sections.");
  const index = indexes[0];
  if (index === undefined) {
    if (check) throw new Error("Regenerate Developers References navigation with task cli:docs.");
    document.addIn(["products", "t3c", "nav"], {
      section: "Developers",
      groups: [referenceGroup],
    });
    await NodeFSP.writeFile(
      path,
      document.toString({ lineWidth: 100, flowCollectionPadding: false }),
    );
    return;
  }
  const existingGroups = nav[index]?.groups;
  if (!Array.isArray(existingGroups))
    throw new Error("Expected groups in Developers navigation section.");
  const refIndexes = existingGroups.flatMap((entry, groupIndex) =>
    entry?.group === "References" ? [groupIndex] : [],
  );
  if (refIndexes.length > 1) throw new Error("Duplicate Developers References navigation groups.");
  const refIndex = refIndexes[0];
  if (
    refIndex !== undefined &&
    JSON.stringify(existingGroups[refIndex]) === JSON.stringify(referenceGroup)
  ) {
    return;
  }
  if (check) throw new Error("Regenerate Developers References navigation with task cli:docs.");
  if (refIndex === undefined) {
    document.addIn(["products", "t3c", "nav", index, "groups"], referenceGroup);
  } else {
    document.setIn(["products", "t3c", "nav", index, "groups", refIndex], referenceGroup);
  }
  await NodeFSP.writeFile(
    path,
    document.toString({ lineWidth: 100, flowCollectionPadding: false }),
  );
}
