import { z } from "zod";
import type { ContentStore } from "../types.js";
import { jsonResult, errorResult } from "../lib/tool-result.js";
import {
  listSourceEntries,
  listSourceFiles,
  getSourceRef,
  SourceFileNotFoundError,
} from "../lib/git-source.js";

const schema = z.object({
  path: z
    .string()
    .optional()
    .describe(
      "Directory path within the USWDS repo, e.g. 'packages', 'packages/usa-accordion', 'src/stylesheets'. Omit to list the repo root.",
    ),
  recursive: z
    .boolean()
    .optional()
    .default(false)
    .describe(
      "If true, recursively list every file under path (path is required). If false, list only the immediate entries of path.",
    ),
});

export const listUswdsSourceTool = {
  name: "list_uswds_source",
  description:
    "Browse the USWDS source code tree (the @uswds/uswds package, pinned to the latest stable release), " +
    "independent of whatever branch is checked out locally. Use with no path to see top-level directories " +
    "(e.g. 'packages', 'src'). Use path: 'packages' to see all component/utility package names. Use " +
    "recursive: true with a path to get every file under it (e.g. all source files for one component package).",
  inputSchema: {
    type: "object" as const,
    properties: {
      path: {
        type: "string",
        description:
          "Directory path within the USWDS repo, e.g. 'packages' or 'packages/usa-accordion'. Omit for the repo root.",
      },
      recursive: {
        type: "boolean",
        description: "If true, recursively list every file under path (path is required).",
      },
    },
    required: [],
  },
  async handler(args: unknown, _store: ContentStore) {
    const { path: relPath, recursive } = schema.parse(args);

    if (recursive && !relPath) {
      return errorResult("`recursive: true` requires a `path`.");
    }

    try {
      const entries = recursive
        ? await listSourceFiles(relPath!)
        : await listSourceEntries(relPath);
      return jsonResult({
        ref: await getSourceRef(),
        path: relPath ?? "",
        recursive,
        entries,
      });
    } catch (err) {
      if (err instanceof SourceFileNotFoundError) return errorResult(err.message);
      throw err;
    }
  },
};
