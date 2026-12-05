/** Pure combat-sync exclusion for edits ONLY to blade appearance configuration.
 * Any ambiguous/mixed change stays on the existing combat sync path.
 */
const ROOT = 'flags.tfrs-kyber-alpha.bladeLighting';
const BOOKKEEPING = new Set(['_id']);
export function isLightingOnlyItemUpdate(change) {
  if (!change || typeof change !== 'object' || Array.isArray(change)) return false;
  const paths = [];
  const walk = (value, prefix = '') => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {paths.push(prefix); return;}
    const keys = Object.keys(value);
    if (!keys.length) {paths.push(prefix); return;}
    for (const key of keys) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') {paths.push('invalid'); continue;}
      const path = prefix ? `${prefix}.${key}` : key;
      if (BOOKKEEPING.has(path)) continue;
      walk(value[key], path);
    }
  };
  walk(change);
  return paths.length > 0 && paths.every(path => path === ROOT || path.startsWith(`${ROOT}.`));
}
