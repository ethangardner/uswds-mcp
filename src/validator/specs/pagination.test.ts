import { describe, it, expect } from "vitest";
import { validate } from "../index.js";

/** Messages for the overflow part of a pagination nav whose list holds `item`. */
async function overflowMessages(item: string): Promise<string[]> {
  const html = `<nav class="usa-pagination" aria-label="Pagination"><ul class="usa-pagination__list">${item}</ul></nav>`;
  const { messages } = await validate(html);
  return messages.filter((m) => m.part === "overflow").map((m) => m.message);
}

const MISSING_LABEL = expect.stringMatching(
  /^"usa-pagination__overflow" is missing aria-label="…"\./,
);

const overflow = (attrs = "") =>
  `<li class="usa-pagination__item usa-pagination__overflow"${attrs}><span>…</span></li>`;

describe("pagination overflow part", () => {
  it.each([
    ["USWDS's label", overflow(' aria-label="ellipsis indicating non-visible pages"')],
    [
      "a translated label",
      overflow(' aria-label="puntos suspensivos que indican páginas ocultas"'),
    ],
  ])("accepts %s", async (_name, item) => {
    expect(await overflowMessages(item)).toEqual([]);
  });

  it("requires a label, so the item isn't announced as a bare ellipsis", async () => {
    expect(await overflowMessages(overflow())).toEqual([MISSING_LABEL]);
  });

  it("reports the missing label together with a presentation role, so one fix pass covers both", async () => {
    // An agent told only to drop role="presentation" would otherwise leave a valid but unnamed item.
    const messages = await overflowMessages(overflow(' role="presentation"'));

    expect(messages).toHaveLength(2);
    expect(messages).toEqual(
      expect.arrayContaining([
        '"usa-pagination__overflow" must not have role="presentation".',
        MISSING_LABEL,
      ]),
    );
  });
});
