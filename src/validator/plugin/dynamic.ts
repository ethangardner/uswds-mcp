/**
 * Whether an attribute value came from a template expression (Lit `${…}`), so its runtime value
 * is unknown. Every rule that reads attribute values skips dynamic ones rather than guess.
 * Plain HTML has no expressions; the Lit frontend (#54) makes this return true for them.
 */
export function isDynamic(_value: string): boolean {
  return false;
}
