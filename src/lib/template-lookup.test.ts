import { describe, it, expect } from "vitest";
import { findTemplate, twigId } from "./template-lookup.js";
import { buildTemplate } from "../tools/test-support/fixture-store.js";

const templates = new Map(
  [
    buildTemplate("landing", { permalink: "/templates/landing-page/" }),
    buildTemplate("documentation", { permalink: "/templates/documentation-page/" }),
    buildTemplate("404", { permalink: "/templates/404-page/" }),
    buildTemplate("sign-in", { permalink: "/templates/authentication-pages/sign-in/" }),
    buildTemplate("multiple-sign-in", {
      permalink: "/templates/authentication-pages/multiple-sign-in-options/",
    }),
    buildTemplate("address-form", { permalink: "/templates/form-templates/address-form/" }),
  ].map((t) => [t.slug, t]),
);

describe("twigId", () => {
  it.each([
    ["landing", "usa-landing"],
    ["address-form", "usa-address-form"],
    ["documentation", "usa-docs"],
    ["404", "usa-error"],
    ["multiple-sign-in", "usa-sign-in--multiple"],
  ])("maps %s to %s", (slug, id) => {
    expect(twigId(templates.get(slug)!)).toBe(id);
  });
});

describe("findTemplate", () => {
  it.each([
    ["the slug", "landing", "landing"],
    ["the permalink's last segment", "landing-page", "landing"],
    ["the permalink's last segment", "multiple-sign-in-options", "multiple-sign-in"],
    ["the slug without -form", "address", "address-form"],
    ["the Twig id", "usa-error", "404"],
    ["the Twig id without usa-", "docs", "documentation"],
    ["the Twig id without usa-", "error", "404"],
    ["any case", "Landing-Page", "landing"],
  ])("finds a template by %s (%s)", (_label, name, slug) => {
    expect(findTemplate(templates, name)?.slug).toBe(slug);
  });

  it("finds nothing for an unknown name", () => {
    expect(findTemplate(templates, "search-results")).toBeUndefined();
  });
});
