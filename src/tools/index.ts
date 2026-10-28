import { listComponentsTool } from "./list-components.js";
import { getComponentTool } from "./get-component.js";
import { getComponentMarkupTool } from "./get-component-markup.js";
import { listPatternsTool } from "./list-patterns.js";
import { getPatternTool } from "./get-pattern.js";
import { listUtilitiesTool } from "./list-utilities.js";
import { getUtilityTool } from "./get-utility.js";
import { listSettingsTool } from "./list-settings.js";
import { getSettingsTool } from "./get-settings.js";
import { getDesignTokensTool } from "./get-design-tokens.js";
import { searchTool } from "./search.js";
import { listUswdsSourceTool } from "./list-uswds-source.js";
import { getUswdsSourceFileTool } from "./get-uswds-source-file.js";
import { searchUswdsSourceTool } from "./search-uswds-source.js";
import { getComponentSourceTool } from "./get-component-source.js";
import { getSetupTool } from "./get-setup.js";
import { checkContrastTool } from "./check-contrast.js";
import { getIconRecolorabilityTool } from "./get-icon-recolorability.js";
import { validateMarkupTool } from "./validate-markup.js";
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
  /** JSON Schema for `structuredContent`; MCP requires `type: "object"` at the root. */
  outputSchema?: { type: "object"; [key: string]: unknown };
  handler(args: unknown, store: ContentStore): ToolResult | Promise<ToolResult>;
}

export const TOOLS: Tool[] = [
  listComponentsTool,
  getComponentTool,
  getComponentMarkupTool,
  getSetupTool,
  listPatternsTool,
  getPatternTool,
  listUtilitiesTool,
  getUtilityTool,
  listSettingsTool,
  getSettingsTool,
  getDesignTokensTool,
  searchTool,
  listUswdsSourceTool,
  getUswdsSourceFileTool,
  searchUswdsSourceTool,
  getComponentSourceTool,
  checkContrastTool,
  getIconRecolorabilityTool,
  validateMarkupTool,
];

/** The `tools/list` entry for a tool. `outputSchema` is included only when the tool defines one. */
export function toListedTool({ name, description, inputSchema, outputSchema }: Tool) {
  return { name, description, inputSchema, ...(outputSchema ? { outputSchema } : {}) };
}
