import { describe, it, expect, beforeAll, afterAll, onTestFinished } from "vitest";
import { rm } from "node:fs/promises";
import { writeTree } from "../lib/test-support/file-tree.js";
import { loadDtcgTokens } from "./dtcg-tokens.js";
import type { DtcgToken } from "../types.js";

const uswds = (ext: Record<string, string>) => ({ $extensions: { uswds: ext } });

/** Writes a token package whose files are given as JSON objects; returns its root. */
const writeJsonTree = (files: Record<string, unknown>) =>
  writeTree(Object.fromEntries(Object.entries(files).map(([f, j]) => [f, JSON.stringify(j)])));

/** Writes a throwaway package that is removed when the test finishes. */
async function tempPackage(files: Record<string, unknown>): Promise<string> {
  const dir = await writeJsonTree(files);
  onTestFinished(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

const TREE = {
  "tokens/system/color/blue.json": {
    color: {
      blue: {
        $type: "color",
        "60": { $value: { hex: "#005ea2" }, ...uswds({ tier: "system" }) },
        vivid: { "60": { $value: { hex: "#0050d8" }, ...uswds({ tier: "system" }) } },
      },
    },
  },
  "tokens/system/spacing/spacing.json": {
    spacing: {
      $type: "dimension",
      "05": {
        $value: { value: 0.25, unit: "rem" },
        ...uswds({ tier: "system", formula: "grid-base * 0.5" }),
      },
      "1": { $type: "number", $value: 8 },
    },
  },
  "tokens/system/column-gap/column-gap.json": {
    "column-gap": {
      "05": {
        $value: "{spacing.05}",
        ...uswds({ tier: "system", sassVariable: "$system-column-gaps", sassKey: "05" }),
      },
    },
  },
  "tokens/system/shadow/shadow.json": {
    shadow: {
      "1": {
        $type: "shadow",
        $value: { blur: "{spacing.05}", colors: ["{color.blue.60}"] },
      },
    },
  },
  "tokens/theme/color/primary.json": {
    color: {
      primary: {
        $type: "color",
        $value: "{color.blue.vivid.60}",
        $description: "Main brand color.",
        ...uswds({ tier: "theme", sassVariable: "$theme-color-primary" }),
      },
    },
  },
  "tokens/component/button/button.json": {
    button: {
      background: {
        $type: "color",
        $value: "{color.primary}",
        ...uswds({ tier: "component", sassVariable: "$theme-button-background-color" }),
      },
    },
  },
};

let root: string;
let tokens: Map<string, DtcgToken>;

beforeAll(async () => {
  root = await writeJsonTree(TREE);
  tokens = (await loadDtcgTokens(root))!;
});

afterAll(() => rm(root, { recursive: true, force: true }));

describe("loadDtcgTokens", () => {
  it("returns null when no root is configured", async () => {
    expect(await loadDtcgTokens(undefined)).toBeNull();
  });

  it("rejects a root without a tokens directory, naming the path it tried", async () => {
    await expect(loadDtcgTokens(`${root}/tokens/system`)).rejects.toThrow(
      `${root}/tokens/system/tokens`,
    );
  });

  it("keys every token by its dot path, across files and nested groups", () => {
    expect([...tokens.keys()].sort()).toEqual([
      "button.background",
      "color.blue.60",
      "color.blue.vivid.60",
      "color.primary",
      "column-gap.05",
      "shadow.1",
      "spacing.05",
      "spacing.1",
    ]);
  });

  it("flattens the uswds extension fields and the inherited group type", () => {
    expect(tokens.get("spacing.05")).toEqual({
      path: "spacing.05",
      type: "dimension",
      tier: "system",
      value: { value: 0.25, unit: "rem" },
      formula: "grid-base * 0.5",
    });
  });

  it.each([
    ["inherits a type set two groups up", "color.blue.vivid.60", "color"],
    ["prefers the token's own type over its group's", "spacing.1", "number"],
  ])("%s", (_, tokenPath, type) => {
    expect(tokens.get(tokenPath)?.type).toBe(type);
  });

  it("keeps the map key of a token that only exists as a Sass map entry", () => {
    expect(tokens.get("column-gap.05")).toMatchObject({
      sassVariable: "$system-column-gaps",
      sassKey: "05",
    });
  });

  it("resolves an alias chain to the final value and keeps the immediate target", () => {
    expect(tokens.get("button.background")).toMatchObject({
      value: { hex: "#0050d8" },
      aliasOf: "color.primary",
      sassVariable: "$theme-button-background-color",
    });
  });

  it("resolves aliases nested inside composite values", () => {
    expect(tokens.get("shadow.1")).toMatchObject({
      value: { blur: { value: 0.25, unit: "rem" }, colors: [{ hex: "#005ea2" }] },
    });
    expect(tokens.get("shadow.1")?.aliasOf).toBeUndefined();
  });

  it("treats a string that only contains braces as a literal, not an alias", async () => {
    const dir = await tempPackage({ "tokens/x.json": { a: { $value: "see {b} here" } } });

    expect((await loadDtcgTokens(dir))?.get("a")?.value).toBe("see {b} here");
  });

  it("keeps the description", () => {
    expect(tokens.get("color.primary")?.description).toBe("Main brand color.");
  });

  it.each([
    ["a missing target", { a: { $value: "{nope}" } }, "a: alias {nope} has no target"],
    [
      "a missing target inside a composite value",
      { a: { $value: { blur: "{nope}" } } },
      "a: alias {nope} has no target",
    ],
    ["a cycle", { a: { $value: "{b}" }, b: { $value: "{a}" } }, "alias cycle"],
  ])("rejects %s", async (_, json, message) => {
    await expect(loadDtcgTokens(await tempPackage({ "tokens/x.json": json }))).rejects.toThrow(
      message,
    );
  });

  it("rejects a path defined in two files, naming both", async () => {
    const dir = await tempPackage({
      "tokens/a.json": { color: { x: { $value: "#111" } } },
      "tokens/b.json": { color: { x: { $value: "#222" } } },
    });

    await expect(loadDtcgTokens(dir)).rejects.toThrow(
      "color.x is defined in both a.json and b.json",
    );
  });

  it("names the file that isn't valid JSON", async () => {
    const dir = await writeTree({ "tokens/broken.json": "{ nope" });
    onTestFinished(() => rm(dir, { recursive: true, force: true }));

    await expect(loadDtcgTokens(dir)).rejects.toThrow("broken.json");
  });
});
