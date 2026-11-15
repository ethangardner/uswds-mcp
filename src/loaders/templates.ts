import path from "node:path";
import { glob } from "glob";
import { parseFrontMatter, readGuidanceFile, stripLiquid } from "../lib/frontmatter.js";
import { TEMPLATES_DIR } from "../config.js";
import type { GuidanceSection, Template } from "../types.js";

interface TemplateFrontMatter {
  type?: string;
  title?: string;
  lead?: string;
  permalink?: string;
  layout?: string;
  /** `package` is `false` for page templates, which ship in no package. */
  component?: { package?: string | false };
  /** Extra guidance sections the page renders, with paths relative to its directory. */
  guidance?: Array<{ heading: string; path: string }>;
}

/** Loaded on its own, as `componentsUsed`, rather than as an additional section. */
const COMPONENTS_USED = "guidance/components-used.md";

/** Turn the bullets of `components-used.md` into names, dropping link targets. */
function parseComponentsUsed(raw: string | undefined): string[] | undefined {
  const items = (raw ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => /^[-*]\s/.test(line))
    .map((line) =>
      line
        .replace(/^[-*]\s+/, "")
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .trim(),
    )
    .filter(Boolean);
  return items.length > 0 ? items : undefined;
}

async function readAdditionalGuidance(
  dir: string,
  sections: TemplateFrontMatter["guidance"] = [],
): Promise<GuidanceSection[] | undefined> {
  const loaded = await Promise.all(
    sections
      .filter((s) => path.posix.normalize(s.path).replace(/^\//, "") !== COMPONENTS_USED)
      .map(async ({ heading, path: rel }) => {
        const content = await readGuidanceFile(path.join(dir, rel));
        return content ? { heading, content } : undefined;
      }),
  );
  const found = loaded.filter((s): s is GuidanceSection => !!s);
  return found.length > 0 ? found : undefined;
}

async function loadTemplate(filePath: string): Promise<Template | undefined> {
  let data: TemplateFrontMatter;
  let content: string;
  try {
    ({ data, content } = await parseFrontMatter<TemplateFrontMatter>(filePath));
  } catch (err) {
    process.stderr.write(
      `Warning: skipping template file with invalid front matter: ${filePath} (${String(err)})\n`,
    );
    return undefined;
  }
  // Overview pages are `styleguide`, live previews `demo`, and guidance files have no front
  // matter; only template pages are `component`.
  if (data.layout !== "component" || !data.title || !data.permalink) return undefined;

  const dir = path.dirname(filePath);
  const read = (name: string) => readGuidanceFile(path.join(dir, "guidance", `${name}.md`));
  const [
    whenToUse,
    whenToConsiderSomethingElse,
    usability,
    accessibility,
    implementation,
    related,
    componentsUsed,
    additionalGuidance,
  ] = await Promise.all([
    read("when-to-use"),
    read("when-to-consider-something-else"),
    read("usability"),
    read("accessibility"),
    read("implementation"),
    read("related"),
    readGuidanceFile(path.join(dir, COMPONENTS_USED)).then(parseComponentsUsed),
    readAdditionalGuidance(dir, data.guidance),
  ]);

  const pkg = data.component?.package;
  return {
    slug: path.basename(filePath, path.extname(filePath)),
    title: data.title,
    lead: data.lead ?? "",
    permalink: data.permalink,
    category: filePath.split(path.sep).includes("form-templates")
      ? "Form templates"
      : "Page templates",
    type: data.type,
    package: pkg || undefined,
    guidance: {
      about: stripLiquid(content) || undefined,
      whenToUse,
      whenToConsiderSomethingElse,
      usability,
      accessibility,
      implementation,
      related,
    },
    additionalGuidance,
    componentsUsed,
  };
}

/**
 * Load the site's page and form templates (`_templates/`), keyed by slug, the page file's name.
 * A file with invalid front matter is skipped with a warning on stderr.
 */
export async function loadTemplates(): Promise<Map<string, Template>> {
  const files = await glob(`${TEMPLATES_DIR}/**/*.{md,html}`, { nodir: true });
  const loaded = await Promise.all(files.map(loadTemplate));
  return new Map(loaded.filter((t): t is Template => !!t).map((t) => [t.slug, t]));
}
