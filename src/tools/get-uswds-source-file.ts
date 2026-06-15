import { z } from "zod";
import type { ContentStore } from "../types.js";
import { textResult, errorResult } from "../lib/tool-result.js";
import { readSourceFile, getSourceRef, SourceFileNotFoundError } from "../lib/git-source.js";

const schema = z.object({
  path: z.string().describe(
    "File path within the USWDS repo, e.g. 'packages/usa-accordion/src/styles/_usa-accordion.scss' or " +
    "'packages/usa-accordion/src/index.js'. Use list_uswds_source or get_component_source to find paths."
  ),
});

export const getUswdsSourceFileTool = {
  name: "get_uswds_source_file",
  description:
    "Get the raw content of a single file from the USWDS source code, pinned to the latest stable release " +
    "regardless of the locally checked-out branch. Use for SCSS partials, JS behaviors, Twig templates, design token JSON, etc.",
  inputSchema: {
    type: "object" as const,
    properties: {
      path: {
        type: "string",
        description: "File path within the USWDS repo, e.g. 'packages/usa-accordion/src/styles/_usa-accordion.scss'.",
      },
    },
    required: ["path"],
  },
  async handler(args: unknown, _store: ContentStore) {
    const { path: relPath } = schema.parse(args);

    try {
      const content = await readSourceFile(relPath);
      const ref = await getSourceRef();
      return textResult(`# ${relPath}  (USWDS source @ ${ref})\n\n${content}`);
    } catch (err) {
      if (err instanceof SourceFileNotFoundError) return errorResult(err.message);
      throw err;
    }
  },
};
