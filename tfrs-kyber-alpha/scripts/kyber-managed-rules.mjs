/**
 * Stored-source comparisons for Kyber-owned PF2e Rule Elements.
 *
 * Native PF2e documents can expose prepared/transformed values through
 * item.system.  For synchronization/readback, inspect the Foundry document's
 * persisted source (Document.toObject(true)) whenever possible.
 *
 * We ignore ONLY object property insertion order; array order and the full
 * value/shape of each rule remain significant. No extra or missing rule
 * element properties are implicitly considered safe.
 */
export function storedItemSystem(item) {
  if (typeof item?.toObject === 'function') {
    const source = item.toObject(true);
    if (source?.system && typeof source.system === 'object') return source.system;
  }
  return item?.system ?? {};
}

export function storedKyberRules(item) {
  const rules = storedItemSystem(item)?.rules;
  return Array.isArray(rules) ? rules : [];
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  }
  return value;
}

/** Strict deep rule equality, except for irrelevant JSON object key order. */
export function kyberRulesEqual(left, right) {
  return JSON.stringify(canonical(left)) === JSON.stringify(canonical(right));
}
