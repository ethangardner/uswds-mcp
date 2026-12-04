export interface ComponentVariant {
  variant: string;
  description: string;
}

export interface ComponentSetting {
  name: string;
  description: string;
  var: string;
  default: string | number;
  type: string;
}

export interface JsInitialization {
  requiresJs: boolean; // every use of the component needs the USWDS JS bundle
  requiredWhen?: string; // set when only some uses do (e.g. a sortable table)
  requiresInitScript: boolean; // needs uswds-init.js in <head>
  initNote?: string; // human-readable explanation
}

export interface ComponentGuidance {
  about?: string;
  whenToUse?: string;
  whenToConsiderSomethingElse?: string;
  usability?: string;
  accessibility?: string;
  implementation?: string;
  related?: string;
}

export interface PackageInfo {
  fullSize: number;
  sourceSize: number;
  dependencies: string[];
}

export interface LifecycleStatus {
  statusMajor: string;
  statusMinor: string;
  url: string;
}

export interface Component {
  slug: string;
  title: string;
  lead: string;
  permalink: string;
  package: string;
  status: string;
  variants: ComponentVariant[];
  settings: ComponentSetting[];
  guidance: ComponentGuidance;
  packageInfo?: PackageInfo;
  lifecycleStatus?: LifecycleStatus;
  jsInitialization?: JsInitialization;
}

export interface ComponentSummary {
  slug: string;
  title: string;
  lead: string;
  package: string;
  status: string;
  permalink: string;
}

export interface ConditionalGuidanceItem {
  guidance: string;
  condition: string;
  section: "do" | "dont" | "consideration";
}

export interface Pattern {
  slug: string;
  title: string;
  story?: string;
  lead: string;
  permalink: string;
  category: string;
  subCategory?: string;
  dos: string[];
  donts: string[];
  conditionalGuidance: ConditionalGuidanceItem[];
  body: string;
}

export interface PatternSummary {
  slug: string;
  title: string;
  story?: string;
  lead: string;
  permalink: string;
  category: string;
  subCategory?: string;
}

export interface UtilityEntry {
  base: string;
  var: string;
  output: boolean;
  responsive: boolean;
  active: boolean;
  focus: boolean;
  hover: boolean;
  visited: boolean;
}

/** One compiled CSS rule that applies a utility class. */
export interface UtilityClassRule {
  /** The complete selector, e.g. `.add-aspect-1x1 > img`. */
  selector: string;
  /** The rule's declarations, e.g. `object-fit: cover`. */
  css: string;
  /** Ordered enclosing conditions, outermost first, e.g. `@supports (aspect-ratio:1)`. */
  atRules?: string[];
}

/** One utility class as USWDS compiles it with its default settings. */
export interface UtilityClass {
  /** The class name, e.g. `margin-top-2`. */
  class: string;
  /** Every rule for the unprefixed class, including descendant and conditional rules. */
  rules: UtilityClassRule[];
  /** Prefixes that make a variant of it, e.g. `tablet:` or `hover:`; absent when there are none. */
  variants?: string[];
}

/** Classes that share their variants, each with all CSS rules it participates in. */
export interface UtilityClassGroup {
  /** Prefixes every class in the group takes, e.g. `tablet:`; empty when there are none. */
  variants: string[];
  /**
   * Each class's compiled rules, keyed by class name. A class whose only rule is its plain
   * `.class` selector, outside any at-rule, is given as that rule's declarations, e.g.
   * `"margin-top-2": "margin-top: 1rem"`.
   */
  rules: Record<string, string | UtilityClassRule[]>;
}

/** Each compiled USWDS package's classes, keyed by package, e.g. `usa-layout-grid`. */
export type UtilityClassTable = Record<string, UtilityClass[]>;

export interface Utility {
  slug: string;
  title: string;
  lead: string;
  permalink: string;
  utilities: UtilityEntry[];
  /** The classes its utilities produce, as USWDS compiles them with default settings. */
  classes: UtilityClassGroup[];
}

/** The fields every content item has, and all a summary listing of most types shows. */
export interface ItemSummary {
  slug: string;
  title: string;
  lead: string;
  permalink: string;
}

export interface ColorGuidance extends ItemSummary {
  body: string;
}

export const TEMPLATE_CATEGORIES = ["Page templates", "Form templates"] as const;

/** A guidance section a template's front matter adds beyond the standard ones. */
export interface GuidanceSection {
  heading: string;
  content: string;
}

export interface Template {
  slug: string;
  title: string;
  lead: string;
  permalink: string;
  category: (typeof TEMPLATE_CATEGORIES)[number];
  type?: string;
  package?: string;
  guidance: ComponentGuidance;
  /** Sections such as "Additional information" that the site lists in front matter. */
  additionalGuidance?: GuidanceSection[];
  componentsUsed?: string[];
}

/** The kinds of content the store holds and search indexes. */
export const CONTENT_TYPES = [
  "component",
  "template",
  "pattern",
  "utility",
  "color-guidance",
] as const;
export type ContentType = (typeof CONTENT_TYPES)[number];

export interface SearchResult {
  type: ContentType;
  slug: string;
  title: string;
  excerpt: string;
  score: number;
  permalink: string;
}

export interface SearchDocument {
  type: ContentType;
  slug: string;
  title: string;
  permalink: string;
  titleText: string;
  leadText: string;
  bodyText: string;
  rawBody: string;
}

export interface ContentStore {
  components: Map<string, Component>;
  templates: Map<string, Template>;
  patterns: Map<string, Pattern>;
  utilities: Map<string, Utility>;
  colorGuidance: Map<string, ColorGuidance>;
  /** The site's `_data/tokens` YAML files, unparsed, keyed by category (e.g. `typesetting/size`). */
  tokens: Map<string, string>;
  /** The pinned USWDS version, without the `v`, e.g. `3.14.0`. */
  uswdsVersion: string;
  searchIndex: SearchDocument[];
}
