import path from "node:path";
import { glob } from "glob";
import { tryParseFrontMatter } from "../lib/frontmatter.js";
import { UTILITIES_DIR } from "../config.js";
import UTILITY_CLASSES from "../data/utility-classes.json" with { type: "json" };
import type {
  Utility,
  UtilityClass,
  UtilityClassGroup,
  UtilityClassTable,
  UtilityEntry,
} from "../types.js";

interface UtilityFrontMatter {
  title?: string;
  lead?: string;
  permalink?: string;
  type?: string;
  utilities?: UtilityEntry[];
}

/** A property name without hyphens: front matter writes some, like `whitespace`, that way. */
const bare = (property: string) => property.replace(/-/g, "");

/**
 * The page a utility class belongs to: the one whose utilities have the longest base the class
 * starts with. When several pages share that base, as `text` is shared, it's the one whose
 * utility for it names one of the properties the class sets.
 *
 * @returns The page, or undefined when no page's utilities name the class, or more than one does.
 */
function pageForClass(pages: Utility[], bases: string[], utilityClass: UtilityClass) {
  const base = bases.find(
    (b) => utilityClass.class === b || utilityClass.class.startsWith(`${b}-`),
  );
  if (!base) return undefined;
  const withBase = pages.filter((page) => page.utilities.some((entry) => entry.base === base));
  if (withBase.length <= 1) return withBase[0];

  const properties = utilityClass.rules.flatMap((rule) =>
    rule.css.split("; ").map((declaration) => bare(declaration.slice(0, declaration.indexOf(":")))),
  );
  const setsProperty = (entry: UtilityEntry) =>
    entry.base === base && properties.includes(bare(entry.var));
  const matching = withBase.filter((page) => page.utilities.some(setsProperty));
  return matching.length === 1 ? matching[0] : undefined;
}

/**
 * Group classes that take the same variants, in the order each group first appears. A class
 * whose only rule is its plain `.class` selector is listed as that rule's declarations, the
 * form most classes take, so responses don't repeat a selector the class name already gives.
 */
function groupByVariants(classes: UtilityClass[]): UtilityClassGroup[] {
  const groups = new Map<string, UtilityClassGroup>();
  for (const { class: name, rules, variants = [] } of classes) {
    const key = variants.join(" ");
    const group = groups.get(key) ?? { variants, rules: {} };
    groups.set(key, group);
    const [rule] = rules;
    const plain = rules.length === 1 && rule.selector === `.${name}` && !rule.atRules;
    group.rules[name] = plain ? rule.css : rules;
  }
  return [...groups.values()];
}

/**
 * Give each page the classes it documents, grouped by their variants. A package named after a
 * page, like `usa-layout-grid` for `layout-grid`, gives that page all its classes; the utilities
 * package's classes go to pages by base and property (see `pageForClass`).
 */
function assignClasses(pages: Utility[], table: UtilityClassTable): void {
  const bases = [...new Set(pages.flatMap((page) => page.utilities.map((e) => e.base)))].sort(
    (a, b) => b.length - a.length,
  );
  const classesByPage = new Map<Utility, UtilityClass[]>(pages.map((page) => [page, []]));
  for (const [pkg, classes] of Object.entries(table)) {
    const namedPage = pages.find((page) => `usa-${page.slug}` === pkg);
    for (const utilityClass of classes) {
      const page = namedPage ?? pageForClass(pages, bases, utilityClass);
      if (page) classesByPage.get(page)!.push(utilityClass);
    }
  }
  for (const [page, classes] of classesByPage) page.classes = groupByVariants(classes);
}

/**
 * Load the utility pages, each with the classes it documents.
 *
 * @param table - The compiled class table; the committed one by default.
 */
export async function loadUtilities(
  table: UtilityClassTable = UTILITY_CLASSES,
): Promise<Map<string, Utility>> {
  const files = await glob(`${UTILITIES_DIR}/*.md`, { nodir: true });
  const utilities = new Map<string, Utility>();

  await Promise.all(
    files.map(async (filePath) => {
      const slug = path.basename(filePath, ".md").toLowerCase();
      if (slug === "overview") return;

      const parsed = await tryParseFrontMatter<UtilityFrontMatter>(filePath, "utility");
      if (!parsed) return;
      const { data } = parsed;
      if (!data.title) return;

      const utility: Utility = {
        slug,
        title: data.title,
        lead: data.lead ?? "",
        permalink: data.permalink ?? `/utilities/${slug}/`,
        utilities: data.utilities ?? [],
        classes: [],
      };

      utilities.set(slug, utility);
    }),
  );

  assignClasses([...utilities.values()], table);
  return utilities;
}
