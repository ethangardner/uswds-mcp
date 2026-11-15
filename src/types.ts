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
  requiresJs: boolean;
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

export interface Utility {
  slug: string;
  title: string;
  lead: string;
  permalink: string;
  utilities: UtilityEntry[];
}

export interface DesignToken {
  token: string;
  value?: string | number;
  default?: string;
  setting?: string;
}

export type TokenCategory =
  | "color"
  | "spacing"
  | "typography"
  | "shadow"
  | "opacity"
  | "z-index"
  | "flex"
  | "conversion"
  | "order"
  | "special";

export interface TokenStore {
  color: Record<string, unknown>;
  spacing: Record<string, unknown>;
  shadow: unknown[];
  opacity: unknown[];
  zIndex: unknown[];
  flex: unknown[];
  conversion: unknown[];
  order: unknown[];
  special: Record<string, unknown>;
  typography: Record<string, unknown>;
}

export interface SettingMapEntry {
  key: string;
  description?: string;
  value: string | number | boolean;
  type: string;
}

export interface SettingItem {
  name: string;
  description?: string;
  var?: string;
  default?: string | number;
  type: string;
  subsection?: string;
  usage?: string;
  map?: SettingMapEntry[];
  /** Hand-maintained caveats not present in the underlying settings data — see src/lib/settings-notes.ts */
  notes?: string[];
}

export interface SettingGroup {
  slug: string;
  name: string;
  description?: string;
  contents: SettingItem[];
}

export interface UtilityModule {
  name: string;
  base: string;
  defaultSize?: number;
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

export type ContentType = "component" | "pattern" | "utility" | "setting" | "template";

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
  settings: Map<string, SettingGroup>;
  utilityModules: UtilityModule[];
  tokens: TokenStore;
  uswdsVersion: string;
  searchIndex: SearchDocument[];
}
