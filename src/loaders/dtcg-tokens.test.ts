import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { rm } from "node:fs/promises";
import { writeTree } from "../lib/test-support/file-tree.js";
import { loadDtcgTokens } from "./dtcg-tokens.js";
import type { DtcgToken } from "../types.js";

const uswds = (ext: Record<string, string>) => ({ $extensions: { uswds: ext } });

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
  root = await writeTree(
    Object.fromEntries(Object.entries(TREE).map(([file, json]) => [file, JSON.stringify(json)])),
  );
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
      "spacing.05",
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

  it("resolves an alias chain to the final value and keeps the immediate target", () => {
    expect(tokens.get("button.background")).toMatchObject({
      value: { hex: "#0050d8" },
      aliasOf: "color.primary",
      sassVariable: "$theme-button-background-color",
    });
  });

  it("keeps the description", () => {
    expect(tokens.get("color.primary")?.description).toBe("Main brand color.");
  });

  it.each([
    ["a missing target", { a: { $value: "{nope}" } }, "a: alias {nope} has no target"],
    ["a cycle", { a: { $value: "{b}" }, b: { $value: "{a}" } }, "alias cycle"],
  ])("rejects %s", async (_, json, message) => {
    const bad = await writeTree({ "tokens/x.json": JSON.stringify(json) });

    await expect(loadDtcgTokens(bad)).rejects.toThrow(message);
    await rm(bad, { recursive: true, force: true });
  });
});
