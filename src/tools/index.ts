import { getComponentTool } from "./get-component.js";
import { getComponentMarkupTool } from "./get-component-markup.js";
import { getTemplateTool } from "./get-template.js";
import { getTemplateMarkupTool } from "./get-template-markup.js";
import { getPatternTool } from "./get-pattern.js";
import { getUtilityTool } from "./get-utility.js";
import { getDesignTokensTool } from "./get-design-tokens.js";
import { searchTool } from "./search.js";
import { getColorGuidanceTool } from "./get-color-guidance.js";
import type { defineTool } from "../lib/tool-schema.js";

/** A tool as the server sees it; build one with `defineTool`. */
export type Tool = ReturnType<typeof defineTool>;

export const TOOLS: Tool[] = [
  getComponentTool,
  getComponentMarkupTool,
  getTemplateTool,
  getTemplateMarkupTool,
  getPatternTool,
  getUtilityTool,
  getDesignTokensTool,
  getColorGuidanceTool,
  searchTool,
];
