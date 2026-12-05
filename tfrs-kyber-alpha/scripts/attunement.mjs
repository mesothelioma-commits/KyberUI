/**
 * RC58: Attunement Points (AP) and Force Power acquisition.
 *
 * - The GM builds a catalog of PF2e spells and feats with a custom name, an AP
 *   cost, a required level (from the source, GM override allowed) and, for
 *   spells, an FP cost per cast. World setting `attunementCatalog`.
 * - The GM grants AP per character. World setting `attunementLedger`, which
 *   only a GM can write, so players can never edit their own AP.
 *   Balance = granted − AP spent on purchases.
 * - Players buy instantly, without approval: the request goes to the active GM's
 *   client through Foundry's native query (CONFIG.queries), which checks
 *   ownership, level, AP, duplicates and the catalog revision, creates the
 *   item, writes the ledger and reads it back. No GM online: no purchase.
 * - Spells go into the managed Force Powers spellcasting entry and spend their
 *   FP cost when cast (force-runtime.mjs). Feats are added as PF2e feats with
 *   their own rules; feats needing a per-character choice are refused.
 */
import {getForceState} from './force-state.mjs';
import {ensureForceStatistic, ensureForceEntry} from './force-statistic.mjs';
import {requiresActorChoice, TYPES} from './force-admin.mjs';
import {isKyberEnabled} from './kyber-enable.mjs';
import {KyberApplication} from './kyber-app.mjs';
import {esc, confirmDialog} from './kyber-ui-helpers.mjs';
import {itemChoices, ItemPicker} from './item-renames.mjs';

const ID = 'tfrs-kyber-alpha';
export const CATALOG_SETTING = 'attunementCatalog';
export const LEDGER_SETTING = 'attunementLedger';
export const QUERY = `${ID}.attune`;
const REASON_LIMIT = 200, LOG_LIMIT = 100;

const intIn = (value, min, max, label) => {
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) throw Error(`${label} must be a whole number from ${min} to ${max}.`);
  return n;
};
const cleanName = value => {
  const name = String(value ?? '').trim().replace(/\s+/g, ' ');
  if (!name || name.length > 120 || /[<>]/.test(name)) throw Error('Use a name of 1–120 characters without angle brackets.');
  return name;
};
const randomId = () => globalThis.foundry?.utils?.randomID?.(16) ?? Math.random().toString(36).slice(2, 18);
export const typeLabel = t => ({spell:'Spell', class:'Class feat', general:'General feat', skill:'Skill feat', ancestry:'Ancestry feat', other:'Feat'}[t] ?? t);

/* ------------------------------------------------------------------ data */

export function getCatalog() {
  const raw = game.settings.get(ID, CATALOG_SETTING);
  const data = raw && typeof raw === 'object' ? raw : {};
  const entries = (Array.isArray(data.entries) ? data.entries : []).filter(e => e && typeof e.id === 'string' && typeof e.sourceUuid === 'string');
  return {revision:Number(data.revision) || 0, entries:entries.map(e => ({...e}))};
}
export function getLedger() {
  const raw = game.settings.get(ID, LEDGER_SETTING);
  const data = raw && typeof raw === 'object' ? raw : {};
  return {revision:Number(data.revision) || 0, actors:structuredClone(data.actors ?? {})};
}
const account = (ledger, actorId) => {
  const a = ledger.actors[actorId] ?? {};
  return {granted:Number(a.granted) || 0, log:Array.isArray(a.log) ? a.log : [], purchases:Array.isArray(a.purchases) ? a.purchases : []};
};
export function apSummary(actorId, ledger = getLedger()) {
  const a = account(ledger, actorId);
  const spent = a.purchases.reduce((sum, p) => sum + (Number(p.apCost) || 0), 0);
  return {granted:a.granted, spent, balance:a.granted - spent, purchases:a.purchases, log:a.log};
}
export const requiredLevel = entry => Number.isInteger(entry?.levelOverride) ? entry.levelOverride : (Number(entry?.level) || 1);

/** Level a source item needs: feat level; spell rank r → character level 2r−1; cantrips 1. */
export function sourceLevel(doc) {
  if (doc?.type === 'spell') {
    if ((doc.system?.traits?.value ?? []).includes('cantrip')) return 1;
    return Math.max(1, Math.min(20, 2 * (Number(doc.system?.level?.value) || 1) - 1));
  }
  return Math.max(1, Math.min(20, Number(doc?.system?.level?.value) || 1));
}
function sourceType(doc) {
  if (doc?.type === 'spell') return 'spell';
  if (doc?.type !== 'feat') throw Error('Only PF2e spells and feats can be in the Attunement catalog.');
  const category = doc.system?.category;
  return TYPES.includes(category) ? category : 'other';
}

/** Build a catalog entry from a PF2e spell or feat. GM only. */
export async function catalogEntryFrom(uuid, resolve = globalThis.fromUuid) {
  const doc = await resolve(uuid);
  if (!doc) throw Error('That item could not be loaded.');
  const type = sourceType(doc);
  const data = doc.toObject?.() ?? doc;
  if (type !== 'spell' && requiresActorChoice(data)) throw Error(`${doc.name} needs a per-character choice when added, so it cannot be bought automatically.`);
  const cantrip = type === 'spell' && (doc.system?.traits?.value ?? []).includes('cantrip');
  return {id:randomId(), name:doc.name, type, sourceUuid:uuid, sourceName:doc.name, img:doc.img ?? '',
    apCost:1, level:sourceLevel(doc), levelOverride:null, fpCost:type === 'spell' ? (cantrip ? 0 : 1) : null};
}

export function validateEntries(entries) {
  const seen = new Set();
  return entries.map(e => {
    if (seen.has(e.id)) throw Error('Duplicate catalog entry.');
    seen.add(e.id);
    const type = e.type === 'spell' || TYPES.includes(e.type) ? e.type : 'other';
    const override = e.levelOverride === null || e.levelOverride === '' || e.levelOverride === undefined ? null : intIn(e.levelOverride, 1, 20, `${e.name}: required level`);
    return {id:e.id, name:cleanName(e.name), type, sourceUuid:String(e.sourceUuid), sourceName:String(e.sourceName ?? ''), img:String(e.img ?? ''),
      apCost:intIn(e.apCost, 0, 99, `${e.name}: AP cost`), level:intIn(e.level, 1, 20, `${e.name}: source level`), levelOverride:override,
      fpCost:type === 'spell' ? intIn(e.fpCost, 0, 10, `${e.name}: FP cost`) : null};
  });
}

/** GM only. Save the catalog if nobody else changed it, then read it back. */
export async function saveCatalog(previous, entries) {
  if (!game.user?.isGM) throw Error('Only a GM can change the Attunement catalog.');
  const clean = validateEntries(entries);
  if (getCatalog().revision !== previous.revision) throw Error('The Attunement catalog was changed elsewhere. Reload it.');
  const next = {revision:previous.revision + 1, entries:clean};
  await game.settings.set(ID, CATALOG_SETTING, next);
  const back = getCatalog();
  if (back.revision !== next.revision || JSON.stringify(back.entries) !== JSON.stringify(clean)) throw Error('The Attunement catalog did not save.');
  return back;
}

// Every ledger write goes through one queue on the GM's client, so two
// purchases can never spend the same AP.
let ledgerQueue = Promise.resolve();
function withLedger(task) {
  const run = ledgerQueue.then(task, task);
  ledgerQueue = run.catch(() => {});
  return run;
}
async function writeLedger(ledger) {
  const next = {revision:ledger.revision + 1, actors:ledger.actors};
  await game.settings.set(ID, LEDGER_SETTING, next);
  const back = getLedger();
  if (back.revision !== next.revision || JSON.stringify(back.actors) !== JSON.stringify(next.actors)) throw Error('Attunement Points did not save.');
  return back;
}
const pushLog = (a, row) => { a.log = [...a.log, row].slice(-LOG_LIMIT); };

/** GM only: add (or with a negative number remove) AP, with a reason. */
export async function grantAp(actor, delta, reason = '') {
  if (!game.user?.isGM) throw Error('Only a GM can change Attunement Points.');
  if (actor?.type !== 'character') throw Error('Select a character.');
  const amount = intIn(delta, -999, 999, 'AP change');
  if (!amount) throw Error('Enter a non-zero AP change.');
  const note = String(reason ?? '').trim().slice(0, REASON_LIMIT);
  return withLedger(async () => {
    const ledger = getLedger();
    const a = account(ledger, actor.id);
    const {spent} = apSummary(actor.id, ledger);
    if (a.granted + amount < spent) throw Error(`${actor.name} has spent ${spent} AP; the total granted cannot go below that.`);
    a.granted += amount;
    pushLog(a, {delta:amount, reason:note, at:new Date().toISOString(), by:game.user.name ?? 'GM'});
    ledger.actors[actor.id] = a;
    await writeLedger(ledger);
    return apSummary(actor.id);
  });
}

/** GM only: remove a purchase's item(s); refund its AP or not. */
export async function removePurchase(actor, entryId, refund) {
  if (!game.user?.isGM) throw Error('Only a GM can remove a purchase.');
  return withLedger(async () => {
    const ledger = getLedger();
    const a = account(ledger, actor.id);
    const purchase = a.purchases.find(p => p.entryId === entryId);
    if (!purchase) throw Error('That purchase is not in the ledger.');
    const items = actor.items.filter(i => i.getFlag?.(ID, 'attunementId') === entryId).map(i => i.id);
    if (items.length) await actor.deleteEmbeddedDocuments('Item', items);
    a.purchases = a.purchases.filter(p => p !== purchase);
    if (!refund) a.granted -= Number(purchase.apCost) || 0;
    pushLog(a, {delta:refund ? 0 : -(Number(purchase.apCost) || 0), reason:`Removed ${purchase.name}${refund ? ' (refunded)' : ' (no refund)'}`, at:new Date().toISOString(), by:game.user.name ?? 'GM'});
    ledger.actors[actor.id] = a;
    await writeLedger(ledger);
    return apSummary(actor.id);
  });
}

/* -------------------------------------------------------------- purchase */

export const ownsEntry = (actor, entryId, summary) => summary.purchases.some(p => p.entryId === entryId) || actor.items.some(i => i.getFlag?.(ID, 'attunementId') === entryId);

/** Why this character can't buy the entry now, or null. */
export function blocker(actor, entry, summary = apSummary(actor.id)) {
  if (!isKyberEnabled(actor)) return 'Force and Kyber options are off for this character.';
  if (ownsEntry(actor, entry.id, summary)) return 'Owned';
  const level = Number(actor.system?.details?.level?.value) || 1;
  if (level < requiredLevel(entry)) return `Needs level ${requiredLevel(entry)}`;
  if (summary.balance < entry.apCost) return 'Not enough AP';
  if (entry.type === 'spell' && !getForceState(actor).attribute) return 'Ask your GM to set a Force casting attribute.';
  return null;
}

/**
 * Runs on a GM's client (directly, or as the query handler for a player).
 * Never trusts the requester: everything is checked against current data.
 */
export async function performPurchase({actorId, entryId, catalogRevision} = {}, user = game.user, resolve = globalThis.fromUuid) {
  if (!game.user?.isGM) throw Error('Purchases are completed by a GM.');
  const actor = game.actors?.get(actorId);
  if (actor?.type !== 'character') throw Error('Character not found.');
  if (!user?.isGM && !actor.testUserPermission?.(user, 'OWNER')) throw Error(`${user?.name ?? 'That user'} does not own ${actor.name}.`);
  return withLedger(async () => {
    const catalog = getCatalog();
    if (catalog.revision !== catalogRevision) throw Error('The Attunement catalog changed. Reopen the window and try again.');
    const entry = catalog.entries.find(e => e.id === entryId);
    if (!entry) throw Error('That power is no longer offered.');
    const ledger = getLedger();
    const reason = blocker(actor, entry, apSummary(actor.id, ledger));
    if (reason) throw Error(reason === 'Owned' ? `${actor.name} already has ${entry.name}.` : reason);
    const doc = await resolve(entry.sourceUuid);
    if (!doc) throw Error(`${entry.name}: its PF2e source could not be loaded.`);
    const data = doc.toObject();
    delete data._id; delete data.folder;
    if (entry.type !== 'spell' && requiresActorChoice(data)) throw Error(`${entry.name} needs a per-character choice and cannot be bought automatically.`);
    data.name = entry.name;
    const flags = {attunementId:entry.id, sourceUuid:entry.sourceUuid};
    if (doc.type === 'spell') {
      const state = getForceState(actor);
      await ensureForceStatistic(actor, state);
      const {entry:forceEntry} = await ensureForceEntry(actor, state);
      if (!forceEntry) throw Error('The Force Powers spellcasting entry is unavailable.');
      data.system = {...data.system, location:{...(data.system?.location ?? {}), value:forceEntry.id}};
      Object.assign(flags, {powerId:`attune:${entry.id}`, runtimeKey:`attune:${entry.id}`, cost:entry.fpCost ?? 0});
    }
    data.flags = {...(data.flags ?? {}), [ID]:{...(data.flags?.[ID] ?? {}), ...flags}};
    const [item] = await actor.createEmbeddedDocuments('Item', [data]) ?? [];
    if (!item) throw Error(`PF2e did not add ${entry.name}. No AP was spent.`);
    const a = account(ledger, actor.id);
    a.purchases = [...a.purchases, {entryId:entry.id, name:entry.name, apCost:entry.apCost, at:new Date().toISOString(), itemId:item.id, by:user?.name ?? ''}];
    ledger.actors[actor.id] = a;
    try { await writeLedger(ledger); }
    catch (error) {
      await actor.deleteEmbeddedDocuments('Item', [item.id]).catch(() => {});
      throw Error(`${error.message} ${entry.name} was removed again; no AP was spent.`);
    }
    return {ok:true, name:entry.name, actor:actor.name, apCost:entry.apCost, balance:apSummary(actor.id).balance, itemId:item.id};
  });
}

/** The GM's query handler. Errors come back as {ok:false, error}. */
export async function handlePurchaseQuery(data, context = {}) {
  try { return await performPurchase(data, context.user); }
  catch (error) { return {ok:false, error:error.message}; }
}

/** Buy from any client: GMs complete it locally; players ask the active GM. */
export async function purchase(actor, entryId) {
  const request = {actorId:actor.id, entryId, catalogRevision:getCatalog().revision};
  if (game.user?.isGM) return performPurchase(request, game.user);
  const gm = game.users?.activeGM;
  if (!gm) throw Error('A GM must be online to complete purchases.');
  const result = await gm.query(QUERY, request, {timeout:30000});
  if (!result?.ok) throw Error(result?.error ?? 'The purchase did not complete.');
  return result;
}

export function registerAttunement() {
  game.settings.register(ID, CATALOG_SETTING, {name:'Attunement catalog', scope:'world', config:false, type:Object, default:{revision:0, entries:[]}, onChange:refreshWindows});
  game.settings.register(ID, LEDGER_SETTING, {name:'Attunement Points ledger', scope:'world', config:false, type:Object, default:{revision:0, actors:{}}, onChange:refreshWindows});
  CONFIG.queries ??= {};
  CONFIG.queries[QUERY] = handlePurchaseQuery;
}

/* -------------------------------------------------------------------- UI */

const openWindows = new Set();
function refreshWindows() { for (const w of openWindows) if (w.rendered) void w.render(); }

/** Player (and GM) window: AP balance and the catalog with Buy buttons. */
export class AttunementWindow extends KyberApplication {
  static DEFAULT_OPTIONS = {id:'kyber-attunement', window:{title:'Acquire Force Powers', icon:'fa-solid fa-hand-sparkles'}, position:{width:620, height:640}};
  constructor(actor) { super({id:`kyber-attunement-${actor?.id ?? 'none'}`}); this.actor = actor; this.busy = false; }
  get title() { return `Acquire Force Powers: ${this.actor?.name ?? ''}`; }
  static open(actor) {
    if (!actor) { ui.notifications.warn('Select a character.'); return null; }
    const w = new AttunementWindow(actor); openWindows.add(w); void w.render({force:true}); return w;
  }
  async _onClose(options) { openWindows.delete(this); return super._onClose?.(options); }
  html() {
    const actor = this.actor, summary = apSummary(actor.id), catalog = getCatalog();
    const level = Number(actor.system?.details?.level?.value) || 1;
    const rows = [...catalog.entries].sort((a, b) => requiredLevel(a) - requiredLevel(b) || a.name.localeCompare(b.name)).map(e => {
      const why = blocker(actor, e, summary);
      const status = why === null ? 'Available' : why;
      return `<tr class="${why === 'Owned' ? 'kyber-owned' : why ? 'kyber-locked' : ''}"><td>${e.img ? `<img src="${esc(e.img)}" alt="" width="24" height="24">` : ''}</td>
        <td><strong>${esc(e.name)}</strong>${e.name !== e.sourceName ? `<br><small>PF2e: ${esc(e.sourceName)}</small>` : ''}</td>
        <td>${esc(typeLabel(e.type))}${e.type === 'spell' ? `<br><small>${e.fpCost} FP per cast</small>` : ''}</td>
        <td>${requiredLevel(e)}</td><td>${e.apCost}</td><td>${esc(status)}</td>
        <td>${why === null ? `<button type="button" data-buy="${esc(e.id)}" ${this.busy ? 'disabled' : ''}>Buy</button>` : ''}</td></tr>`;
    }).join('');
    return `<form class="tfrs-form kyber-attunement">
      <div class="tfrs-summary"><span><strong>${summary.balance}</strong> Attunement Points (AP)</span><span>Level ${level}</span><span>${summary.purchases.length} acquired</span></div>
      <p class="hint">Spend AP to learn Force Powers. Purchases are instant and use the PF2e spell or feat's own rules. Spells appear in the Force Powers entry on your Spellcasting tab and cost the FP shown when cast. Only your GM can give AP or undo a purchase.</p>
      ${catalog.entries.length ? `<div class="tfrs-scroll"><table class="tfrs-table"><thead><tr><th></th><th>Power</th><th>Type</th><th>Level</th><th>AP</th><th>Status</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p>Your GM has not added any Force Powers to acquire yet.</p>'}
    </form>`;
  }
  activateListeners(html) {
    html.find('[data-buy]').on('click', event => void this.buy(event.currentTarget.dataset.buy));
  }
  async buy(entryId) {
    const entry = getCatalog().entries.find(e => e.id === entryId);
    if (!entry || this.busy) return;
    if (!await confirmDialog({title:'Acquire Force Power', content:`<p>Spend <strong>${entry.apCost} AP</strong> on <strong>${esc(entry.name)}</strong> for ${esc(this.actor.name)}?</p><p>Only your GM can undo this.</p>`, yes:'Buy'})) return;
    this.busy = true; void this.render();
    try {
      const result = await purchase(this.actor, entryId);
      ui.notifications.info(`${result.actor} acquired ${result.name}. ${result.balance} AP left.`);
    } catch (error) { ui.notifications.error(error.message); }
    finally { this.busy = false; if (this.rendered) void this.render(); }
  }
}

/** GM tab: catalog editor and per-character AP. */
export class AttunementEditor {
  constructor() { this.reload(); }
  reload() { const c = getCatalog(); this.saved = c; this.draft = structuredClone(c.entries); this.dirty = false; }
  bodyHtml(actor) {
    if (!game.user?.isGM) return '<p>Only a GM can manage Attunement.</p>';
    const row = (e, i) => `<div class="kyber-attune-row" data-attune-row="${i}">
      <span class="kyber-attune-source">${e.img ? `<img src="${esc(e.img)}" alt="" width="22" height="22">` : ''} <small>${esc(typeLabel(e.type))} · PF2e: ${esc(e.sourceName)}</small></span>
      <label>Name <input type="text" maxlength="120" value="${esc(e.name)}" data-attune-field="name" data-index="${i}"></label>
      <label>AP <input type="number" min="0" max="99" value="${e.apCost}" data-attune-field="apCost" data-index="${i}"></label>
      <label>Level <input type="number" min="1" max="20" value="${e.levelOverride ?? ''}" placeholder="${e.level}" title="Leave empty to use the PF2e level (${e.level})" data-attune-field="levelOverride" data-index="${i}"></label>
      ${e.type === 'spell' ? `<label>FP per cast <input type="number" min="0" max="10" value="${e.fpCost}" data-attune-field="fpCost" data-index="${i}"></label>` : '<span></span>'}
      <button type="button" data-attune-remove="${i}">Remove</button></div>`;
    const summary = actor ? apSummary(actor.id) : null;
    const accountHtml = actor ? `<section class="tfrs-section"><h3>Attunement Points: ${esc(actor.name)}</h3>
      <div class="tfrs-summary"><span><strong>${summary.balance}</strong> AP available</span><span>${summary.granted} granted</span><span>${summary.spent} spent</span></div>
      ${isKyberEnabled(actor) ? '' : '<p class="hint">Force and Kyber options are off for this character, so they can\'t buy yet.</p>'}
      <div class="form-group"><label>Give AP (negative removes)</label><input type="number" min="-999" max="999" step="1" value="1" name="attuneDelta"></div>
      <div class="form-group"><label>Reason (optional)</label><input type="text" maxlength="${REASON_LIMIT}" name="attuneReason" placeholder="For example: completed the trial on Dantooine"></div>
      <div class="tfrs-buttons"><button type="button" data-attune-grant>Save AP change</button><button type="button" data-attune-open>Open their Acquire window</button></div>
      <h4>Acquired</h4>${summary.purchases.length ? `<ul>${summary.purchases.map(p => `<li>${esc(p.name)} (${p.apCost} AP, ${esc(String(p.at).slice(0, 10))}) <button type="button" data-attune-undo="${esc(p.entryId)}" data-refund="1">Remove and refund</button> <button type="button" data-attune-undo="${esc(p.entryId)}" data-refund="0">Remove, no refund</button></li>`).join('')}</ul>` : '<p>Nothing yet.</p>'}
      ${summary.log.length ? `<h4>Recent AP changes</h4><ul>${summary.log.slice(-10).reverse().map(l => `<li>${esc(String(l.at).slice(0, 10))}: ${l.delta > 0 ? '+' : ''}${l.delta} AP${l.reason ? ` — ${esc(l.reason)}` : ''}</li>`).join('')}</ul>` : ''}
      </section>` : '<section class="tfrs-section"><p>Select a character above to give Attunement Points.</p></section>';
    return `${accountHtml}
      <section class="tfrs-section"><h3>Attunement catalog</h3>
      <p>Force Powers players can buy with AP. Each entry is a real PF2e spell or feat and keeps its PF2e rules; you choose the name players see, the AP cost, the required level (empty uses the PF2e level: feat level, or 2 × spell rank − 1) and, for spells, the FP each cast costs. Feats that need a per-character choice can't be added.</p>
      ${this.draft.length ? `<div class="kyber-attune-list">${this.draft.map(row).join('')}</div>` : '<p class="hint">The catalog is empty.</p>'}
      <div class="tfrs-buttons"><button type="button" data-attune-add="spell">Add spell…</button><button type="button" data-attune-add="feat">Add feat…</button><button type="button" data-attune-save>Save catalog</button></div>
      ${this.dirty ? '<p class="hint"><strong>Unsaved catalog changes.</strong></p>' : ''}</section>`;
  }
  activateListeners(html, rerender, actor) {
    if (!game.user?.isGM) return;
    const run = task => async event => { try { await task(event); } catch (error) { ui.notifications.error(error.message); } };
    html.find('[data-attune-field]').on('input change', event => {
      const {attuneField:field, index} = event.currentTarget.dataset;
      const entry = this.draft[Number(index)]; if (!entry) return;
      const value = event.currentTarget.value;
      entry[field] = field === 'name' ? value : field === 'levelOverride' && value === '' ? null : Number(value);
      this.dirty = true;
    });
    html.find('[data-attune-remove]').on('click', event => { this.draft.splice(Number(event.currentTarget.dataset.attuneRemove), 1); this.dirty = true; rerender(); });
    html.find('[data-attune-add]').on('click', run(async event => {
      const kind = event.currentTarget.dataset.attuneAdd;
      ui.notifications.info('Loading PF2e items…');
      const choices = (await itemChoices()).filter(c => c.type === kind);
      new ItemPicker({choices, onChoose:choice => void (async () => {
        try {
          if (this.draft.some(e => e.sourceUuid === choice.uuid)) throw Error(`${choice.name} is already in the catalog.`);
          this.draft.push(await catalogEntryFrom(choice.uuid)); this.dirty = true; rerender();
        } catch (error) { ui.notifications.error(error.message); }
      })()}).render({force:true});
    }));
    html.find('[data-attune-save]').on('click', run(async () => {
      await saveCatalog(this.saved, this.draft);
      this.reload(); rerender();
      ui.notifications.info('Attunement catalog saved.');
    }));
    html.find('[data-attune-grant]').on('click', run(async () => {
      if (!actor) throw Error('Select a character.');
      const delta = Number(html.find('[name="attuneDelta"]').val());
      const result = await grantAp(actor, delta, html.find('[name="attuneReason"]').val());
      ui.notifications.info(`${actor.name}: ${delta > 0 ? '+' : ''}${delta} AP. ${result.balance} AP available.`);
      rerender();
    }));
    html.find('[data-attune-open]').on('click', () => AttunementWindow.open(actor));
    html.find('[data-attune-undo]').on('click', run(async event => {
      const {attuneUndo:entryId, refund} = event.currentTarget.dataset;
      const name = apSummary(actor.id).purchases.find(p => p.entryId === entryId)?.name ?? 'this purchase';
      if (!await confirmDialog({title:'Remove purchase', content:`<p>Remove <strong>${esc(name)}</strong> from ${esc(actor.name)}${refund === '1' ? ' and refund its AP' : ' without a refund'}? The item is deleted from the character.</p>`, yes:'Remove'})) return;
      const result = await removePurchase(actor, entryId, refund === '1');
      ui.notifications.info(`${name} removed. ${actor.name} has ${result.balance} AP.`);
      rerender();
    }));
  }
}
