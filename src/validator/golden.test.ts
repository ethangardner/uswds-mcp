import { describe, it, expect } from "vitest";
import { validate } from "./index.js";
import { availableRefs } from "./data.js";
import { goldenCases, triageErrors } from "./test-helpers/golden.js";

describe.each(availableRefs())("%s", (ref) => {
  describe.each(goldenCases(ref))("golden $id", ({ id, html }) => {
    it("has no errors beyond its listed known issues, and every listed issue still occurs", async () => {
      const report = await validate(html, { uswdsVersion: ref });
      const { unexpected, known, issues } = triageErrors(id, report.messages, ref);
      const listed = issues.flatMap((k) => k.lines.map((line) => `${k.ruleId}@${line}`));
      const seen = new Set(known.map((m) => `${m.ruleId}@${m.line}`));

      expect(unexpected).toEqual([]);
      expect(listed.filter((key) => !seen.has(key))).toEqual([]);
    });
  });
});
