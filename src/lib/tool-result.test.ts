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
  it.each([
    [
      "template",
      "landing",
      '"landing" is a page or form template, not a component. ' +
        'Use get_template_markup with slug "landing" for its markup.',
    ],
    [
      "component",
      "accordion",
      '"Accordion" is a component, not a page or form template. ' +
        'Use get_component_markup with slug "accordion" for its markup.',
    ],
  ] as const)(
    "names what a slug that is a %s really is, and the tool and slug to use instead",
    (kind, otherSlug, text) => {
      const slug = kind === "template" ? "landing" : "Accordion";

      expect(markupKindRedirectResult(slug, kind, otherSlug)).toEqual({
        content: [{ type: "text", text }],
        isError: true,
      });
    },
  );
});
