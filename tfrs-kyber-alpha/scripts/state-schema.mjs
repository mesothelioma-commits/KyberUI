/**
 * F1: opt-in schema migration contract for existing Kyber-managed data.
 * Version zero means a known, unversioned legacy record. No automatic hooks,
 * bulk migrations, change to existing rules, or implicit actor creation.
 */
import {
  copySnapshot, snapshotsEqual, targetDescriptor, createMutationPreview,
  applyMutationPreview, MutationSafetyError
} from './mutation-safety.mjs';

export const KYBER_NAMESPACE = 'tfrs-kyber-alpha';
export const STATE_SCHEMAS = Object.freeze({
  'pc-force': Object.freeze({version: 1, field: 'schemaVersion', type: 'character'}),
  'workshop-weapon': Object.freeze({version: 1, field: 'workshopSchemaVersion', type: 'weapon'})
});

function definition(domain) {
  if (!Object.hasOwn(STATE_SCHEMAS, domain)) throw Error('Unknown Kyber state domain');
  return STATE_SCHEMAS[domain];
}

function stateFor(document, domain) {
  const schema = definition(domain);
  if (document?.type !== schema.type) return null;
  if (domain === 'pc-force') {
    const saved = document.getFlag?.(KYBER_NAMESPACE, 'forceState') ?? document.flags?.[KYBER_NAMESPACE]?.forceState;
    if (saved == null) return null; // No Force state: do not enable or initialize it.
    return copySnapshot(saved);
  }
  const flags = document.toObject?.().flags?.[KYBER_NAMESPACE] ?? document.flags?.[KYBER_NAMESPACE] ?? {};
  const snapshot = copySnapshot(flags);
  const managed = snapshot.workshopManaged === true || snapshot.workshopConverted === true ||
    (typeof snapshot.starterKey === 'string' && snapshot.starterKey.length > 0);
  return managed ? snapshot : null; // A generic Kyber-trait weapon is NOT Workshop-managed.
}

function versionOf(snapshot, schema) {
  const value = snapshot[schema.field];
  if (value === undefined) return 0;
  if (!Number.isInteger(value) || value < 0) throw Error('Invalid Kyber managed-state schema version');
  if (value > schema.version) throw Error('Future Kyber managed-state version is unsupported');
  return value;
}

/** Pure additive legacy upgrade; no approved fields are changed or removed. */
function nextVersion(domain, old, version) {
  if (version !== 0) throw Error(`No registered upgrade for ${domain} v${version}`);
  const schema = definition(domain);
  return {...old, [schema.field]: 1};
}

export function planStateMigration(document, domain) {
  const schema = definition(domain);
  let snapshot;
  try { snapshot = stateFor(document, domain); }
  catch (error) { return {domain, status: 'blocked', reason: error.message, preview: null}; }
  if (snapshot === null) return {domain, status: 'not-managed', preview: null};
  let version;
  try { version = versionOf(snapshot, schema); }
  catch (error) { return {domain, status: 'blocked', reason: error.message, preview: null}; }
  if (version === schema.version) return {domain, status: 'current', currentVersion: version, preview: null};
  let after = copySnapshot(snapshot), next = version;
  while (next < schema.version) {
    after = nextVersion(domain, after, next);
    next++;
  }
  const scope = domain === 'pc-force' ? 'actor' : document.parent ? 'actor-item' : 'world-item';
  const preview = createMutationPreview({operation: `migrate-${domain}`, scope,
    target: targetDescriptor(document, scope), before: snapshot, after});
  return {domain, status: 'ready', currentVersion: version, targetVersion: next, preview};
}

/**
 * Deliberately not exposed on game.modules[].api or triggered by any lifecycle hook.
 * Future GM UI must present the exact preview and require explicit consent.
 * Only the version field is written; all existing game mechanics/data are preserved.
 */
export async function applyStateMigration(plan, {confirmed = false, resolveTarget} = {}) {
  if (plan?.status !== 'ready' || !plan.preview) throw Error('A ready migration preview is required');
  if (!globalThis.game?.user?.isGM) {
    throw new MutationSafetyError('PERMISSION_DENIED', 'Only the GM can migrate Kyber-managed data');
  }
  if (typeof resolveTarget !== 'function') throw Error('Explicit document resolver required');
  const domain = plan.domain, schema = definition(domain);
  return applyMutationPreview(plan.preview, {
    confirmed, resolveTarget,
    authorize: document => globalThis.game?.user?.isGM === true && document.type === schema.type,
    readSnapshot: document => stateFor(document, domain),
    writeSnapshot: async (document, expected) => {
      // Reject forged previews: never permit a migration to rewrite rule data.
      const fresh = stateFor(document, domain);
      const from = versionOf(fresh, schema);
      if (from !== plan.currentVersion || !snapshotsEqual(fresh, plan.preview.before) ||
          !snapshotsEqual(expected, nextVersion(domain, fresh, from))) {
        throw new MutationSafetyError('STALE_PREVIEW', 'Migration preview is stale or modified');
      }
      if (domain === 'pc-force') await document.setFlag(KYBER_NAMESPACE, 'forceState', expected);
      else await document.setFlag(KYBER_NAMESPACE, schema.field, schema.version);
    }
  });
}
