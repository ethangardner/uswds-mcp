import type {
  Component,
  ColorGuidance,
  ContentStore,
  Pattern,
  SearchDocument,
  Template,
  Utility,
} from "../../types.js";
import { buildSearchIndex } from "../../lib/search-index.js";

/**
 * A page template with only what a test cares about filled in.
 *
 * @param slug - The template's slug; the permalink defaults to `/templates/<slug>/`.
 * @param overrides - Fields to replace.
 */
export function buildTemplate(slug: string, overrides: Partial<Template> = {}): Template {
  return {
    slug,
    title: slug,
    lead: "",
    permalink: `/templates/${slug}/`,
    category: "Page templates",
    guidance: {},
    ...overrides,
  };
}

/**
 * A component with only what a test cares about filled in.
 *
 * @param slug - The component's slug; the permalink and package default from it.
 * @param overrides - Fields to replace.
 */
export function buildComponent(slug: string, overrides: Partial<Component> = {}): Component {
  return {
    slug,
    title: slug,
    lead: "",
    permalink: `/components/${slug}/`,
    package: `usa-${slug}`,
    status: "recommended",
    variants: [],
    settings: [],
    guidance: {},
    ...overrides,
  };
}

const FIXTURE_TEMPLATES: Template[] = [
  buildTemplate("landing", {
    title: "Landing page",
    lead: "A welcoming landing page layout.",
    permalink: "/templates/landing-page/",
    guidance: {
      whenToUse: "Use as the homepage or main entry point.",
      accessibility: "Ensure landmarks are clearly defined.",
    },
    componentsUsed: ["Header", "Hero", "Footer"],
  }),
  buildTemplate("address-form", {
    title: "Address form",
    lead: "Form template for capturing physical addresses.",
    permalink: "/templates/form-templates/address-form/",
    category: "Form templates",
    package: "usa-form-templates",
    guidance: {
      whenToUse: "Use to collect standard US address fields.",
    },
  }),
];

const FIXTURE_COMPONENTS: Component[] = [
  {
    slug: "accordion",
    title: "Accordion",
    lead: "Accordions allow users to control the visibility of sections of content.",
    permalink: "/components/accordion/",
    package: "usa-accordion",
    status: "recommended",
    variants: [{ variant: "Bordered", description: "An accordion with a border." }],
    settings: [],
    guidance: {
      whenToUse: "Use when content can be organized into distinct, related sections.",
      accessibility: "Ensure each header is a real button element.",
    },
    jsInitialization: {
      requiresJs: true,
      requiresInitScript: false,
      initNote: "Loads with the main uswds.min.js bundle.",
    },
  },
  {
    slug: "button",
    title: "Button",
    lead: "Buttons trigger actions.",
    permalink: "/components/button/",
    package: "usa-button",
    status: "recommended",
    variants: [{ variant: "Big", description: "A larger button for prominent actions." }],
    settings: [
      {
        name: "Button font color",
        description: "Text color.",
        var: "$button-color",
        default: "white",
        type: "color",
      },
    ],
    guidance: {
      whenToUse: "Use for the principal call to action on a page.",
    },
  },
];

const FIXTURE_PATTERNS: Pattern[] = [
  {
    slug: "create-account",
    title: "Create an account",
    story: "As a user, I want to create an account so that I can access member features.",
    lead: "Guidance for account creation flows.",
    permalink: "/patterns/create-account/",
    category: "Sign in and verify identity",
    subCategory: "Account creation",
    dos: ["Ask for the minimum information required."],
    donts: ["Don't require an account before it's necessary."],
    conditionalGuidance: [],
    body: "Full guidance body for creating an account.",
  },
  {
    slug: "report-a-problem",
    title: "Report a problem",
    lead: "Guidance for problem-reporting flows.",
    permalink: "/patterns/report-a-problem/",
    category: "Find and use information",
    subCategory: "Feedback",
    dos: ["Confirm receipt of the report."],
    donts: ["Don't ask the same question twice."],
    conditionalGuidance: [
      {
        guidance: "Decide whether reports require the user to be signed in.",
        condition: "Depends on whether anonymous reports are acceptable for this program.",
        section: "consideration",
      },
    ],
    body: "Full guidance body for reporting a problem.",
  },
];

const FIXTURE_UTILITIES: Utility[] = [
  {
    slug: "border",
    title: "Border",
    lead: "Utility classes for borders.",
    permalink: "/utilities/border/",
    utilities: [
      {
        base: "border",
        var: "$theme-border-width",
        output: true,
        responsive: false,
        active: false,
        focus: false,
        hover: false,
        visited: false,
      },
    ],
    classes: [
      {
        variants: ["hover:"],
        rules: {
          "border-1px": [{ selector: ".border-1px", css: "border: 1px solid" }],
        },
      },
    ],
  },
];

const FIXTURE_COLOR_GUIDANCE: ColorGuidance[] = [
  {
    slug: "overview",
    title: "Using color",
    lead: "Color is a practical and emotional tool.",
    permalink: "/design-tokens/color/overview/",
    body:
      "## Magic number\nA magic number of 40+ supports large text. " +
      "A magic number of 50+ supports AA contrast. A magic number of 70+ supports AAA contrast.",
  },
  {
    slug: "landing",
    title: "Color overview",
    lead: "USWDS theme colors provide flexible choices.",
    permalink: "/design-tokens/color/",
    body: "",
  },
  {
    slug: "system-tokens",
    title: "System color tokens",
    lead: "The complete USWDS system color palette.",
    permalink: "/design-tokens/color/system-tokens/",
    body: "Use system color tokens to build a theme palette.",
  },
];

/** A fresh map of the color guidance fixtures, so a test can change it without affecting others. */
const colorGuidanceBySlug = () => new Map(FIXTURE_COLOR_GUIDANCE.map((page) => [page.slug, page]));

const FIXTURE_SEARCH_INDEX: SearchDocument[] = [
  {
    type: "component",
    slug: "accordion",
    title: "Accordion",
    permalink: "/components/accordion/",
    titleText: "accordion",
    leadText: "accordions allow users to control the visibility of sections of content.",
    bodyText: "use when content can be organized into distinct, related sections.",
    rawBody: "Use when content can be organized into distinct, related sections.",
  },
  {
    type: "component",
    slug: "button",
    title: "Button",
    permalink: "/components/button/",
    titleText: "button",
    leadText: "buttons trigger actions.",
    bodyText: "use for the principal call to action on a page.",
    rawBody: "Use for the principal call to action on a page.",
  },
  {
    type: "pattern",
    slug: "create-account",
    title: "Create an account",
    permalink: "/patterns/create-account/",
    titleText: "create an account",
    leadText: "guidance for account creation flows.",
    bodyText: "full guidance body for creating an account.",
    rawBody: "Full guidance body for creating an account.",
  },
  {
    type: "pattern",
    slug: "report-a-problem",
    title: "Report a problem",
    permalink: "/patterns/report-a-problem/",
    titleText: "report a problem",
    leadText: "guidance for problem-reporting flows.",
    bodyText: "full guidance body for reporting a problem.",
    rawBody: "Full guidance body for reporting a problem.",
  },
  {
    type: "utility",
    slug: "border",
    title: "Border",
    permalink: "/utilities/border/",
    titleText: "border",
    leadText: "utility classes for borders.",
    bodyText: "$theme-border-width",
    rawBody: "$theme-border-width",
  },
  {
    type: "template",
    slug: "landing",
    title: "Landing page",
    permalink: "/templates/landing-page/",
    titleText: "landing page",
    leadText: "a welcoming landing page layout.",
    bodyText: "use as the homepage or main entry point. ensure landmarks are clearly defined.",
    rawBody: "Use as the homepage or main entry point. Ensure landmarks are clearly defined.",
  },
  ...buildSearchIndex({
    components: new Map(),
    templates: new Map(),
    patterns: new Map(),
    utilities: new Map(),
    colorGuidance: colorGuidanceBySlug(),
  }),
];

/** Token files as the site has them, keyed by category. */
export const FIXTURE_TOKENS = {
  spacing: "positive:\n  small:\n    - token: '205'\n      value: 20px\n",
  "typesetting/size": "system:\n  - token: micro\n    value: 10px\n",
};

function makeFixtureContentStore(): ContentStore {
  return {
    components: new Map(FIXTURE_COMPONENTS.map((c) => [c.slug, c])),
    templates: new Map(FIXTURE_TEMPLATES.map((t) => [t.slug, t])),
    patterns: new Map(FIXTURE_PATTERNS.map((p) => [p.slug, p])),
    utilities: new Map(FIXTURE_UTILITIES.map((u) => [u.slug, u])),
    colorGuidance: colorGuidanceBySlug(),
    tokens: new Map(Object.entries(FIXTURE_TOKENS)),
    uswdsVersion: "3.9.0",
    searchIndex: FIXTURE_SEARCH_INDEX,
  };
}

/**
 * A small, literal ContentStore for hermetic tool-handler tests — no filesystem
 * or git access required. Pass overrides to replace specific top-level fields.
 */
export function makeFixtureStore(overrides: Partial<ContentStore> = {}): ContentStore {
  return { ...makeFixtureContentStore(), ...overrides };
}
