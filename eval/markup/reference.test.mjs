import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = path.dirname(fileURLToPath(import.meta.url));

describe.each(["README.md", "label.mjs"])("%s", (file) => {
  const text = fs.readFileSync(path.join(here, file), "utf8");

  it.each(["get_component_source", "get_uswds_source_file"])(
    "doesn't name the removed tool %s",
    (tool) => {
      expect(text).not.toContain(tool);
    },
  );

  it("points the labeler at the Twig sources", () => {
    expect(text).toContain("packages/usa-<name>/src/");
  });
});
