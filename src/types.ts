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
  | "flex";

export interface TokenStore {
  color: Record<string, unknown>;
  spacing: Record<string, unknown>;
  shadow: unknown[];
  opacity: unknown[];
  zIndex: unknown[];
  flex: unknown[];
  typography: Record<string, unknown>;
}

export type ContentType = "component" | "pattern" | "utility";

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
  patterns: Map<string, Pattern>;
  utilities: Map<string, Utility>;
  tokens: TokenStore;
  uswdsVersion: string;
  searchIndex: SearchDocument[];
}
