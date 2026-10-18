import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { SCHEMAS_DIR, emitSchemas } from "./emit-schemas.js";

describe("emitted JSON Schemas", () => {
  it.each(Object.entries(emitSchemas()))("%s matches its zod source", (file, content) => {
    expect(fs.readFileSync(path.join(SCHEMAS_DIR, file), "utf8")).toBe(content);
  });
});

it("deprecated.json points $schema at the emitted deprecations schema", () => {
  const file = path.resolve(SCHEMAS_DIR, "../src/validator/specs/deprecated.json");

  expect(JSON.parse(fs.readFileSync(file, "utf8")).$schema).toBe(
    "../../../schemas/deprecated.schema.json",
  );
});

describe("component spec files", () => {
  it("each point $schema at the emitted spec schema", async () => {
    const specsDir = path.resolve(SCHEMAS_DIR, "../src/validator/specs");
    const files = fs
      .readdirSync(specsDir)
      .filter((f) => f.endsWith(".json") && f !== "deprecated.json");

    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const spec = JSON.parse(fs.readFileSync(path.join(specsDir, file), "utf8"));
      expect(spec.$schema, file).toBe("../../../schemas/component-spec.schema.json");
    }
  });
});
