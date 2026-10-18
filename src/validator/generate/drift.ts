import type { GoldenEntry } from "./render-golden.js";

interface RefSnapshot {
  ref: string;
  golden: Array<GoldenEntry & { html: string }>;
  /** Every usa-* class in the vocabulary. */
  classes: string[];
  /** Every JS-generated class. */
  jsGenerated: string[];
}

export interface SuiteResults {
  golden: { passed: number; failed: Array<{ id: string; messages: string[] }> };
  mutations: { detected: number; total: number; missed: string[] };
}

export interface DriftInput {
  from: RefSnapshot;
  to: RefSnapshot;
  /** Files under packages/ that differ between the two refs (`git diff --name-only`). */
  changedFiles: string[];
  specs: Array<{ package: string; rootClass: string; sources: string[] }>;
  suites: SuiteResults;
  /** Packages whose generated candidate spec changed; see `npm run specs:diff`. */
  candidatesChanged?: string[];
}

/** A spec to review: the cited files that changed, and its package's renders that did. */
interface SpecReview {
  package: string;
  changed: string[];
  renders: string[];
}

export interface Drift {
  from: string;
  to: string;
  renders: { added: string[]; removed: string[]; changed: string[] };
  classes: { added: Record<string, string[]>; removed: Record<string, string[]> };
  jsGenerated: { added: string[]; removed: string[] };
  specs: { review: SpecReview[]; unchanged: string[] };
  suites: SuiteResults;
  candidatesChanged: string[];
}

const minus = (a: string[], b: string[]) => {
  const other = new Set(b);
  return a.filter((x) => !other.has(x)).sort();
};

/** Group classes by BEM block: `usa-card--new` → `{ "usa-card": ["usa-card--new"] }`. */
function byBlock(classes: string[]): Record<string, string[]> {
  const groups: Record<string, string[]> = {};
  for (const c of classes) (groups[c.split(/__|--/)[0]] ??= []).push(c);
  return groups;
}

/**
 * The renders a spec is checked against, as `specGoldenCases` picks them: the package's own
 * renders, or, when none of them contain the spec's root class (usa-nav only renders inside
 * usa-header), every render that does.
 */
function ownRenders(
  s: { package: string; rootClass: string },
  ids: string[],
  htmlOf: Map<string, string>,
): string[] {
  const root = new RegExp(`class="(?:[^"]*\\s)?${s.rootClass}[\\s"]`);
  const hasRoot = (id: string) => root.test(htmlOf.get(id) ?? "");
  const own = ids.filter((id) => id.startsWith(`${s.package}/`));
  return own.some(hasRoot) ? own : ids.filter(hasRoot);
}

/**
 * Compare two refs' reference data, and say which hand-authored specs need review: every spec
 * citing a file that changed between the refs, or whose package's renders were added, removed,
 * or changed (a new content variant changes no cited template). Specs cite uswds-site files too,
 * but uswds-site isn't versioned per USWDS ref, so only `packages/` files count.
 */
export function computeDrift(input: DriftInput): Drift {
  const { from, to, changedFiles, specs, suites } = input;
  const oldSha = new Map(from.golden.map((e) => [e.id, e.sha256]));
  const ids = (snap: RefSnapshot) => snap.golden.map((e) => e.id);
  const renders = {
    added: minus(ids(to), ids(from)),
    removed: minus(ids(from), ids(to)),
    changed: to.golden
      .filter((e) => oldSha.has(e.id) && oldSha.get(e.id) !== e.sha256)
      .map((e) => e.id)
      .sort(),
  };
  const touched = [...renders.added, ...renders.removed, ...renders.changed];
  const changed = new Set(changedFiles);
  // Later entries win, so a render present in both refs is matched on its new markup.
  const htmlOf = new Map([...from.golden, ...to.golden].map((e) => [e.id, e.html]));
  const all = specs
    .map((s) => ({
      package: s.package,
      changed: s.sources.filter((src) => changed.has(src.replace(/:\d+$/, ""))),
      renders: ownRenders(s, touched, htmlOf).sort(),
    }))
    .sort((a, b) => a.package.localeCompare(b.package));
  const needsReview = (s: SpecReview) => s.changed.length > 0 || s.renders.length > 0;
  return {
    from: from.ref,
    to: to.ref,
    renders,
    classes: {
      added: byBlock(minus(to.classes, from.classes)),
      removed: byBlock(minus(from.classes, to.classes)),
    },
    jsGenerated: {
      added: minus(to.jsGenerated, from.jsGenerated),
      removed: minus(from.jsGenerated, to.jsGenerated),
    },
    specs: {
      review: all.filter(needsReview),
      unchanged: all.filter((s) => !needsReview(s)).map((s) => s.package),
    },
    suites,
    candidatesChanged: [...(input.candidatesChanged ?? [])].sort(),
  };
}

const list = (items: string[], empty = "None.") =>
  items.length ? items.map((i) => `- \`${i}\``).join("\n") : empty;

const classSection = (groups: Record<string, string[]>) =>
  Object.keys(groups).length
    ? Object.entries(groups)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([block, cs]) => `- ${block}: ${cs.map((c) => `\`${c}\``).join(", ")}`)
        .join("\n")
    : "None.";

const code = (items: string[]) => items.map((i) => `\`${i}\``).join(", ");

function reviewLine(s: SpecReview): string {
  const reasons = [
    ...(s.changed.length ? [`${code(s.changed)} changed`] : []),
    ...(s.renders.length ? [`renders added, removed, or changed: ${code(s.renders)}`] : []),
  ];
  return `- **${s.package}**: ${reasons.join("; ")}`;
}

/** Render a drift report that reads on its own, for pasting into a regeneration PR. */
export function renderDriftMarkdown(d: Drift): string {
  const { golden, mutations } = d.suites;
  return [
    `# USWDS reference drift: ${d.from} → ${d.to}`,
    "",
    "## Specs to review",
    "",
    d.specs.review.length
      ? d.specs.review.map(reviewLine).join("\n")
      : "None: no spec cites a changed file, and no package's renders changed.",
    "",
    `No review needed: ${d.specs.unchanged.join(", ") || "none"}.`,
    "",
    "## Suites against the new ref",
    "",
    `Golden suite: ${golden.passed} passed, ${golden.failed.length} failed.`,
    ...golden.failed.map((f) => `- \`${f.id}\`: ${f.messages.join("; ")}`),
    "",
    `Spec mutations: ${mutations.detected}/${mutations.total} detected.`,
    ...mutations.missed.map((m) => `- missed: ${m}`),
    "",
    "## Candidates changed",
    "",
    d.candidatesChanged.length
      ? `Generated candidate specs changed for ${code(d.candidatesChanged)}. Run \`npm run specs:diff <package>\` to compare them with the committed specs.`
      : "None.",
    "",
    "## Golden renders",
    "",
    `Added:\n${list(d.renders.added)}\n\nRemoved:\n${list(d.renders.removed)}\n\nChanged:\n${list(d.renders.changed)}`,
    "",
    "## Classes",
    "",
    `Added:\n${classSection(d.classes.added)}\n\nRemoved:\n${classSection(d.classes.removed)}`,
    "",
    "## JS-generated classes",
    "",
    `Added:\n${list(d.jsGenerated.added)}\n\nRemoved:\n${list(d.jsGenerated.removed)}`,
    "",
  ].join("\n");
}
