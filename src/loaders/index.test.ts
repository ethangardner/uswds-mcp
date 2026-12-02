import { describe, it, expect, vi, beforeEach } from "vitest";
import type { ColorGuidance, Component } from "../types.js";

vi.mock("./components.js", () => ({ loadComponents: vi.fn() }));
vi.mock("./templates.js", () => ({ loadTemplates: vi.fn() }));
vi.mock("./patterns.js", () => ({ loadPatterns: vi.fn() }));
vi.mock("./utilities.js", () => ({ loadUtilities: vi.fn() }));
vi.mock("./tokens.js", () => ({ loadTokens: vi.fn() }));
vi.mock("./color-guidance.js", () => ({ loadColorGuidance: vi.fn() }));
vi.mock("../lib/search-index.js", () => ({ buildSearchIndex: vi.fn(() => []) }));

const { loadComponents } = await import("./components.js");
const { loadTemplates } = await import("./templates.js");
const { loadPatterns } = await import("./patterns.js");
const { loadUtilities } = await import("./utilities.js");
const { loadTokens } = await import("./tokens.js");
const { loadColorGuidance } = await import("./color-guidance.js");
const { buildSearchIndex } = await import("../lib/search-index.js");
const { loadAllContent } = await import("./index.js");

describe("loadAllContent — one bad category must not take down the whole store", () => {
  beforeEach(() => {
    vi.mocked(loadComponents).mockResolvedValue(
      new Map<string, Component>([["banner", { slug: "banner" } as Component]]),
    );
    vi.mocked(loadTemplates).mockResolvedValue(new Map());
    vi.mocked(loadPatterns).mockRejectedValue(new Error("malformed pattern content"));
    vi.mocked(loadUtilities).mockResolvedValue(new Map());
    vi.mocked(loadTokens).mockResolvedValue(new Map());
    vi.mocked(loadColorGuidance).mockResolvedValue(new Map());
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

  it("still resolves if every category fails (nothing left to serve)", async () => {
    vi.mocked(loadComponents).mockRejectedValue(new Error("boom"));
    vi.mocked(loadTemplates).mockRejectedValue(new Error("boom"));
    vi.mocked(loadUtilities).mockRejectedValue(new Error("boom"));
    vi.mocked(loadColorGuidance).mockRejectedValue(new Error("boom"));

    const store = await loadAllContent();
    // Even in the worst case, loadAllContent resolves with empty categories
    // rather than throwing — the server should still start and report zero
    // content rather than crash outright.
    expect(store.components.size).toBe(0);
    expect(store.patterns.size).toBe(0);
    expect(store.utilities.size).toBe(0);
    expect(store.templates.size).toBe(0);
    expect(store.colorGuidance.size).toBe(0);
  });
});

describe("loadAllContent — color guidance", () => {
  it("puts the loaded pages in the store and passes the same pages to the search index", async () => {
    const pages = new Map([["overview", { slug: "overview" } as ColorGuidance]]);
    vi.mocked(loadColorGuidance).mockResolvedValue(pages);

    const store = await loadAllContent();

    expect(store.colorGuidance).toBe(pages);
    expect(vi.mocked(buildSearchIndex).mock.lastCall?.[0].colorGuidance).toBe(pages);
  });
});

describe("loadAllContent — version", () => {
  it("reports the pinned USWDS version", async () => {
    await expect(loadAllContent()).resolves.toMatchObject({ uswdsVersion: "3.14.0" });
  });
});
