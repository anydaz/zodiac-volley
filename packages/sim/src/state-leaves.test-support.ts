// Test helper: enumerates every primitive in a state so tests can prove clone and hash cover
// each field, including ones added later.

type Leaf = { path: string; get(): unknown; set(value: unknown): void };

/** Every primitive value reachable from `root`, as settable paths. */
export function leavesOf(root: object): Leaf[] {
  const leaves: Leaf[] = [];
  const walk = (node: Record<string, unknown> | unknown[], path: string): void => {
    // Tests may iterate keys: the order doesn't affect any result here.
    // eslint-disable-next-line no-restricted-properties
    for (const key of Object.keys(node)) {
      const holder = node as Record<string, unknown>;
      const value = holder[key];
      const at = `${path}.${key}`;
      if (value !== null && typeof value === 'object') {
        walk(value as Record<string, unknown>, at);
      } else {
        leaves.push({ path: at, get: () => holder[key], set: (v) => (holder[key] = v) });
      }
    }
  };
  walk(root as Record<string, unknown>, '$');
  return leaves;
}

/** A different value of the same type, for proving a leaf matters. */
export function changed(value: unknown): unknown {
  if (typeof value === 'number') return value + 1;
  if (typeof value === 'boolean') return !value;
  if (typeof value === 'string') return `${value}-changed`;
  return 0; // null → a number
}
