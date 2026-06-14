import { listComponentsTool } from "./list-components.js";
import { getComponentTool } from "./get-component.js";
import { listPatternsTool } from "./list-patterns.js";
import { getPatternTool } from "./get-pattern.js";
import { listUtilitiesTool } from "./list-utilities.js";
import { getUtilityTool } from "./get-utility.js";
import { getDesignTokensTool } from "./get-design-tokens.js";
import { searchTool } from "./search.js";
import type { ContentStore } from "../types.js";
import type { ToolResult } from "../lib/tool-result.js";

export interface Tool {
  name: string;
  description: string;
  inputSchema: {
    type: "object";
    properties: Record<string, unknown>;
    required?: string[];
  };
  handler(args: unknown, store: ContentStore): ToolResult;
}

export const TOOLS: Tool[] = [
  listComponentsTool,
  getComponentTool,
  listPatternsTool,
  getPatternTool,
  listUtilitiesTool,
  getUtilityTool,
  getDesignTokensTool,
  searchTool,
];
