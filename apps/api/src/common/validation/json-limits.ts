interface JsonLimits {
  depth: number;
  nodes: number;
  entries: number;
}

export const REQUEST_JSON_LIMITS = { depth: 32, nodes: 20_000, entries: 1024 } as const;
export const MAX_VALIDATION_ISSUES = 12;

/** Bounds traversal before DTO transforms, schema validation or rule evaluation. */
export function fitsJsonLimits(value: unknown, limits: JsonLimits): boolean {
  const pending = [{ value, depth: 0 }];
  let nodes = 1;
  for (let entry = pending.pop(); entry; entry = pending.pop()) {
    if (entry.value === null || typeof entry.value !== 'object') continue;

    const children: unknown[] = Array.isArray(entry.value) ? entry.value : Object.values(entry.value);
    if (children.length === 0) continue;
    nodes += children.length;
    if (entry.depth >= limits.depth || children.length > limits.entries || nodes > limits.nodes) return false;
    for (const child of children) pending.push({ value: child, depth: entry.depth + 1 });
  }
  return true;
}
