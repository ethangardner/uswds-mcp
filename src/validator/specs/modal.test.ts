import { describe, it, expect } from "vitest";
import { validate } from "../index.js";

const uswds = async (html: string) =>
  (await validate(html)).messages.filter((m) => m.ruleId.startsWith("uswds/"));

const modal = (rootAttrs: string) =>
  `<div class="usa-modal" id="m" aria-labelledby="m-h" ${rootAttrs}>` +
  '<div class="usa-modal__content"><div class="usa-modal__main">' +
  '<h2 class="usa-modal__heading" id="m-h">Title</h2><div class="usa-prose"><p id="m-d">Text</p></div>' +
  '</div><button type="button" class="usa-button usa-modal__close" aria-label="Close this window" data-close-modal>x</button>' +
  "</div></div>";

describe("modal spec", () => {
  it.each([
    ["omitted", ""],
    ["present and resolving", 'aria-describedby="m-d"'],
  ])("accepts aria-describedby %s", async (_label, attrs) => {
    expect(await uswds(modal(attrs))).toEqual([]);
  });

  it("still validates aria-describedby when present", async () => {
    expect(await uswds(modal('aria-describedby="nope"'))).toEqual([
      expect.objectContaining({ ruleId: "uswds/idref", selector: "#m" }),
    ]);
  });
});
