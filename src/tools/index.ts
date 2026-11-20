import { getComponentTool } from "./get-component.js";
import { getComponentMarkupTool } from "./get-component-markup.js";
import { getTemplateTool } from "./get-template.js";
import { getTemplateMarkupTool } from "./get-template-markup.js";
import { getPatternTool } from "./get-pattern.js";
import { getUtilityTool } from "./get-utility.js";
import { getDesignTokensTool } from "./get-design-tokens.js";
import { searchTool } from "./search.js";
import { checkContrastTool } from "./check-contrast.js";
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
  handler(args: unknown, store: ContentStore): ToolResult | Promise<ToolResult>;
}

export const TOOLS: Tool[] = [
  getComponentTool,
  getComponentMarkupTool,
  getTemplateTool,
  getTemplateMarkupTool,
  getPatternTool,
  getUtilityTool,
  getDesignTokensTool,
  searchTool,
  checkContrastTool,
];
