import { describe, it, expect } from "vitest";
import { z } from "zod";
import { invalidArgsResult, markupKindRedirectResult } from "./tool-result.js";

describe("invalidArgsResult", () => {
  it("names each invalid argument with zod's message, as an error result", () => {
    const parsed = z.object({ slug: z.string(), limit: z.number() }).safeParse({ limit: "x" });

    expect(invalidArgsResult(parsed.error!)).toEqual({
      content: [
        {
          type: "text",
          text: "slug: Invalid input: expected string, received undefined; limit: Invalid input: expected number, received string",
        },
      ],
      isError: true,
    });
  });
});

describe("markupKindRedirectResult", () => {
  it("names what the slug actually is, what it isn't, and the tool and slug to use instead", () => {
    const result = markupKindRedirectResult(
      "landing",
      "a page or form template",
      "a component",
      "get_template_markup",
      "landing",
    );

    expect(result).toEqual({
      content: [
        {
          type: "text",
          text:
            '"landing" is a page or form template, not a component. ' +
            'Use get_template_markup with slug "landing" for its markup.',
        },
      ],
      isError: true,
    });
  });
});
