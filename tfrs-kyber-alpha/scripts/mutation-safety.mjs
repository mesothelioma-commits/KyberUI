/**
 * Kyber UI shared mutation contract (F2).
 *
 * This is an opt-in building block, not a Foundry hook or an automatic writer.
 * Domain code must supply a scoped snapshot and an explicit write adapter.
 * A successful readback checks the resolved document state, but does not make
 * cross-client writes atomic. Never use this as a replacement for domain rules.
 */

const SCOPES = Object.freeze(['actor', 'actor-item', 'world-item']);
const pendingTargets = new Set(); // One JS client only; NOT a multiplayer lock.

export class MutationSafetyError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'MutationSafetyError';
    this.code = code;
  }
}

function invalid(message) {
  throw new MutationSafetyError('INVALID_PROPOSAL', message);
}

/** Accept only finite, acyclic, plain JSON data. Never silently drop fields. */
export function copySnapshot(value) {
  const seen = new Set();
  function visit(v) {
    if (v === null || typeof v === 'string' || typeof v === 'boolean') return v;
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    if (!v || typeof v !== 'object') invalid('Snapshot contains non-JSON data');
    if (seen.has(v)) invalid('Snapshot contains a cycle');
    if (!Array.isArray(v) && ![Object.prototype, null].includes(Object.getPrototypeOf(v))) {
      invalid('Snapshot must contain plain objects');
    }
    seen.add(v);
    const out = Array.isArray(v) ? [] : {};
    if (Array.isArray(v)) {
      for (let i = 0; i < v.length; i++) {
        if (!Object.hasOwn(v, i)) invalid('Sparse arrays are not valid snapshots');
        out.push(visit(v[i]));
      }
    } else {
      for (const key of Object.keys(v)) {
        if (['__proto__', 'constructor', 'prototype'].includes(key)) invalid('Unsafe snapshot key');
        out[key] = visit(v[key]);
      }
    }
    seen.delete(v);
    return out;
  }
  return visit(value);
}

function ordered(v) {
  if (Array.isArray(v)) return v.map(ordered);
  if (v !== null && typeof v === 'object') {
    const out = {};
    for (const key of Object.keys(v).sort()) out[key] = ordered(v[key]);
    return out;
  }
  return v;
}

export function snapshotsEqual(a, b) {
  return JSON.stringify(ordered(copySnapshot(a))) === JSON.stringify(ordered(copySnapshot(b)));
}

const pathSegment = x => String(x).replace(/~/g, '~0').replace(/\//g, '~1');
/** JSON-pointer field paths; arrays are treated as atomic values. */
export function changedPaths(before, after) {
  const a = copySnapshot(before), b = copySnapshot(after), changes = [];
  function walk(left, right, path) {
    if (JSON.stringify(ordered(left)) === JSON.stringify(ordered(right))) return;
    if (left !== null && right !== null && !Array.isArray(left) && !Array.isArray(right)
        && typeof left === 'object' && typeof right === 'object') {
      for (const key of new Set([...Object.keys(left), ...Object.keys(right)].sort())) {
        const next = `${path}/${pathSegment(key)}`;
        if (!Object.hasOwn(left, key) || !Object.hasOwn(right, key)) changes.push(next);
        else walk(left[key], right[key], next);
      }
      return;
    }
    changes.push(path || '/');
  }
  walk(a, b, '');
  return changes;
}

function freezeDeep(value) {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freezeDeep(child);
    Object.freeze(value);
  }
  return value;
}

export function targetDescriptor(document, scope) {
  if (!SCOPES.includes(scope)) invalid('Unrecognized mutation scope');
  if (!document || typeof document.uuid !== 'string' || !document.uuid ||
      typeof document.id !== 'string' || !document.id || !document.type) {
    invalid('A real target UUID, document ID and type are required');
  }
  const parentUuid = document.parent?.uuid ?? null;
  if (scope === 'actor-item' && !parentUuid) invalid('An actor-owned item is required');
  if (scope === 'world-item' && parentUuid) invalid('Expected a World Item, not an embedded item');
  return freezeDeep({uuid: document.uuid, id: document.id, type: document.type, parentUuid});
}

export function createMutationPreview({operation, scope, target, before, after}) {
  if (typeof operation !== 'string' || !/^[a-z][a-z0-9-]{0,79}$/.test(operation)) {
    invalid('Use a stable, hyphenated operation identifier');
  }
  if (!SCOPES.includes(scope)) invalid('Unrecognized mutation scope');
  if (!target || typeof target.uuid !== 'string' || !target.uuid ||
      typeof target.id !== 'string' || !target.id || typeof target.type !== 'string' ||
      (target.parentUuid !== null && typeof target.parentUuid !== 'string')) {
    invalid('Invalid target descriptor');
  }
  if (scope === 'actor-item' && !target.parentUuid) invalid('Embedded item parent is required');
  if (scope === 'world-item' && target.parentUuid) invalid('World Item cannot have a parent');
  const oldState = copySnapshot(before), newState = copySnapshot(after);
  return freezeDeep({operation, scope, target: copySnapshot(target), before: oldState,
    after: newState, changedPaths: changedPaths(oldState, newState)});
}


/**
 * Build a reverse preview for domain-managed undo, guarded against newer edits.
 * The caller remains responsible for persisting history and authorizing undo.
 */
export function reversalPreview(original) {
  const checked = createMutationPreview(original);
  if (!snapshotsEqual(checked, original)) invalid('Invalid original preview');
  return createMutationPreview({operation: `undo-${checked.operation}`, scope: checked.scope,
    target: checked.target, before: checked.after, after: checked.before});
}

function assertTarget(document, target) {
  if (document?.uuid !== target.uuid || document?.id !== target.id ||
      document?.type !== target.type || (document?.parent?.uuid ?? null) !== target.parentUuid) {
    throw new MutationSafetyError('TARGET_CHANGED', 'The target document is missing or no longer matches the preview');
  }
}

/**
 * Explicitly confirmed guarded write. Callers must provide ALL adapters.
 * readSnapshot must return a minimal, JSON-only authoritative snapshot.
 * Writes are NOT attempted on stale previews. Failed readback is surfaced,
 * never misreported as success or automatically rolled back.
 */
export async function applyMutationPreview(preview, {
  confirmed = false, resolveTarget, readSnapshot, writeSnapshot, authorize
} = {}) {
  if (!confirmed) throw new MutationSafetyError('CONFIRMATION_REQUIRED', 'Explicit approval of this preview is required');
  if (typeof resolveTarget !== 'function' || typeof readSnapshot !== 'function' ||
      typeof writeSnapshot !== 'function' || typeof authorize !== 'function') {
    invalid('Target, read, write and authorization adapters are all required');
  }
  const expected = createMutationPreview(preview);
  if (!snapshotsEqual(expected, preview)) invalid('Preview data does not match its stated changed paths');
  const key = expected.target.uuid;
  if (pendingTargets.has(key)) throw new MutationSafetyError('BUSY', 'Another local edit is already underway for this target');
  pendingTargets.add(key);
  try {
    const document = await resolveTarget(expected.target);
    assertTarget(document, expected.target);
    if (await authorize(document, expected) !== true) {
      throw new MutationSafetyError('PERMISSION_DENIED', 'The current user is not authorized for this change');
    }
    const current = await readSnapshot(document);
    if (!snapshotsEqual(current, expected.before)) {
      throw new MutationSafetyError('STALE_PREVIEW', 'The target changed since the preview; review again');
    }
    if (!expected.changedPaths.length) return {status: 'unchanged', verified: true, changedPaths: []};
    await writeSnapshot(document, copySnapshot(expected.after), expected);
    const reloaded = await resolveTarget(expected.target);
    assertTarget(reloaded, expected.target);
    if (!snapshotsEqual(await readSnapshot(reloaded), expected.after)) {
      throw new MutationSafetyError('READBACK_MISMATCH', 'Write completed but readback differs; inspect before retrying');
    }
    return {status: 'applied', verified: true, changedPaths: [...expected.changedPaths]};
  } finally {
    pendingTargets.delete(key);
  }
}
