/**
 * Stands in for each character of a template expression (`${…}`) in Lit markup, so the HTML
 * keeps the source's offsets. U+2060 WORD JOINER: invisible, not whitespace, not markup.
 */
export const PLACEHOLDER = "⁠";

/**
 * Whether an attribute value (or class token) came from a template expression, so its runtime
 * value is unknown. Every rule that reads attribute values skips dynamic ones rather than guess.
 * Plain HTML never contains the placeholder in practice.
 */
export function isDynamic(value: string): boolean {
  return value.includes(PLACEHOLDER);
}
