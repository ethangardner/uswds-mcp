import { describe, it, expect } from "vitest";
import { computeBemExceptions } from "./bem-exceptions.js";

const ALL = ["usa-card", "usa-card__body", "usa-nav__link", "usa-nav__primary", "usa-prose"];

describe("computeBemExceptions", () => {
  it("records each flagged class with its parent block and golden ids", async () => {
    const files = new Map([
      ["a/one.html", '<ul class="usa-nav__primary"><li><a class="usa-nav__link">x</a></li></ul>'],
      ["a/two.html", '<div class="usa-prose"><div class="usa-card__body">x</div></div>'],
    ]);

    expect(await computeBemExceptions(files, ALL)).toEqual({
      "usa-card__body": { parents: ["usa-prose"], sources: ["a/two"] },
    });
  });

  it("ignores messages that are not bem-structure reports", async () => {
    const files = new Map([["a/bad.html", '<div class="usa-card__body"']]);

    await expect(computeBemExceptions(files, ALL)).resolves.toEqual({});
  });
});
