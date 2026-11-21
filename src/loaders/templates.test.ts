import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { writeTree } from "../lib/test-support/file-tree.js";
import { pinnedSiteFixture } from "../lib/test-support/site-fixture.js";
import type { Template } from "../types.js";

/** A site page: YAML front matter, then the body. */
const page = (frontMatter: string[], body = "") => ["---", ...frontMatter, "---", body].join("\n");

const LANDING = "_templates/page-templates/landing";
const ADDRESS = "_templates/form-templates/address";

let siteRoot: string;
let cleanup: () => Promise<void>;
let templates: Map<string, Template>;

beforeAll(async () => {
  ({ siteRoot, cleanup } = await pinnedSiteFixture());
  await writeTree(
    {
      [`${LANDING}/landing.html`]: page(
        [
          "type: template",
          "title: Landing page",
          "permalink: /templates/landing-page/",
          "lead: A welcoming landing page.",
          "layout: component",
          "component:",
          "  package: false",
          "guidance:",
          "  - heading: Components used in this template",
          "    path: /guidance/components-used.md",
          "  - heading: Component definitions",
          "    path: /guidance/definitions.md",
        ],
        "Landing page markdown body.",
      ),
      [`${LANDING}/guidance/accessibility.md`]: "Accessibility notes.",
      [`${LANDING}/guidance/when-to-use.md`]: "When to use it.",
      [`${LANDING}/guidance/usability.md`]: "Usability notes.",
      [`${LANDING}/guidance/definitions.md`]: "Hero: the top section.",
      [`${LANDING}/guidance/components-used.md`]:
        "- [Extended header](/components/header/)\n- Hero\n* [Footer](/components/footer/)",
      [`${LANDING}/template-landing.html`]: page([
        "title: Demo Landing",
        "permalink: /templates/landing/",
        "layout: demo",
      ]),
      "_templates/page-templates/overview.md": page([
        "title: Templates",
        "permalink: /templates/",
        "layout: styleguide",
      ]),
      "_templates/page-templates/bad/bad.md": page([
        "title: [Unterminated",
        "permalink: /templates/bad/",
        "layout: component",
      ]),
      [`${ADDRESS}/address-form.md`]: page([
        "type: template",
        "title: Address form",
        "permalink: /templates/form-templates/address-form/",
        "lead: Collect a mailing address.",
        "layout: component",
        "component:",
        "  package: usa-form-templates",
        "guidance:",
        "  - heading: Additional information",
        "    path: guidance/additional-information.md",
      ]),
      [`${ADDRESS}/guidance/additional-information.md`]: "Use ZIP+4 when you can.",
    },
    siteRoot,
  );

  const { loadTemplates } = await import("./templates.js");
  templates = await loadTemplates();
});

afterAll(async () => {
  await cleanup();
});

describe("loadTemplates", () => {
  it("loads a page template with its guidance and the components it uses", () => {
    expect(templates.get("landing")).toEqual({
      slug: "landing",
      title: "Landing page",
      lead: "A welcoming landing page.",
      permalink: "/templates/landing-page/",
      category: "Page templates",
      type: "template",
      guidance: {
        about: "Landing page markdown body.",
        whenToUse: "When to use it.",
        usability: "Usability notes.",
        accessibility: "Accessibility notes.",
      },
      additionalGuidance: [{ heading: "Component definitions", content: "Hero: the top section." }],
      componentsUsed: ["Extended header", "Hero", "Footer"],
    });
  });

  it("loads a form template with its package and the sections its front matter adds", () => {
    expect(templates.get("address-form")).toMatchObject({
      category: "Form templates",
      package: "usa-form-templates",
      additionalGuidance: [
        { heading: "Additional information", content: "Use ZIP+4 when you can." },
      ],
    });
  });

  it("loads only template pages, skipping demos, overviews, guidance and malformed files", () => {
    expect([...templates.keys()].sort()).toEqual(["address-form", "landing"]);
  });
});
