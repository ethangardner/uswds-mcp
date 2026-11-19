import { describe, it, expect, vi, afterEach } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("USWDS_DTCG_TOKENS_ROOT", () => {
  it.each([
    ["/pkg", "/pkg"],
    ["", undefined],
  ])("reads %j as %j", async (value, expected) => {
    vi.stubEnv("USWDS_DTCG_TOKENS_ROOT", value);

    expect((await import("./config.js")).USWDS_DTCG_TOKENS_ROOT).toBe(expected);
  });
});
