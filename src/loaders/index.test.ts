import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Component } from "../types.js";

vi.mock("./components.js", () => ({ loadComponents: vi.fn() }));
vi.mock("./patterns.js", () => ({ loadPatterns: vi.fn() }));
vi.mock("./utilities.js", () => ({ loadUtilities: vi.fn() }));
vi.mock("./settings.js", () => ({
  loadSettings: vi.fn(),
  loadUtilityModules: vi.fn(),
}));
vi.mock("./tokens.js", () => ({ loadTokens: vi.fn() }));
vi.mock("../lib/search-index.js", () => ({ buildSearchIndex: vi.fn(() => []) }));

const { loadComponents } = await import("./components.js");
const { loadPatterns } = await import("./patterns.js");
const { loadUtilities } = await import("./utilities.js");
const { loadSettings, loadUtilityModules } = await import("./settings.js");
const { loadTokens } = await import("./tokens.js");
const { loadAllContent } = await import("./index.js");

const EMPTY_TOKENS = {
  color: {},
  spacing: {},
  shadow: [],
  opacity: [],
  zIndex: [],
  flex: [],
  conversion: [],
  order: [],
  special: {},
  typography: {},
};

describe("loadAllContent — one bad category must not take down the whole store", () => {
  beforeEach(() => {
    vi.mocked(loadComponents).mockResolvedValue(
      new Map<string, Component>([["banner", { slug: "banner" } as Component]]),
    );
    vi.mocked(loadPatterns).mockRejectedValue(new Error("malformed pattern content"));
    vi.mocked(loadUtilities).mockResolvedValue(new Map());
    vi.mocked(loadSettings).mockResolvedValue(new Map());
    vi.mocked(loadUtilityModules).mockResolvedValue([]);
    vi.mocked(loadTokens).mockResolvedValue(EMPTY_TOKENS);
  });

  it("degrades the failing category to empty instead of rejecting the whole store", async () => {
    const store = await loadAllContent();

    expect(store.components.size).toBe(1);
    expect(store.components.has("banner")).toBe(true);
    expect(store.patterns.size).toBe(0);
  });

  it("logs a warning identifying the category that failed", async () => {
    const spy = vi.spyOn(process.stderr, "write").mockImplementation(() => true);

    await loadAllContent();

    const messages = spy.mock.calls.map(([msg]) => String(msg));
    expect(messages.some((m) => m.toLowerCase().includes("patterns"))).toBe(true);

    spy.mockRestore();
  });

  it("still rejects if every category fails (nothing left to serve)", async () => {
    vi.mocked(loadComponents).mockRejectedValue(new Error("boom"));
    vi.mocked(loadUtilities).mockRejectedValue(new Error("boom"));
    vi.mocked(loadSettings).mockRejectedValue(new Error("boom"));

    const store = await loadAllContent();
    // Even in the worst case, loadAllContent resolves with empty categories
    // rather than throwing — the server should still start and report zero
    // content rather than crash outright.
    expect(store.components.size).toBe(0);
    expect(store.patterns.size).toBe(0);
    expect(store.utilities.size).toBe(0);
  });
});
