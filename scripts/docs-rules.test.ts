import { describe, it, expect } from "vitest";
import fs from "node:fs";
import { RULES_DOC, renderRuleCatalog } from "./docs-rules.js";

describe("docs/validator/rules.md", () => {
  it("matches the catalog generated from the rules' documentation()", () => {
    expect(fs.readFileSync(RULES_DOC, "utf8")).toBe(renderRuleCatalog());
  });

  it("lists every uswds rule with its default severity", () => {
    const catalog = renderRuleCatalog();

    for (const rule of ["uswds/class-known", "uswds/idref", "uswds/role-contract"]) {
      expect(catalog).toContain(`## \`${rule}\``);
    }
    expect(catalog).toContain("**Default:** warning");
  });
});
