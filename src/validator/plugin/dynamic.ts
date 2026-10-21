/**
 * Stands in for each character of a template expression (`${…}`) in Lit markup, so the HTML
 * keeps the source's offsets. U+2060 WORD JOINER: not whitespace, not markup. It is invisible, so
 * it is written as an escape; a literal would be indistinguishable from an empty string in
 * editors and diffs.
 */
export const PLACEHOLDER = "\u2060";

/**
 * Whether an attribute value (or class token) came from a template expression, so its runtime
 * value is unknown. Every rule that reads attribute values skips dynamic ones rather than guess.
 * Plain HTML never contains the placeholder in practice.
 */
export function isDynamic(value: string): boolean {
  return value.includes(PLACEHOLDER);
}
