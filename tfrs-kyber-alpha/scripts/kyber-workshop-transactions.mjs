/**
 * Kyber Workshop's actor-owned weapon transaction adapter (W06-01 / W06-02).
 * Domain-specific weapon/rune rules remain in kyber-workshop.mjs.
 * The shared F2 guard validates target, identity, permission, stale state and
 * readback, but it is NOT a distributed lock across connected clients.
 */
import {
  copySnapshot, snapshotsEqual, targetDescriptor, createMutationPreview,
  applyMutationPreview, MutationSafetyError
} from './mutation-safety.mjs';

const NAMESPACE = 'tfrs-kyber-alpha';
const IDENTITY_KEYS = Object.freeze([
  'workshopManaged', 'workshopConverted', 'workshopSource',
  'starterKey', 'workshopSchemaVersion'
]);
const MAX_HISTORY = 12;

const equal = snapshotsEqual;

function requireWeapon(item) {
  if (item?.type !== 'weapon' || item?.parent?.type !== 'character') {
    throw Error('Select an actor-owned character weapon');
  }
}

function editableOnly(state) {
  const {history, ...content} = state;
  return copySnapshot(content);
}

/** Source-of-truth snapshot, including managed identity and edit history. */
export function workshopWeaponSnapshot(item) {
  requireWeapon(item);
  const document = typeof item.toObject === 'function' ? item.toObject() : item;
  const flags = document.flags?.[NAMESPACE] ?? item.flags?.[NAMESPACE] ?? {};
  const managedFlags = {};
  for (const key of IDENTITY_KEYS) {
    if (Object.hasOwn(flags, key)) managedFlags[key] = copySnapshot(flags[key]);
  }
  const storedHistory = item.getFlag?.(NAMESPACE, 'editHistory') ?? flags.editHistory ?? [];
  if (!Array.isArray(storedHistory) || storedHistory.length > MAX_HISTORY) {
    throw Error('Workshop edit history is invalid or exceeds the safety limit; back up and review this item');
  }
  return copySnapshot({
    name: document.name,
    img: document.img,
    traits: document.system?.traits?.value ?? [],
    runes: document.system?.runes ?? {},
    managedFlags,
    // Snapshot melee/ranged discriminators used to decide Finesse, even though
    // Workshop never rewrites those chassis fields.
    chassis: {
      range: document.system?.range ?? null,
      rangeIncrement: document.system?.rangeIncrement ?? null,
      category: document.system?.category ?? null,
      group: document.system?.group ?? null
    },
    history: storedHistory
  });
}

function recordEdit(before, after, operation) {
  if (equal(editableOnly(before), editableOnly(after))) return after;
  if (before.history.length >= MAX_HISTORY) {
    throw Error('12 edits recorded. Review/backup before more editing');
  }
  after.history = [...before.history, {
    format: 2,
    operation,
    before: editableOnly(before),
    after: editableOnly(after)
  }];
  return after;
}

function proposalFor(item, operation, update) {
  requireWeapon(item);
  const before = workshopWeaponSnapshot(item);
  const after = copySnapshot(before);
  update(after);
  recordEdit(before, after, operation);
  return createMutationPreview({
    operation, scope: 'actor-item',
    target: targetDescriptor(item, 'actor-item'), before, after
  });
}

/** Conversion changes are limited to the Kyber/Finesse traits and the conversion marker. */
export function conversionPreview(item, {isMeleeWeapon, normalizedTraits} = {}) {
  if (typeof isMeleeWeapon !== 'function' || typeof normalizedTraits !== 'function') throw Error('Approved melee and trait predicates required');
  return proposalFor(item, 'workshop-convert', after => {
    after.traits = normalizedTraits([...after.traits, 'kyber', ...(isMeleeWeapon(item) ? ['finesse'] : [])]);
    after.managedFlags.workshopConverted = true;
  });
}

/** Runic preview uses validated property choices supplied by Workshop domain rules. */
export function runeEditPreview(item, propertyRunes) {
  return proposalFor(item, 'workshop-property-runes', after => {
    after.runes.property = [...propertyRunes];
  });
}

function ensureExpectedPreview(actual, expected) {
  if (!expected || !equal(actual, expected)) {
    throw new MutationSafetyError('STALE_PREVIEW', 'Weapon preview is missing or outdated; preview again');
  }
}

function writePatch(before, after) {
  const patch = {};
  if (!equal(before.name, after.name)) patch.name = after.name;
  if (!equal(before.img, after.img)) patch.img = after.img;
  if (!equal(before.traits, after.traits)) patch['system.traits.value'] = after.traits;
  if (!equal(before.runes, after.runes)) patch['system.runes'] = after.runes;
  for (const key of IDENTITY_KEYS) {
    const had = Object.hasOwn(before.managedFlags, key);
    const has = Object.hasOwn(after.managedFlags, key);
    if (had === has && (!had || equal(before.managedFlags[key], after.managedFlags[key]))) continue;
    if (has) patch[`flags.${NAMESPACE}.${key}`] = after.managedFlags[key];
    else patch[`flags.${NAMESPACE}.-=${key}`] = null; // Native Foundry nested-key removal.
  }
  if (!equal(before.history, after.history)) patch[`flags.${NAMESPACE}.editHistory`] = after.history;
  return patch;
}

/**
 * Confirmed opt-in write; after successful item readback, actor sync is a
 * separate operation and any sync error is returned as a warning. A readback
 * failure is NOT silently retried/rolled back because persistence is uncertain.
 */
export async function applyWorkshopPreview(actor, item, preview, {confirmed = false} = {}) {
  requireWeapon(item);
  if (actor?.type !== 'character' || item.parent?.uuid !== actor.uuid) {
    throw Error('Weapon must belong to the selected character');
  }
  if (!globalThis.game?.user?.isGM) throw Error('Kyber Workshop is GM-only');
  const result = await applyMutationPreview(preview, {
    confirmed,
    resolveTarget: descriptor => globalThis.game?.actors?.get(actor.id)?.items?.get(descriptor.id),
    authorize: target => globalThis.game?.user?.isGM === true &&
      target?.type === 'weapon' && target.parent?.uuid === actor.uuid,
    readSnapshot: workshopWeaponSnapshot,
    writeSnapshot: async (target, next, expected) => {
      const patch = writePatch(expected.before, next);
      if (Object.keys(patch).length) await target.update(patch);
    }
  });
  let syncWarning = null;
  if (result.status === 'applied') {
    try { await globalThis.game?.modules?.get(NAMESPACE)?.api?.syncActor?.(actor); }
    catch (error) {
      syncWarning = `Weapon edit verified, but character synchronization failed: ${error?.message ?? String(error)}`;
    }
  }
  const latest = globalThis.game?.actors?.get(actor.id)?.items?.get(item.id) ?? item;
  const current = workshopWeaponSnapshot(latest);
  return {
    ...result,
    syncWarning,
    undoDepth: current.history.length,
    id: item.id
  };
}

function isLegacyEntry(entry) {
  return entry && typeof entry === 'object' && !Object.hasOwn(entry, 'format') &&
    entry.before && entry.after && !Object.hasOwn(entry.before, 'managedFlags') &&
    !Object.hasOwn(entry.after, 'managedFlags');
}

function legacyFields(content) {
  return {name: content.name, img: content.img, traits: content.traits, runes: content.runes};
}

/**
 * Undo remains compatible with legacy rune edits. Old conversion records never
 * captured workshopConverted, so refusing those avoids a partial false undo.
 */
export function weaponUndoPreview(item) {
  requireWeapon(item);
  const before = workshopWeaponSnapshot(item);
  if (!before.history.length) throw Error('No reversible Workshop edit recorded');
  const entry = before.history.at(-1);
  const after = copySnapshot(before);
  if (entry?.format === 2 && entry.before && entry.after) {
    if (!equal(editableOnly(before), entry.after)) {
      throw new MutationSafetyError('STALE_PREVIEW', 'Weapon changed since its last Workshop edit; undo stopped');
    }
    for (const field of ['name', 'img', 'traits', 'runes', 'managedFlags', 'chassis']) {
      after[field] = copySnapshot(entry.before[field]);
    }
  } else if (isLegacyEntry(entry)) {
    if (!equal(legacyFields(before), entry.after)) {
      throw new MutationSafetyError('STALE_PREVIEW', 'Weapon changed since its legacy Workshop edit; undo stopped');
    }
    if (!equal(entry.before.traits, entry.after.traits)) {
      throw Error('Legacy conversion history lacks original managed flags; restore from backup or review manually');
    }
    for (const field of ['name', 'img', 'traits', 'runes']) after[field] = copySnapshot(entry.before[field]);
  } else {
    throw Error('Unrecognized Workshop history format; back up and review before undo');
  }
  after.history = before.history.slice(0, -1);
  return createMutationPreview({
    operation: 'workshop-undo', scope: 'actor-item',
    target: targetDescriptor(item, 'actor-item'), before, after
  });
}

/** Public entry points authorize the exact proposal generated by this domain. */
export async function commitConversion(actor, item, isMeleeWeapon, expected, options) {
  const trusted = conversionPreview(item, {isMeleeWeapon, normalizedTraits: options?.normalizedTraits});
  ensureExpectedPreview(trusted, expected);
  const result = await applyWorkshopPreview(actor, item, trusted, options);
  return {...result, status: result.status === 'unchanged' ? 'already-kyber' : 'converted-in-place',
    actor: actor.name, name: item.name};
}

export async function commitRunes(actor, item, propertyRunes, expectedPreview) {
  const trusted = runeEditPreview(item, propertyRunes);
  ensureExpectedPreview(trusted, expectedPreview);
  const result = await applyWorkshopPreview(actor, item, trusted, {confirmed: true});
  return {...result, status: result.status === 'unchanged' ? 'already-current' : 'edited'};
}

export async function commitUndo(actor, item, expectedPreview) {
  if (!expectedPreview) throw Error('Undo preview and confirmation required');
  const trusted = weaponUndoPreview(item);
  ensureExpectedPreview(trusted, expectedPreview);
  const result = await applyWorkshopPreview(actor, item, trusted, {confirmed: true});
  return {...result, status: 'undone', remaining: result.undoDepth};
}
