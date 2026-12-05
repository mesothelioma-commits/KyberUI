import {ID, SETTING, FLAG, KEY, SLUG, managedRule, worldCharacter, isHandwrap, registryOwned, resolveConduitDocument} from './kyber-conduit.mjs';
import {copySnapshot, snapshotsEqual as same} from './mutation-safety.mjs';

const stop = message => { throw Error(message); };
const tickets = new WeakMap();
let writing = false;
function resolve(uuid) {
  if (!game.user?.isGM || game.users.filter(u => u.active && u.isGM).length !== 1)
    stop('Use one active GM writer for conduit configuration.');
  const item = resolveConduitDocument(uuid);
  if (!item?.isOwner || item.uuid !== uuid || item.type !== 'weapon' ||
      !worldCharacter(item.parent) || item.parent.items.get(item.id) !== item ||
      resolveConduitDocument(item.parent.uuid) !== item.parent) stop('Exact owned native handwrap unavailable.');
  return item;
}
function snapshot(item) {
  const stored = item.toObject();
  if (!Array.isArray(stored.system.rules)) stop('Stored rule array unavailable.');
  const bindings = copySnapshot(game.settings.get(ID, SETTING));
  if (!bindings || Array.isArray(bindings) || typeof bindings !== 'object') stop('Invalid binding registry.');
  const controls = [...item.parent.items].filter(isHandwrap).map(i => ({uuid: i.uuid,
    equipped: i.isEquipped === true, invested: i.isInvested === true,
    peerBinding: i === item ? null : i.flags?.[ID]?.[FLAG] ?? null
  })).sort((a, b) => a.uuid.localeCompare(b.uuid));
  return {bindings, controls, rules: stored.system.rules, flag: stored.flags?.[ID]?.[FLAG] ?? null};
}
// Local GM inspection still works when a malformed witness prevents a recovery plan.
export function inspectConduit(uuid) {
  const item = resolve(uuid);
  const state = snapshot(item);
  return {itemUuid: uuid, actorUuid: item.parent.uuid, rules: state.rules, flag: state.flag,
    entry: state.bindings[item.parent.uuid] ?? null};
}
function inspect(item, state) {
  const entry = state.bindings[item.parent.uuid] ?? null;
  const matches = state.rules.filter(r => r.key === KEY || r.slug === SLUG);
  for (const value of [state.flag, entry]) {
    if (value && (value.schema !== 1 || value.itemUuid !== item.uuid ||
        Object.keys(value).length !== 3 || typeof value.nonce !== 'string' || !value.nonce)) stop('Foreign or other carrier binding. Review the original Item.');
  }
  if (entry && state.flag && !same(entry, state.flag)) stop('Binding witnesses disagree.');
  if (matches.length !== (state.flag ? 1 : 0) ||
      matches.some(r => !same(r, managedRule))) stop('Managed rule mismatch. Inspect source before recovery.');
  return entry;
}
export function previewConduit(uuid, enable) {
  if (typeof enable !== 'boolean') stop('Explicit enable or remove required.');
  const item = resolve(uuid), before = snapshot(item);
  const entry = inspect(item, before);
  if (enable && Boolean(entry) !== Boolean(before.flag))
    stop('Partial binding. Review a managed-only removal before enabling.');
  if (enable && !isHandwrap(item)) stop('Only native Handwraps of Mighty Blows can be enabled.');
  if (enable && (!registryOwned() || game.modules.get('tfrs-kyber-u01t-test')?.active))
    stop('Owned production registry required; disable the test harness.');
  if (enable && [...item.parent.items].some(i => i !== item &&
      (i.flags?.[ID]?.[FLAG] || i.system?.rules?.some(r => r.key === KEY || r.slug === SLUG))))
    stop('Another carrier has conduit data. Resolve it first.');
  const witness = before.flag ?? entry ?? (enable ?
    {schema: 1, itemUuid: item.uuid, nonce: crypto.randomUUID()} : null);
  const after = copySnapshot(before);
  if (enable) {
    after.bindings[item.parent.uuid] = witness;
    after.flag = witness;
    if (!before.flag) after.rules.push({...managedRule});
  } else {
    delete after.bindings[item.parent.uuid];
    after.flag = null;
    after.rules = after.rules.filter(r => r.key !== KEY);
  }
  const ticket = Object.freeze({uuid, actorUuid: item.parent.uuid, enable,
    action: same(before, after) ? 'Already in requested state' : enable ? 'Enable conduit' : 'Remove conduit',
    bindingChange: !same(before.bindings, after.bindings), flagChange: !same(before.flag, after.flag),
    ruleCountBefore: before.rules.length, ruleCountAfter: after.rules.length});
  tickets.set(ticket, {before, after});
  return ticket;
}
function withWriter(operation) {
  const locks = globalThis.navigator?.locks;
  if (!locks) return operation();
  return locks.request(ID + '.conduit-writer', {ifAvailable: true}, lock => {
    if (!lock) stop('Another browser tab is editing a conduit.');
    return operation();
  });
}
export function commitConduit(ticket, confirmed) {
  return withWriter(() => applyConduit(ticket, confirmed));
}
async function applyConduit(ticket, confirmed) {
  if (confirmed !== true || !tickets.has(ticket)) stop('Explicit confirmation of a current preview required.');
  if (writing) stop('Another conduit edit is in progress.');
  const {before, after} = tickets.get(ticket);
  tickets.delete(ticket);
  writing = true;
  let attempted = false;
  try {
    const expected = copySnapshot(before);
    const read = () => {
      const item = resolve(ticket.uuid);
      if (ticket.enable && (!isHandwrap(item) || [...item.parent.items].some(i => i !== item &&
          (i.flags?.[ID]?.[FLAG] || i.system?.rules?.some(r => r.key === KEY || r.slug === SLUG)))))
        stop('Stale or uncertain state. Carrier changed or conflicting producer.');
      if (item.parent.uuid !== ticket.actorUuid || !same(snapshot(item), expected))
        stop('Stale or uncertain state. Inspect and preview again.');
      return item;
    };
    read();
    if (ticket.enable && (!registryOwned() || game.modules.get('tfrs-kyber-u01t-test')?.active))
      stop('Registry or test harness changed.');
    async function setBinding() {
      read();
      if (same(expected.bindings, after.bindings)) return;
      attempted = true;
      await game.settings.set(ID, SETTING, after.bindings);
      expected.bindings = after.bindings;
      read();
    }
    async function setItem() {
      const item = read();
      if (same(expected.flag, after.flag) && same(expected.rules, after.rules)) return;
      const change = {'system.rules': after.rules};
      if (after.flag) change[`flags.${ID}.${FLAG}`] = after.flag;
      else change[`flags.${ID}.-=${FLAG}`] = null;
      attempted = true;
      await item.update(change);
      expected.rules = after.rules;
      expected.flag = after.flag;
      read();
    }
    // Stage inert Item data first. Revoke GM approval first during removal.
    if (ticket.enable) { await setItem(); await setBinding(); }
    else { await setBinding(); await setItem(); }
    read();
    return 'Verified';
  } catch (error) {
    if (attempted) stop('Recovery required after uncertain write. Inspect the current Item and setting separately. ' + error.message);
    throw error;
  } finally { writing = false; }
}

// Removal of the native carrier must never auto-delete a binding or reconstruct an Item.
// A GM may explicitly forget an orphan on its exact still-existing Actor.
const orphanTickets = new WeakMap();
function orphanState(actorUuid) {
  const actor = resolveConduitDocument(actorUuid);
  if (!game.user?.isGM || game.users.filter(u => u.active && u.isGM).length !== 1 ||
      !worldCharacter(actor) || actor.uuid !== actorUuid || !actor.isOwner)
    stop('Exact owned Actor and one GM writer required.');
  const all = copySnapshot(game.settings.get(ID, SETTING));
  const entry = all[actorUuid];
  const prefix = actorUuid + '.Item.';
  if (entry?.schema !== 1 || Object.keys(entry).length !== 3 || typeof entry.nonce !== 'string' || !entry.nonce ||
      !entry.itemUuid?.startsWith(prefix)) stop('Missing or foreign binding.');
  const id = entry.itemUuid.slice(prefix.length);
  if (!/^[a-zA-Z0-9_-]+$/.test(id) || actor.items.get(id) || resolveConduitDocument(entry.itemUuid))
    stop('Carrier is present or ambiguous; use its Item sheet.');
  return all;
}
export function previewOrphan(actorUuid) {
  const all = orphanState(actorUuid);
  const ticket = Object.freeze({actorUuid, itemUuid: all[actorUuid].itemUuid});
  orphanTickets.set(ticket, all);
  return ticket;
}
export function forgetOrphan(ticket, confirmed) {
  return withWriter(() => applyOrphan(ticket, confirmed));
}
async function applyOrphan(ticket, confirmed) {
  if (confirmed !== true || !orphanTickets.has(ticket) || writing) stop('Fresh confirmation required.');
  const all = orphanTickets.get(ticket);
  orphanTickets.delete(ticket);
  if (!same(orphanState(ticket.actorUuid), all)) stop('Stale orphan preview.');
  delete all[ticket.actorUuid];
  writing = true;
  try {
    await game.settings.set(ID, SETTING, all);
    if (!same(game.settings.get(ID, SETTING), all)) stop('Uncertain orphan removal; inspect before retry.');
  } catch (error) {
    stop('Recovery required after uncertain setting write. Inspect the binding and missing carrier. ' + error.message);
  } finally { writing = false; }
}

async function fingerprint(value) {
  const bytes = new TextEncoder().encode(JSON.stringify(value, (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.keys(v).sort().map(key => [key, v[key]])) : v));
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
}

// Only the target entry is displayed. The complete map is guarded on each readback.
export async function describePlan(ticket) {
  const plan = tickets.get(ticket);
  const orphan = orphanTickets.get(ticket);
  if (!plan && !orphan) stop('Fresh preview required.');
  // The displayed plan is untrusted presentation data: never return references
  // to the private pending ticket's snapshots or allow a renderer to mutate them.
  const oldMap = copySnapshot(plan?.before.bindings ?? orphan);
  const newMap = copySnapshot(plan?.after.bindings ?? oldMap);
  if (orphan) delete newMap[ticket.actorUuid];
  const entry = map => map[ticket.actorUuid] ?? null;
  const setting = {
    path: ID + '.' + SETTING, actorKey: ticket.actorUuid,
    before: entry(oldMap), after: entry(newMap),
    beforeMapSHA256: await fingerprint(oldMap), afterMapSHA256: await fingerprint(newMap)
  };
  const diff = {actorUuid: ticket.actorUuid, itemUuid: ticket.uuid ?? ticket.itemUuid, setting};
  if (orphan) {
    diff.itemState = 'Exact carrier absent. No Item write.';
    diff.writeOrder = ['Remove the exact setting entry if the same carrier is still absent.'];
  } else {
    const itemPart = state => ({'system.rules': copySnapshot(state.rules),
      ['flags.' + ID + '.' + FLAG]: copySnapshot(state.flag)});
    const before = itemPart(plan.before), after = itemPart(plan.after);
    diff.item = {before, after, beforeSHA256: await fingerprint(before), afterSHA256: await fingerprint(after)};
    diff.controlsSHA256 = await fingerprint(plan.before.controls);
    const writes = [];
    if (!same(before, after)) writes.push('Update exact Item rules and managed flag');
    if (!same(oldMap, newMap)) writes.push('Update guarded world setting entry');
    diff.writeOrder = ticket.enable ? writes : writes.reverse();
  }
  diff.partialWrite = 'Matching Item and setting are required for combat. A single completed stage is inert. A lost final acknowledgement can leave both writes applied. Stop, reopen the sheet, inspect both sides and approve a fresh managed-only removal if needed.';
  diff.protectedFields = 'Other rules and setting entries are preserved. No Actor statistics, traits, runes, lighting or chat writes.';
  return diff;
}
