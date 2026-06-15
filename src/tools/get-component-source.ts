import { z } from "zod";
import type { ContentStore } from "../types.js";
import { jsonResult, textResult, errorResult } from "../lib/tool-result.js";
import { listSourceFiles, readSourceFile, getSourceRef, SourceFileNotFoundError } from "../lib/git-source.js";

const schema = z.object({
  slug: z.string().describe(
    "Component slug (e.g. 'accordion', 'date-picker') or USWDS package name (e.g. 'usa-accordion', 'uswds-core'). " +
    "Use list_components for doc slugs."
  ),
  file: z.string().optional().describe(
    "Relative path within the component's package, e.g. 'src/styles/_usa-accordion.scss' or 'src/index.js'. " +
    "Omit to list the available source files grouped by category."
  ),
});

function resolvePackageName(slug: string, store: ContentStore): string {
  const component = store.components.get(slug);
  if (component?.package) return component.package;
  return slug.startsWith("usa-") || slug.startsWith("uswds-") ? slug : `usa-${slug}`;
}

const ASSET_EXTENSIONS = [".woff", ".woff2", ".ttf", ".eot", ".svg", ".png", ".jpg", ".jpeg", ".gif", ".ico"];

function categorizeFile(relPath: string): string {
  if (relPath.startsWith("src/test/")) return "tests";
  if (relPath.endsWith(".stories.js")) return "stories";
  if (relPath.startsWith("src/content/")) return "examples";
  if (relPath.endsWith(".scss")) return "styles";
  if (relPath.endsWith(".twig")) return "templates";
  if (relPath.endsWith(".js")) return "scripts";
  if (ASSET_EXTENSIONS.some((ext) => relPath.endsWith(ext))) return "assets";
  return "other";
}

export const getComponentSourceTool = {
  name: "get_component_source",
  description:
    "Get the USWDS source code (SCSS, JS, Twig templates) for a component's package, pinned to the latest " +
    "stable release. Call without `file` to discover available source files grouped by category (styles, " +
    "scripts, templates, examples, tests, stories); call again with `file` to fetch one file's content.",
  inputSchema: {
    type: "object" as const,
    properties: {
      slug: {
        type: "string",
        description: "Component slug (e.g. 'accordion') or USWDS package name (e.g. 'usa-accordion', 'uswds-core').",
      },
      file: {
        type: "string",
        description: "Relative path within the component's package, e.g. 'src/styles/_usa-accordion.scss'. Omit to list files.",
      },
    },
    required: ["slug"],
  },
  async handler(args: unknown, store: ContentStore) {
    const { slug, file } = schema.parse(args);
    const pkg = resolvePackageName(slug, store);
    const pkgPath = `packages/${pkg}`;

    if (file) {
      const filePath = `${pkgPath}/${file}`;
      try {
        const content = await readSourceFile(filePath);
        const ref = await getSourceRef();
        return textResult(`# ${filePath}  (USWDS source @ ${ref})\n\n${content}`);
      } catch (err) {
        if (err instanceof SourceFileNotFoundError) return errorResult(err.message);
        throw err;
      }
    }

    const files = await listSourceFiles(pkgPath);
    if (files.length === 0) {
      return errorResult(
        `No source found for package "${pkg}" (resolved from slug "${slug}") at ${await getSourceRef()}. ` +
        `Use list_uswds_source with path "packages" to see available package names.`
      );
    }

    const categorized: Record<string, string[]> = {};
    for (const f of files) {
      const rel = f.slice(pkgPath.length + 1);
      (categorized[categorizeFile(rel)] ??= []).push(rel);
    }

    return jsonResult({
      package: pkg,
      ref: await getSourceRef(),
      files: categorized,
    });
  },
};
