/**
 * Read-only Kyber bulk reconciliation previews (UX-001 / UX-002).
 * Only approved Kyber training Rule Elements and melee Finesse are examined.
 * Never writes actors, items or settings. The normal per-actor sync remains in main.mjs.
 */
import {storedItemSystem,storedKyberRules,kyberRulesEqual} from './kyber-managed-rules.mjs';

const ID = 'tfrs-kyber-alpha';
const TRAINING_SLUG = 'tfrs-kyber-combat-training';
const TRAINING_NAME = 'Kyber Combat Training';
const LEGACY_NAME = /^TFRS /;
const clone = value => JSON.parse(JSON.stringify(value));
const equal = kyberRulesEqual;
const isKyber = item => item?.type === 'weapon' && (item.system?.traits?.value ?? []).includes('kyber');
const melee = item => item.system?.range?.increment == null && item.system?.range?.max == null &&
  item.system?.rangeIncrement == null && item.system?.category !== 'ranged';
const itemValues = items => Array.isArray(items) ? items : (Array.isArray(items?.contents) ? items.contents : items.filter(() => true));
const training = item => item?.type === 'feat' &&
  (storedItemSystem(item)?.slug === TRAINING_SLUG || item.getFlag?.(ID, 'managed') === true);

/** Captures every input read by the current RC28 per-character synchronizer. */
export function snapshotKyberCharacter(actor) {
  if (actor?.type !== 'character' || !actor.id || !actor.uuid) throw Error('Expected a character with a stable identity');
  const allItems = itemValues(actor.items);
  return clone({
    id: actor.id, uuid: actor.uuid, type: actor.type,
    level: actor.system?.details?.level?.value ?? null,
    attacks: actor.system?.proficiencies?.attacks ?? actor.system?.martial ?? null,
    personal: actor.getFlag?.(ID, 'attackAdjustment') ?? 0,
    feats: allItems.filter(training).map(item => ({
      id: item.id, uuid: item.uuid, name: item.name ?? null, slug: item.system?.slug ?? null,
      managed: item.getFlag?.(ID, 'managed') === true,
      rules: storedKyberRules(item)
    })).sort((a,b) => a.id.localeCompare(b.id)),
    weapons: allItems.filter(isKyber).map(item => ({
      id: item.id, uuid: item.uuid, name: item.name,
      traits: item.system?.traits?.value ?? [],
      range: item.system?.range ?? null,
      rangeIncrement: item.system?.rangeIncrement ?? null,
      category: item.system?.category ?? null
    })).sort((a,b) => a.id.localeCompare(b.id))
  });
}

export function planKyberBulkSync(actors, {enabled, globalAdjustment, makeRules} = {}) {
  if (typeof enabled !== 'boolean' || !Number.isFinite(globalAdjustment) || typeof makeRules !== 'function') {
    throw Error('Kyber bulk preview requires current world settings and the approved rule factory');
  }
  const list = [...actors].filter(a => a.type === 'character').sort((a,b) => a.id.localeCompare(b.id));
  if (new Set(list.map(a => a.id)).size !== list.length) throw Error('Duplicate actor in synchronization preview');
  const entries = list.map(actor => {
    const before = snapshotKyberCharacter(actor);
    const matched = itemValues(actor.items).find(training);
    const desiredRules = enabled ? clone(makeRules(actor,globalAdjustment)) : [];
    const changes = [];
    const blocked = before.feats.length > 1 ? 'Duplicate managed training feats; review before bulk update' : null;
    if (enabled && !matched) {
      changes.push({kind:'create-training', summary:'Create managed Kyber training feat',
        before:'Not present', after:JSON.stringify(desiredRules)});
    } else if (matched && !kyberRulesEqual(storedKyberRules(matched), desiredRules)) {
      changes.push({kind:'update-training', summary:'Update managed proficiency, Resonance and adjustment rules',
        before:JSON.stringify(storedKyberRules(matched)), after:JSON.stringify(desiredRules)});
    }
    if (matched && LEGACY_NAME.test(matched.name ?? '')) {
      changes.push({kind:'rename-training', summary:`Rename managed training feat to ${TRAINING_NAME}`,
        before:matched.name, after:TRAINING_NAME});
    }
    if (enabled) for (const weapon of before.weapons) {
      if (melee({system:weapon}) && !weapon.traits.includes('finesse')) {
        changes.push({kind:'add-finesse', itemId:weapon.id,
          summary:`Add Finesse to ${weapon.name}`, before:weapon.traits.join(', ') || 'No traits',
          after:[...weapon.traits, 'finesse'].join(', ')});
      }
    }
    return {actorId:actor.id,actorName:actor.name, before, changes, blocked,
      needsUpdate: changes.length > 0 && !blocked};
  });
  return clone({scope:'world-characters',enabled,globalAdjustment,entries,
    checked:entries.length,changed:entries.filter(x=>x.needsUpdate).length,
    current:entries.filter(x=>!x.changes.length).length,
    blocked:entries.filter(x=>x.blocked).length});
}

function ensurePlanFresh(expected, actors, environment) {
  if (!expected || expected.scope !== 'world-characters') throw Error('Preview all characters before updating');
  const actual = planKyberBulkSync(actors,environment);
  const expectedInputs = {enabled:expected.enabled,globalAdjustment:expected.globalAdjustment,
    entries:expected.entries.map(x=>({actorId:x.actorId,before:x.before,changes:x.changes,blocked:x.blocked}))};
  const actualInputs = {enabled:actual.enabled,globalAdjustment:actual.globalAdjustment,
    entries:actual.entries.map(x=>({actorId:x.actorId,before:x.before,changes:x.changes,blocked:x.blocked}))};
  if (!equal(expectedInputs,actualInputs)) throw Error('Character or world state changed since preview. Preview again; no bulk changes were made.');
  return actual;
}

/** A partial result is explicitly reported; no automatic retry/rollback of uncertain writes. */
export async function applyKyberBulkSync(expected, {
  actors, environment, runActor, confirmed = false, isGM = false
} = {}) {
  if (!isGM) throw Error('Bulk Kyber updates are GM-only');
  if (!confirmed) throw Error('Explicit bulk update confirmation required');
  if (typeof runActor !== 'function') throw Error('Kyber actor synchronizer required');
  const initial = ensurePlanFresh(expected,actors,environment);
  if (initial.blocked) throw Error('Review duplicate managed training before applying bulk updates');
  const result = {checked:initial.checked,updated:[],alreadyCurrent:[],failed:[],status:'verified'};
  for (const entry of initial.entries) {
    const actor = [...actors].find(a => a.id === entry.actorId);
    try {
      // A later actor may have changed while earlier actors were being updated.
      const recent = planKyberBulkSync([actor],environment).entries[0];
      if (!equal(recent.before,entry.before) || !equal(recent.changes,entry.changes)) {
        throw Error('Actor changed during bulk update; skipped without writing');
      }
      if (!entry.needsUpdate) {result.alreadyCurrent.push(actor.name);continue;}
      await runActor(actor);
      const after = planKyberBulkSync([actor],environment).entries[0];
      if (after.changes.length || after.blocked) {
        const fields = after.changes.map(change => change.kind + (change.itemId ? ` (${change.itemId})` : '')).join(', ');
        throw Error(`Actor update returned but stored Kyber fields did not verify: ${after.blocked || fields || 'unknown difference'}. Inspect the managed training feat and weapon traits before retrying`);
      }
      result.updated.push(actor.name);
    } catch (error) {
      result.failed.push({actorId:entry.actorId,name:entry.actorName,reason:error?.message ?? String(error)});
    }
  }
  if (result.failed.length) result.status='partial-or-unverified';
  return result;
}
