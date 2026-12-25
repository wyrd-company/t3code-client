// ---
// relationships:
//   verifies: documentation, releasing, tool-branding
// ---
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import { parse } from "yaml";
import { expect, it } from "vite-plus/test";

const repository = NodePath.resolve(import.meta.dirname, "../..");
const user = NodePath.join(repository, "docs/user");
// The foundation job runs before package builds. Read literal tool declarations
// without loading handlers or workspace package exports.
const toolDirectory = NodePath.join(repository, "packages/t3code-mcp/src/tools");
const toolNames = NodeFS.readdirSync(toolDirectory)
  .filter((name) => name.endsWith(".ts"))
  .flatMap((name) =>
    [
      ...NodeFS.readFileSync(NodePath.join(toolDirectory, name), "utf8").matchAll(
        /\bdefineTool\(\s*["']([^"']+)["']/gu,
      ),
    ].map(([, name]) => name!),
  );

const read = (path: string) => NodeFS.readFileSync(NodePath.join(user, path), "utf8");
const config = parse(
  NodeFS.readFileSync(NodePath.join(repository, ".intentional/config.yml"), "utf8"),
) as {
  "release-units": Record<
    string,
    { path: string; projections: { adapter: string; file: string; pointer?: string }[] }
  >;
};
const changelogs = Object.entries(config["release-units"])
  .filter(([unit]) => unit.endsWith("-docs"))
  .map(([, unit]) =>
    NodePath.relative(user, NodePath.resolve(repository, unit.path, "CHANGELOG.md")),
  );
const markdownPages = (files: string[]) =>
  files.filter((name) => name.endsWith(".md") && !changelogs.includes(name));
const published = markdownPages(NodeFS.readdirSync(user, { recursive: true }).map(String));

type Product = {
  version: string;
  "docs-version": string;
  "release-unit": string;
  logo: string;
  "logo-dark"?: string;
  favicon: string;
  "social-image"?: string;
  media: { src: string }[];
  nav: { section: string; groups: { group: string; pages: string[] }[] }[];
  kinds: {
    kind: string;
    ref?: string;
    tools?: { name: string; description: string; effect: string }[];
  }[];
};
const manifest = parse(read("docs.yml")) as { assets: string[]; products: Record<string, Product> };
const front = (name: string) =>
  parse(read(name).match(/^---\n([\s\S]*?)\n---/u)![1]!) as {
    title: string;
    product: string;
    order: number;
  };

function extractPageTargets(markdown: string): string[] {
  const targets: string[] = [];
  let fence: string | undefined;
  for (const rawLine of markdown.split(/\r?\n/u)) {
    const marker = rawLine.match(/^\s{0,3}(`{3,}|~{3,})/u)?.[1];
    if (marker !== undefined && (fence === undefined || marker.startsWith(fence))) {
      fence = fence === undefined ? marker : undefined;
      continue;
    }
    if (fence !== undefined) continue;
    const line = rawLine.replace(/`[^`]*`/gu, "");
    const refDef = line.match(/^\s{0,3}\[[^\]]+\]:\s*<?([^\s>]+)>?/u);
    if (refDef?.[1]) targets.push(refDef[1]);
    for (const match of line.matchAll(/!?\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+[^)]*)?\)/gu)) {
      if (match[1]) targets.push(match[1]);
    }
    for (const match of line.matchAll(/\s(?:src|href)\s*=\s*["']([^"']+)["']/giu)) {
      if (match[1]) targets.push(match[1]);
    }
    for (const match of line.matchAll(/<(https?:\/\/[^>\s]+)>/giu)) {
      if (match[1]) targets.push(match[1]);
    }
    // Strip already-captured inline links, HTML attributes, and autolinks before scanning bare URLs.
    const remainder = line
      .replace(/!?\[[^\]]*\]\(\s*<?[^)\s>]+>?(?:\s+[^)]*)?\)/gu, " ")
      .replace(/\s(?:src|href)\s*=\s*["'][^"']+["']/giu, " ")
      .replace(/<https?:\/\/[^>\s]+>/giu, " ");
    for (const match of remainder.matchAll(/(?:^|[\s(])(https?:\/\/[^\s<>)\]]+)/giu)) {
      if (match[1]) targets.push(match[1].replace(/[.,;:]+$/u, ""));
    }
  }
  return targets;
}

it("treats each configured docs changelog as release data, not a page", () => {
  expect(
    markdownPages([...changelogs, "t3c/getting-started.md", "t3mcp/getting-started.md"]),
  ).toEqual(["t3c/getting-started.md", "t3mcp/getting-started.md"]);
});

it("lists every published page exactly once within its product navigation", () => {
  for (const [key, product] of Object.entries(manifest.products)) {
    const pages = published.filter((name) => front(name).product === key);
    for (const name of pages) {
      expect(front(name).title, name).toBeTruthy();
      expect(Number.isInteger(front(name).order), name).toBe(true);
      expect(name.startsWith(`${key}/`), name).toBe(true);
    }
    const slugs = product.nav.flatMap((section) => section.groups.flatMap((group) => group.pages));
    expect(slugs.sort()).toEqual(pages.map((name) => NodePath.basename(name, ".md")).sort());
    expect(new Set(slugs).size).toBe(slugs.length);
  }
  for (const name of published) expect(manifest.products).toHaveProperty(front(name).product);
});

it("organizes navigation by audience and kind with all four reader needs", () => {
  const validKinds = ["Tutorials", "How-to guides", "Explanation", "References"];
  expect(manifest.products["t3c"]!.nav.map((s) => s.section)).toEqual(["Users", "Developers"]);
  expect(manifest.products["t3mcp"]!.nav.map((s) => s.section)).toEqual(["Users"]);
  for (const [key, product] of Object.entries(manifest.products)) {
    for (const section of product.nav) {
      const groupNames = section.groups.map((group) => group.group);
      expect(groupNames, `${key}/${section.section}`).toEqual(validKinds);
      for (const group of section.groups) {
        expect(group.pages.length, `${key}/${section.section}/${group.group}`).toBeGreaterThan(0);
      }
    }
  }
});

it("places the generated library reference in the Developers References group", () => {
  const nav = manifest.products["t3c"]!.nav;
  const developers = nav.find((section) => section.section === "Developers")!;
  const references = developers.groups.find((group) => group.group === "References")!;
  const pages = references.pages;
  expect(pages).toContain("library-reference");
  expect(pages.length).toBeGreaterThan(1);
  expect(pages.every((slug) => slug.startsWith("library-"))).toBe(true);
  expect(
    nav
      .flatMap((section) =>
        section.groups.filter(
          (group) => !(section.section === "Developers" && group.group === "References"),
        ),
      )
      .flatMap((group) => group.pages)
      .some((slug) => slug.startsWith("library-")),
  ).toBe(false);
  for (const slug of pages) expect(read(`t3c/${slug}.md`)).toContain("Generated by task cli:docs");
});

it("keeps published pages free of design-doc, source-tree and same-product site URLs", () => {
  const forbiddenRepoPaths =
    /^https:\/\/(?:github\.com\/wyrd-company\/t3code-client\/(?:blob|tree)\/[^/]+|raw\.githubusercontent\.com\/wyrd-company\/t3code-client\/[^/]+)\/(?:docs\/(?:specifications|technical-designs|decisions|profiles\.md|api\.md)|scripts\/|packages\/)/iu;
  for (const name of published) {
    const product = front(name).product;
    const base = NodePath.join(user, product);
    const sameProductPrefix = `https://wyrd.foo/docs/${product}/`;
    for (const href of extractPageTargets(read(name))) {
      expect(forbiddenRepoPaths.test(href), `${name}: forbidden repo link ${href}`).toBe(false);
      expect(href.startsWith(sameProductPrefix), `${name}: same-product absolute URL ${href}`).toBe(
        false,
      );
      if (/^(?:[a-z][a-z\d+.-]*:|\/\/|#)/iu.test(href)) continue;
      const [rawTarget, anchor] = href.split("#");
      const target = NodePath.resolve(NodePath.dirname(NodePath.join(user, name)), rawTarget!);
      expect(NodePath.relative(base, target).startsWith(".."), `${name}: ${href}`).toBe(false);
      expect(NodeFS.existsSync(target), `${name}: ${href}`).toBe(true);
      if (anchor && target.endsWith(".md")) {
        const body = NodeFS.readFileSync(target, "utf8");
        const headings = [...body.matchAll(/^#+ (.+)$/gmu)].map(([, title]) =>
          title!
            .toLowerCase()
            .replace(/[^\w -]/gu, "")
            .replace(/ /gu, "-"),
        );
        const explicit = [...body.matchAll(/<a (?:name|id)="([^"]+)"/gu)].map(([, id]) => id);
        expect([...headings, ...explicit], `${name}: ${href}`).toContain(
          decodeURIComponent(anchor),
        );
      }
    }
  }
});

it("enforces exact per-listed-asset usage by an owning product field or owning-product page", () => {
  expect(new Set(manifest.assets).size).toBe(manifest.assets.length);
  const productFieldAssets = new Set<string>();
  for (const [key, product] of Object.entries(manifest.products)) {
    const fields = [
      product.logo,
      product["logo-dark"],
      product.favicon,
      product["social-image"],
      ...product.media.map((item) => item.src),
    ].filter((value): value is string => value !== undefined);
    for (const asset of fields) {
      const full = `${key}/${asset}`;
      expect(manifest.assets, `${key} product field ${asset}`).toContain(full);
      productFieldAssets.add(full);
    }
  }

  const linkedAssetsByProduct = new Map<string, Set<string>>();
  for (const name of published) {
    const product = front(name).product;
    const pageDir = NodePath.dirname(NodePath.join(user, name));
    const bucket = linkedAssetsByProduct.get(product) ?? new Set<string>();
    linkedAssetsByProduct.set(product, bucket);
    for (const href of extractPageTargets(read(name))) {
      if (/^(?:[a-z][a-z\d+.-]*:|\/\/|#)/iu.test(href)) continue;
      const target = NodePath.resolve(pageDir, href.split("#")[0]!);
      if (target.endsWith(".md")) continue;
      const relFromUser = NodePath.relative(user, target).split(NodePath.sep).join("/");
      expect(manifest.assets, `${name} links unlisted asset ${relFromUser}`).toContain(relFromUser);
      bucket.add(relFromUser);
    }
  }

  for (const assetPath of manifest.assets) {
    expect(NodeFS.existsSync(NodePath.join(user, assetPath)), assetPath).toBe(true);
    const owner = assetPath.split("/")[0]!;
    expect(manifest.products, `asset outside product folder: ${assetPath}`).toHaveProperty(owner);
    const usedByField = productFieldAssets.has(assetPath);
    const usedByPage = linkedAssetsByProduct.get(owner)?.has(assetPath) ?? false;
    expect(
      usedByField || usedByPage,
      `listed asset ${assetPath} is neither named by a ${owner} product field nor linked from a ${owner} page`,
    ).toBe(true);
  }
});

it("registers valid SVG marks, GIF recordings, PNG captures, definitions and examples", () => {
  for (const [key, product] of Object.entries(manifest.products)) {
    const icon = read(`${key}/${product.logo}`);
    expect(icon).toContain('viewBox="0 0 512 512"');
    expect(icon).toContain(`<title id="title">${key}</title>`);
    expect(icon).not.toMatch(/<(?:script|image|foreignObject|text)\b/iu);
    expect(icon).not.toMatch(/(?:href|src)=/iu);
  }
  expect(read("t3mcp/assets/logo.svg")).toContain("MIT License");
  for (const assetPath of manifest.assets) {
    const bytes = NodeFS.readFileSync(NodePath.join(user, assetPath));
    if (assetPath.endsWith(".gif")) expect(bytes.subarray(0, 3).toString(), assetPath).toBe("GIF");
    if (assetPath.endsWith(".png"))
      expect(bytes.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])), assetPath).toBe(
        true,
      );
  }
  expect(read("t3c/assets/command-line.cli.json")).toBe(
    NodeFS.readFileSync(
      NodePath.join(repository, "docs/specifications/command-line.cli.json"),
      "utf8",
    ),
  );
  expect(read("t3c/assets/configuration.schema.v1.json")).toBe(
    NodeFS.readFileSync(
      NodePath.join(repository, "docs/specifications/configuration.schema.v1.json"),
      "utf8",
    ),
  );
  const mcpExample = JSON.parse(read("t3mcp/examples/mcp-config.json")) as {
    mcpServers: { t3mcp: { command: string; args: string[] } };
  };
  expect(mcpExample).toEqual({
    mcpServers: {
      t3mcp: {
        command: "npx",
        args: ["-y", "@wyrd-company/t3code-mcp", "--profile", "sample"],
      },
    },
  });
  const tmpDir = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "t3c-example-check-"));
  try {
    const tsconfigPath = NodePath.join(tmpDir, "tsconfig.json");
    NodeFS.writeFileSync(
      tsconfigPath,
      JSON.stringify({
        extends: NodePath.join(repository, "packages/t3code-lib/tsconfig.json"),
        compilerOptions: {
          noEmit: true,
          allowJs: true,
          checkJs: true,
          noPropertyAccessFromIndexSignature: false,
          typeRoots: [
            NodePath.join(repository, "node_modules/@types"),
            NodePath.join(repository, "packages/t3code-lib/node_modules/@types"),
          ],
          paths: {
            "@wyrd-company/t3code-lib": [
              NodePath.join(repository, "packages/t3code-lib/src/index.ts"),
            ],
          },
        },
        include: [],
        files: [NodePath.join(user, "t3c/examples/library-quickstart.mjs")],
      }),
    );
    const typeCheck = NodeChildProcess.spawnSync("pnpm", ["exec", "tsc", "-p", tsconfigPath], {
      cwd: repository,
      encoding: "utf8",
    });
    expect(typeCheck.status, `${typeCheck.stdout}\n${typeCheck.stderr}`).toBe(0);
  } finally {
    NodeFS.rmSync(tmpDir, { recursive: true, force: true });
  }
}, 45_000);

it("keeps generated CLI, config and MCP references free of raw HTML placeholders and unescaped flags", () => {
  for (const page of ["t3c/commands.md", "t3c/credential-settings.md", "t3mcp/tools.md"]) {
    let fence: string | undefined;
    const body = read(page).replace(/^---\n[\s\S]*?\n---\n/u, "");
    for (const [index, rawLine] of body.split(/\r?\n/u).entries()) {
      const marker = rawLine.match(/^\s{0,3}(`{3,}|~{3,})/u)?.[1];
      if (marker !== undefined && (fence === undefined || marker.startsWith(fence))) {
        fence = fence === undefined ? marker : undefined;
        continue;
      }
      if (fence !== undefined) continue;
      const line = rawLine.replace(/<!--[\s\S]*?-->/gu, "").replace(/`[^`]*`/gu, "");
      const rawPlaceholder = line.match(/<[A-Za-z][^>\n]*>/u);
      expect(rawPlaceholder, `${page}:${index + 1} raw HTML placeholder in: ${rawLine}`).toBeNull();
      if (page === "t3c/commands.md") {
        const bareFlag = line.match(/(?<![A-Za-z0-9_-])--[a-z][a-z0-9-]*/u);
        expect(bareFlag, `${page}:${index + 1} bare --flag in: ${rawLine}`).toBeNull();
      }
    }
  }
});

it("follows the canonical specification-definition layout in docs/specifications", () => {
  const specDir = NodePath.join(repository, "docs/specifications");
  const entries = NodeFS.readdirSync(specDir, { withFileTypes: true });
  const designSlugs = new Set(
    entries
      .filter((entry) => entry.isFile() && /^[^.]+\.yml$/u.test(entry.name))
      .map((entry) => entry.name.slice(0, -4)),
  );
  expect([...designSlugs].sort()).toEqual(["command-line", "configuration"]);
  for (const entry of entries) {
    expect(entry.name).not.toMatch(/\.(?:example|invalid-examples)\./u);
    if (entry.isFile() && /^[^.]+\.yml$/u.test(entry.name)) continue;
    const slug = entry.name.split(".")[0]!;
    expect(designSlugs.has(slug), `orphan specification entry: ${entry.name}`).toBe(true);
    if (entry.isFile()) {
      expect(
        entry.name.split(".").length,
        `flat definition needs suffix: ${entry.name}`,
      ).toBeGreaterThanOrEqual(3);
    }
  }
});

it("documents every declared MCP tool without loading built packages", () => {
  const tools = manifest.products["t3mcp"]!.kinds[0]!.tools!;
  expect(tools.map((tool) => tool.name).sort()).toEqual([...toolNames].sort());
  const toolsPage = read("t3mcp/tools.md");
  expect(toolsPage).toContain("Generated by task mcp:docs");
  for (const tool of tools) {
    expect(tool.description).toBeTruthy();
    expect(toolsPage).toContain(`\`${tool.name}\``);
  }
  expect(
    tools
      .filter((tool) => tool.effect === "Writes")
      .map((tool) => tool.name)
      .sort(),
  ).toEqual([
    "configure_scheduled_task",
    "rotate_scheduled_task_webhook",
    "stop_local_server",
    "thread_force_stop",
    "thread_move_workspace",
    "thread_queue_resume",
    "thread_queue_start",
    "thread_tag",
  ]);
});

it.each(["t3mcp"])("retains one initial major intent for each new %s unit", (key) => {
  const product = manifest.products[key]!;
  const initialUnits = [product["release-unit"], `${key}-docs`].filter(
    (unit) =>
      (unit === product["release-unit"] ? product.version : product["docs-version"]) === "0.0.0",
  );
  // A clean checkout has no intents directory once all pending intents are consumed.
  if (initialUnits.length === 0) return;
  const intents = NodeFS.readdirSync(NodePath.join(repository, ".intentional/intents")).map(
    (name) => NodeFS.readFileSync(NodePath.join(repository, ".intentional/intents", name), "utf8"),
  );
  for (const unit of initialUnits) {
    const matches = intents.filter((intent) => new RegExp(`^${unit}: major$`, "mu").test(intent));
    expect(matches, unit).toHaveLength(1);
  }
});

it("publishes each product as distinct, with matching code/docs projections", () => {
  expect(Object.keys(manifest.products).sort()).toEqual(["t3c", "t3mcp"]);
  for (const [key, product] of Object.entries(manifest.products)) {
    const unit = config["release-units"][product["release-unit"]]!;
    const pkg = JSON.parse(
      NodeFS.readFileSync(NodePath.join(repository, unit.path, "package.json"), "utf8"),
    );
    expect(product.version).toBe(pkg.version);
    expect(unit.projections).toContainEqual({
      adapter: "yaml",
      file: "/docs/user/docs.yml",
      pointer: `/products/${key}/version`,
      mode: "committed",
    });
    expect(config["release-units"][`${key}-docs`]!.projections).toContainEqual({
      adapter: "yaml",
      file: "/docs/user/docs.yml",
      pointer: `/products/${key}/docs-version`,
      mode: "committed",
    });
  }
  expect(manifest.products["t3mcp"]!.kinds.map((kind) => kind.kind)).toEqual(["mcp-server"]);
});

it("states the direct route in the t3c and t3mcp guides", () => {
  for (const guide of ["t3c/getting-started.md", "t3mcp/getting-started.md"]) {
    const text = read(guide).replace(/\s+/gu, " ");
    expect(text, guide).toContain("uses the direct route: pair its profile with the server's own");
    expect(text, guide).toContain("(https://github.com/wyrd-company/t3code-proxy)");
  }
});
