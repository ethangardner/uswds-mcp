import { listComponentsTool } from "./list-components.js";
import { getComponentTool } from "./get-component.js";
import { getComponentMarkupTool } from "./get-component-markup.js";
import { listTemplatesTool } from "./list-templates.js";
import { getTemplateTool } from "./get-template.js";
import { getTemplateMarkupTool } from "./get-template-markup.js";
import { listPatternsTool } from "./list-patterns.js";
import { getPatternTool } from "./get-pattern.js";
import { listUtilitiesTool } from "./list-utilities.js";
import { getUtilityTool } from "./get-utility.js";
import { listSettingsTool } from "./list-settings.js";
import { getSettingsTool } from "./get-settings.js";
import { getDesignTokensTool } from "./get-design-tokens.js";
import { getDtcgTokensTool } from "./get-dtcg-tokens.js";
import { getTokenOverridesTool } from "./get-token-overrides.js";
import { searchTool } from "./search.js";
import { listUswdsSourceTool } from "./list-uswds-source.js";
import { getUswdsSourceFileTool } from "./get-uswds-source-file.js";
import { searchUswdsSourceTool } from "./search-uswds-source.js";
import { getComponentSourceTool } from "./get-component-source.js";
import { getSetupTool } from "./get-setup.js";
import { checkContrastTool } from "./check-contrast.js";
import { getIconRecolorabilityTool } from "./get-icon-recolorability.js";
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
  listComponentsTool,
  getComponentTool,
  getComponentMarkupTool,
  listTemplatesTool,
  getTemplateTool,
  getTemplateMarkupTool,
  getSetupTool,
  listPatternsTool,
  getPatternTool,
  listUtilitiesTool,
  getUtilityTool,
  listSettingsTool,
  getSettingsTool,
  getDesignTokensTool,
  getDtcgTokensTool,
  getTokenOverridesTool,
  searchTool,
  listUswdsSourceTool,
  getUswdsSourceFileTool,
  searchUswdsSourceTool,
  getComponentSourceTool,
  checkContrastTool,
  getIconRecolorabilityTool,
];
