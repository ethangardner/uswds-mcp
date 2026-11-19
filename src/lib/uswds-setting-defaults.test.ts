import { describe, it, expect, vi } from "vitest";

vi.mock("./git-source.js", () => ({
  getSourceRef: vi.fn(async () => "v9.9.9"),
  listSourceFiles: vi.fn(async () => [
    "packages/uswds-core/src/styles/settings/_settings-color.scss",
    "packages/uswds-core/src/styles/settings/_settings-components.scss",
    "packages/uswds-core/src/styles/settings/README.md",
  ]),
  readSourceFile: vi.fn(
    async (p: string) =>
      ({
        "_settings-color.scss": '$theme-color-primary: "blue-60v" !default;\n',
        "_settings-components.scss": "$theme-megamenu-columns: 3 !default;\n",
        "README.md": "$theme-from-docs: 1 !default;\n",
      })[p.split("/").pop()!],
  ),
}));

const { parseSettingDefaults, loadSettingDefaults } = await import("./uswds-setting-defaults.js");
const { getSourceRef, listSourceFiles, readSourceFile } = await import("./git-source.js");

describe("parseSettingDefaults", () => {
  it("reads each `$var: value !default;` declaration as written", () => {
    const scss = [
      "// Theme color settings",
      '$theme-color-primary: "blue-60v" !default;',
      "$theme-input-tile-border-width:   2px    !default;",
      "$theme-site-margins-width: 4 !default; // trailing comment",
      "$not-a-default: 1;",
      "$theme-utility-breakpoints: (",
      '  "card": false,',
      ") !default;",
    ].join("\n");

    expect(parseSettingDefaults(scss)).toEqual(
      new Map([
        ["$theme-color-primary", '"blue-60v"'],
        ["$theme-input-tile-border-width", "2px"],
        ["$theme-site-margins-width", "4"],
        ["$theme-utility-breakpoints", '(\n  "card": false,\n)'],
      ]),
    );
  });
});

describe("loadSettingDefaults", () => {
  it("merges every _settings-*.scss file at the source ref", async () => {
    expect(await loadSettingDefaults()).toEqual(
      new Map([
        ["$theme-color-primary", '"blue-60v"'],
        ["$theme-megamenu-columns", "3"],
      ]),
    );
  });

  it("rejects a ref with no settings, naming the ref, instead of caching nothing", async () => {
    vi.mocked(getSourceRef).mockResolvedValue("v2.13.3");
    vi.mocked(listSourceFiles).mockResolvedValueOnce([]);

    await expect(loadSettingDefaults()).rejects.toThrow("v2.13.3");
    expect((await loadSettingDefaults()).size).toBe(2);
  });

  it("reads the two settings files once per ref", async () => {
    const readsAt = async (ref: string) => {
      vi.mocked(getSourceRef).mockResolvedValue(ref);
      vi.mocked(readSourceFile).mockClear();
      await loadSettingDefaults();
      await loadSettingDefaults();
      return vi.mocked(readSourceFile).mock.calls.length;
    };

    expect(await readsAt("v1.0.0")).toBe(2);
    expect(await readsAt("v2.0.0")).toBe(2);
    expect(await readsAt("v1.0.0")).toBe(0);
  });
});
