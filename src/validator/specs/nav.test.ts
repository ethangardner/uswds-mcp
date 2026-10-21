import { describe, it, expect } from "vitest";
import { validate } from "../index.js";

/** Messages for the `link` part of a primary nav item holding `link` and a submenu `m`. */
async function linkMessages(link: string): Promise<string[]> {
  const html =
    '<nav class="usa-nav" aria-label="Primary navigation"><ul class="usa-nav__primary">' +
    `<li class="usa-nav__primary-item">${link}<ul class="usa-nav__submenu" id="m"></ul></li></ul></nav>`;
  const { messages } = await validate(html);
  return messages.filter((m) => m.part === "link").map((m) => m.message);
}

describe("nav link part", () => {
  it.each([
    ["a link with href", '<a class="usa-nav__link" href="/about"><span>About</span></a>'],
    [
      "a submenu button",
      '<button type="button" class="usa-accordion__button usa-nav__link" aria-expanded="false" aria-controls="m"><span>Menu</span></button>',
    ],
  ])("accepts %s", async (_name, link) => {
    expect(await linkMessages(link)).toEqual([]);
  });

  it.each([
    [
      "an <a> without href",
      '<a class="usa-nav__link">About</a>',
      '"usa-nav__link" is missing the required attribute "href". A link without href isn\'t focusable or announced as a link.',
    ],
    [
      "a <button> without aria-expanded",
      '<button type="button" class="usa-nav__link" aria-controls="m">Menu</button>',
      '"usa-nav__link" is missing aria-expanded="false".',
    ],
    [
      "a <button> without aria-controls",
      '<button type="button" class="usa-nav__link" aria-expanded="false">Menu</button>',
      '"usa-nav__link" is missing aria-controls="…".',
    ],
    [
      "a <button> without type",
      '<button class="usa-nav__link" aria-expanded="false" aria-controls="m">Menu</button>',
      '"usa-nav__link" is missing the required attribute type="button". Without type="button", the button submits any surrounding form.',
    ],
  ])("requires its attributes on %s", async (_name, link, message) => {
    expect(await linkMessages(link)).toEqual([message]);
  });
});
