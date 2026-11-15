import { describe, it, expect } from "vitest";
import { z } from "zod";
import { invalidArgsResult } from "./tool-result.js";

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
