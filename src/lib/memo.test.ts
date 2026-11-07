import { describe, it, expect, vi } from "vitest";
import { memo } from "./memo.js";

describe("memo", () => {
  it("runs the work once per key while it is pending or has resolved", async () => {
    const cache = new Map<string, Promise<number>>();
    const work = vi.fn(async () => 1);

    await Promise.all([memo(cache, "a", work), memo(cache, "a", work)]);
    await memo(cache, "a", work);

    expect(work).toHaveBeenCalledTimes(1);
  });

  it("forgets a rejection, so the next call retries", async () => {
    const cache = new Map<string, Promise<number>>();
    const work = vi.fn().mockRejectedValueOnce(new Error("boom")).mockResolvedValueOnce(2);

    await expect(memo(cache, "a", work)).rejects.toThrow("boom");
    await expect(memo(cache, "a", work)).resolves.toBe(2);
  });
});
