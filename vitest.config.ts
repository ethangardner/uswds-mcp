import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Agent worktrees under .claude/ are other checkouts of this repo. Without this, a local run
    // also runs their tests and reports their counts as this checkout's.
    exclude: [...configDefaults.exclude, ".claude/**"],
  },
});
