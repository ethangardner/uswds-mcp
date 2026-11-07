/**
 * Run `work` once per `key`, sharing its promise with every caller while it is pending and after
 * it resolves. A rejection is forgotten, so the next call retries instead of replaying the error.
 *
 * @param cache - Where promises are kept; one map per kind of work.
 */
export function memo<T>(
  cache: Map<string, Promise<T>>,
  key: string,
  work: () => Promise<T>,
): Promise<T> {
  let p = cache.get(key);
  if (!p) {
    p = work();
    cache.set(key, p);
    p.catch(() => cache.delete(key));
  }
  return p;
}
