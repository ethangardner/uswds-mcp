import { readSourceFile, getSourceRef, SourceFileNotFoundError } from "./git-source.js";
import { textResult, errorResult, type ToolResult } from "./tool-result.js";

/**
 * Read a file from the USWDS source tree and format it as a labeled text
 * result, or an error result if the path doesn't exist at the resolved ref.
 */
export async function readSourceFileResult(relPath: string): Promise<ToolResult> {
  try {
    const content = await readSourceFile(relPath);
    const ref = await getSourceRef();
    return textResult(`# ${relPath}  (USWDS source @ ${ref})\n\n${content}`);
  } catch (err) {
    if (err instanceof SourceFileNotFoundError) return errorResult(err.message);
    throw err;
  }
}
