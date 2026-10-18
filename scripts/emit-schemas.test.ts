import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { SCHEMAS_DIR, emitSchemas } from "./emit-schemas.js";

describe("emitted JSON Schemas", () => {
  it.each(Object.entries(emitSchemas()))("%s matches its zod source", (file, content) => {
    expect(fs.readFileSync(path.join(SCHEMAS_DIR, file), "utf8")).toBe(content);
  });
});
