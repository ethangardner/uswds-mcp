/**
 * Find an item in `items` by any of the names a caller might use for it, ignoring case: the map
 * key itself first, then every alias `namesFor` derives for each item.
 *
 * @param items - The store's items, keyed by their canonical slug (already lowercase).
 * @param name - The name the caller passed.
 * @param namesFor - Every name an item answers to, derived from the item itself.
 * @returns The item, or undefined when no item answers to the name.
 */
export function findByName<T>(
  items: Map<string, T>,
  name: string,
  namesFor: (item: T) => string[],
): T | undefined {
  const wanted = name.toLowerCase();
  return (
    items.get(wanted) ??
    [...items.values()].find((item) => namesFor(item).some((n) => n.toLowerCase() === wanted))
  );
}
