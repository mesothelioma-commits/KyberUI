/**
 * RC57: GM item renames (for example Healing Potion → Bacta Shot).
 *
 * The GM picks a source item (any Item compendium entry, or a World Item) and a
 * new name. A reviewed apply renames the real items everywhere they already
 * exist: World Items, every actor's inventory and unlinked tokens on scenes.
 * New copies are renamed as they are created. PF2e rules keep working because
 * the item's slug is written from its original name before the name changes.
 *
 * Only items still carrying the source name (or KyberUI's last managed name)
 * are renamed; an item someone renamed by hand is left alone. Removing a rename
 * restores the original name only on items still carrying the managed name.
 * Compendium entries are never changed.
 */
import {KyberApplication} from './kyber-app.mjs';
import {esc, confirmDialog, resultDialog} from './kyber-ui-helpers.mjs';

const ID = 'tfrs-kyber-alpha';
export const RENAME_SETTING = 'itemRenames';
const NAME_LIMIT = 120;

export const emptyRenames = () => ({revision:0, entries:{}});

/** Normalize a source UUID to Foundry's full form (Compendium.<pack>.Item.<id>). */
export function normalizeUuid(uuid) {
  const value = typeof uuid === 'string' ? uuid.trim() : '';
  if (!value) return '';
  const parts = value.split('.');
  if (parts[0] === 'Compendium' && parts.length === 4) return [...parts.slice(0, 3), 'Item', parts[3]].join('.');
  return value;
}

export function validateItemName(value) {
  const name = String(value ?? '').trim().replace(/\s+/g, ' ');
  if (!name) throw Error('Enter a new name.');
  if (name.length > NAME_LIMIT || /[<>]/.test(name)) throw Error(`Use up to ${NAME_LIMIT} characters without angle brackets.`);
  return name;
}

export function getRenames() {
  const raw = game.settings.get(ID, RENAME_SETTING);
  const data = raw && typeof raw === 'object' ? raw : {};
  const entries = {};
  for (const [key, e] of Object.entries(data.entries ?? {})) {
    if (!e || typeof e.name !== 'string' || typeof e.originalName !== 'string') continue;
    entries[normalizeUuid(key)] = {name:e.name, originalName:e.originalName, type:String(e.type ?? ''), source:String(e.source ?? '')};
  }
  return {revision:Number(data.revision) || 0, entries};
}

/** Every source key an item could have come from. */
export function sourceKeys(item) {
  const keys = new Set();
  const stats = item?._stats ?? item?._source?._stats ?? {};
  for (const value of [stats.compendiumSource, stats.duplicateSource, item?.flags?.core?.sourceId, item?._source?.flags?.core?.sourceId]) {
    const key = normalizeUuid(value);
    if (key) keys.add(key);
  }
  if (!item?.parent && item?.uuid) keys.add(item.uuid);
  return keys;
}
export function entryFor(item, entries) {
  for (const key of sourceKeys(item)) if (Object.hasOwn(entries, key)) return [key, entries[key]];
  return null;
}

const managed = item => {
  const f = item?.flags?.[ID] ?? {};
  return typeof f.managedName === 'string' && typeof f.originalName === 'string' ? {managedName:f.managedName, originalName:f.originalName} : null;
};

/** World Items, every actor's items and unlinked token actors' items. */
export function allItems() {
  const out = [];
  const seenActors = new Set();
  for (const item of game.items ?? []) out.push({item, owner:'World Items'});
  for (const actor of game.actors ?? []) {
    seenActors.add(actor);
    for (const item of actor.items ?? []) out.push({item, owner:actor.name});
  }
  for (const scene of game.scenes ?? []) {
    for (const token of scene.tokens ?? []) {
      const actor = token.actor;
      if (token.actorLink || !actor || seenActors.has(actor)) continue;
      seenActors.add(actor);
      for (const item of actor.items ?? []) out.push({item, owner:`${token.name ?? actor.name} (token on ${scene.name})`});
    }
  }
  return out;
}

const fallbackSlug = name => String(name).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
export const slugFor = name => (globalThis.game?.pf2e?.system?.sluggify ?? fallbackSlug)(name);

/**
 * What applying `next` (compared with the saved `previous` entries) would do.
 * rename: item gets the new name; restore: a removed rename is undone;
 * skipped: the item was renamed by hand and is kept.
 */
export function planRenames(next, previous, items = allItems()) {
  const plan = {rename:[], restore:[], skipped:[]};
  for (const {item, owner} of items) {
    const tag = managed(item);
    const hit = entryFor(item, next);
    const row = (to, extra = {}) => ({uuid:item.uuid, id:item.id, owner, from:item.name, to, item, ...extra});
    if (hit) {
      const [key, entry] = hit;
      if (item.name === entry.name) continue;
      if (item.name === entry.originalName || (tag && item.name === tag.managedName)) {
        plan.rename.push(row(entry.name, {key, originalName:tag?.originalName ?? item.name, slug:item.system?.slug ? null : slugFor(tag?.originalName ?? item.name)}));
      } else plan.skipped.push(row(item.name, {key, reason:'renamed by hand'}));
    } else if (tag && entryFor(item, previous)) {
      if (item.name === tag.managedName) plan.restore.push(row(tag.originalName));
      else plan.restore.push(row(item.name, {clearOnly:true}));
    }
  }
  return plan;
}
export const planSignature = plan => JSON.stringify([...plan.rename, ...plan.restore].map(r => [r.uuid, r.from, r.to]).sort());

function updateFor(row) {
  if (row.originalName !== undefined) {
    const update = {_id:row.id, name:row.to, [`flags.${ID}.originalName`]:row.originalName, [`flags.${ID}.managedName`]:row.to};
    if (row.slug) update['system.slug'] = row.slug;
    return update;
  }
  return {_id:row.id, name:row.to, [`flags.${ID}.originalName`]:null, [`flags.${ID}.managedName`]:null};
}

async function saveRenames(previous, entries) {
  const current = getRenames();
  if (current.revision !== previous.revision) throw Error('Item names were changed elsewhere. Review again.');
  const next = {revision:previous.revision + 1, entries};
  await game.settings.set(ID, RENAME_SETTING, next);
  const back = getRenames();
  if (back.revision !== next.revision || JSON.stringify(back.entries) !== JSON.stringify(entries)) throw Error('Item names did not save.');
  return back;
}

/**
 * GM only. Saves the entries, then writes exactly the reviewed plan, refusing if
 * any item changed since the review. Each write is read back.
 */
export async function applyRenames(previous, entries, reviewed) {
  if (!game.user?.isGM) throw Error('Only a GM can rename items.');
  const fresh = planRenames(entries, previous.entries);
  if (planSignature(fresh) !== planSignature(reviewed)) throw Error('Items changed since the review. Review again.');
  await saveRenames(previous, entries);
  const groups = new Map();
  for (const row of [...fresh.rename, ...fresh.restore]) {
    const parent = row.item.parent ?? null;
    if (!groups.has(parent)) groups.set(parent, []);
    groups.get(parent).push(row);
  }
  const report = {renamed:0, restored:0, failed:[]};
  for (const [parent, rows] of groups) {
    const updates = rows.map(updateFor);
    try {
      if (parent) await parent.updateEmbeddedDocuments('Item', updates);
      else await (globalThis.CONFIG?.Item?.documentClass ?? globalThis.Item).updateDocuments(updates);
    } catch (error) {
      for (const row of rows) report.failed.push(`${row.owner}: ${row.from} (${error.message})`);
      continue;
    }
    for (const row of rows) {
      const live = parent ? parent.items?.get(row.id) : game.items?.get(row.id);
      if (live?.name !== row.to) report.failed.push(`${row.owner}: ${row.from} did not change`);
      else if (row.originalName !== undefined) report.renamed++;
      else if (!row.clearOnly) report.restored++;
    }
  }
  return report;
}

/** New copies of a renamed item (drag, purchase, import) get the new name. */
export function renameOnCreate(item, _data, _options, userId) {
  if (userId !== undefined && userId !== game.user?.id) return;
  let entries;
  try { entries = getRenames().entries; } catch { return; }
  if (!Object.keys(entries).length) return;
  const hit = entryFor(item, entries);
  if (!hit) return;
  const [, entry] = hit;
  if (item.name !== entry.originalName) return;
  const change = {name:entry.name, flags:{[ID]:{originalName:item.name, managedName:entry.name}}};
  if (!item.system?.slug) change.system = {slug:slugFor(item.name)};
  item.updateSource(change);
}

export function registerItemRenames() {
  game.settings.register(ID, RENAME_SETTING, {name:'Item renames', scope:'world', config:false, type:Object, default:emptyRenames()});
  Hooks.on('preCreateItem', renameOnCreate);
}

/** All World Items and Item compendium entries, for the picker. */
export async function itemChoices() {
  const out = [];
  for (const item of game.items ?? []) out.push({uuid:item.uuid, name:item.name, type:item.type, img:item.img, pack:'World Items'});
  for (const pack of game.packs ?? []) {
    if (pack.metadata?.type !== 'Item' && pack.documentName !== 'Item') continue;
    try {
      for (const e of await pack.getIndex({fields:['img']})) {
        out.push({uuid:normalizeUuid(e.uuid ?? `Compendium.${pack.collection}.Item.${e._id}`), name:e.name, type:e.type, img:e.img, pack:pack.title ?? pack.collection});
      }
    } catch (error) { console.warn('KyberUI item index skipped', pack.collection, error); }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** Searchable item picker: shows the first 200 matches. */
export class ItemPicker extends KyberApplication {
  static DEFAULT_OPTIONS = {id:'kyber-item-picker', window:{title:'Choose an item to rename', icon:'fa-solid fa-tag'}, position:{width:520}};
  constructor({choices = [], onChoose = null} = {}) { super(); this.choices = choices; this.onChoose = onChoose; this.query = ''; }
  matches() {
    const q = this.query.toLowerCase();
    return (q ? this.choices.filter(c => c.name.toLowerCase().includes(q)) : this.choices).slice(0, 200);
  }
  listHtml() {
    const rows = this.matches();
    return rows.length ? rows.map(c => `<option value="${esc(c.uuid)}">${esc(c.name)} · ${esc(c.type)} (${esc(c.pack)})</option>`).join('') : '<option disabled>No matching items</option>';
  }
  html() {
    return `<form class="tfrs-form"><p>Pick the item to rename. Its copies everywhere in this world can then be renamed. Up to 200 matches are listed; type to narrow them.</p>
      <input type="search" class="tfrs-choice-filter" placeholder="Search ${this.choices.length.toLocaleString('en')} items" aria-label="Search items" value="${esc(this.query)}">
      <select class="tfrs-choice-select" size="14">${this.listHtml()}</select>
      <div class="tfrs-buttons"><button type="button" data-action="choose">Rename this item</button><button type="button" data-action="cancel">Cancel</button></div></form>`;
  }
  activateListeners(html) {
    html.find('.tfrs-choice-filter').on('input', event => {
      this.query = event.currentTarget.value;
      const select = html.find('.tfrs-choice-select')[0];
      if (select) select.innerHTML = this.listHtml();
    });
    const choose = () => {
      const uuid = html.find('.tfrs-choice-select').val();
      const choice = this.choices.find(c => c.uuid === uuid);
      if (!choice) { ui.notifications.warn('Select an item first.'); return; }
      this.onChoose?.(choice);
      void this.close();
    };
    html.find('[data-action="choose"]').on('click', choose);
    html.find('.tfrs-choice-select').on('dblclick', choose);
    html.find('[data-action="cancel"]').on('click', () => void this.close());
  }
}

const reviewList = (rows, render, limit = 40) => rows.length ? `<ul>${rows.slice(0, limit).map(render).join('')}${rows.length > limit ? `<li>… and ${rows.length - limit} more</li>` : ''}</ul>` : '<p>None.</p>';

/** Names tab section: the GM's item renames. */
export class ItemRenameEditor {
  constructor() { this.reload(); }
  reload() { this.saved = getRenames(); this.draft = structuredClone(this.saved.entries); }
  bodyHtml() {
    if (!game.user?.isGM) return '';
    const rows = Object.entries(this.draft).sort((a, b) => a[1].originalName.localeCompare(b[1].originalName));
    const row = ([key, e]) => `<div class="kyber-rename-row" data-rename-key="${esc(key)}">
        <span class="kyber-rename-from" title="${esc(key)}">${esc(e.originalName)} <small>${esc(e.type)} · ${esc(e.source)}</small></span>
        <span aria-hidden="true">→</span>
        <input type="text" maxlength="${NAME_LIMIT}" value="${esc(e.name)}" data-rename-name="${esc(key)}" aria-label="New name for ${esc(e.originalName)}">
        <button type="button" data-rename-remove="${esc(key)}" title="Stop renaming; restore the original name">Remove</button></div>`;
    return `<section class="tfrs-section kyber-item-renames"><h3>Item names</h3>
      <p>Rename any item, for example Healing Potion → Bacta Shot. <strong>This renames the real items</strong> in World Items, on every character and NPC, and on unlinked tokens, plus every new copy from now on. PF2e rules keep working: the item keeps its PF2e slug. Items someone renamed by hand are left alone. Compendiums are not changed.</p>
      ${rows.length ? `<div class="kyber-rename-list">${rows.map(row).join('')}</div>` : '<p class="hint">No item renames yet.</p>'}
      <div class="tfrs-buttons"><button type="button" data-rename-add>Add item…</button><button type="button" data-rename-review>Review and rename items</button></div>
      <p class="hint">Each item variant is its own entry (for example Healing Potion (Minor) and (Lesser)). Removing an entry restores the original name on items that still carry the new name.</p></section>`;
  }
  activateListeners(html, rerender) {
    if (!game.user?.isGM) return;
    html.find('[data-rename-name]').on('input change', event => {
      const key = event.currentTarget.dataset.renameName;
      if (this.draft[key]) this.draft[key].name = event.currentTarget.value;
    });
    html.find('[data-rename-remove]').on('click', event => { delete this.draft[event.currentTarget.dataset.renameRemove]; rerender(); });
    html.find('[data-rename-add]').on('click', async () => {
      try {
        ui.notifications.info('Loading items…');
        const choices = await itemChoices();
        new ItemPicker({choices, onChoose:choice => {
          const key = normalizeUuid(choice.uuid);
          this.draft[key] ??= {name:choice.name, originalName:choice.name, type:choice.type ?? '', source:choice.pack ?? ''};
          rerender();
        }}).render({force:true});
      } catch (error) { ui.notifications.error(error.message); }
    });
    html.find('[data-rename-review]').on('click', () => void this.review(rerender).catch(error => ui.notifications.error(error.message)));
  }
  /** Validated draft entries; an entry whose new name equals its original is dropped. */
  entries() {
    const out = {};
    for (const [key, e] of Object.entries(this.draft)) {
      const name = validateItemName(e.name);
      if (name !== e.originalName) out[key] = {...e, name};
    }
    return out;
  }
  async review(rerender) {
    const entries = this.entries();
    const plan = planRenames(entries, this.saved.entries);
    const changedEntries = JSON.stringify(entries) !== JSON.stringify(this.saved.entries);
    if (!changedEntries && !plan.rename.length && !plan.restore.length) { ui.notifications.info('Nothing to change: every item already has its name.'); return; }
    const item = r => `<li>${esc(r.owner)}: ${esc(r.from)} → ${esc(r.to)}</li>`;
    const content = `<p>Item names to save: ${Object.keys(entries).length}.</p>
      <h4>Rename (${plan.rename.length})</h4>${reviewList(plan.rename, item)}
      <h4>Restore original name (${plan.restore.filter(r => !r.clearOnly).length})</h4>${reviewList(plan.restore.filter(r => !r.clearOnly), item)}
      ${plan.skipped.length ? `<h4>Kept, renamed by hand (${plan.skipped.length})</h4>${reviewList(plan.skipped, r => `<li>${esc(r.owner)}: ${esc(r.from)}</li>`)}` : ''}
      <p>Back up the world first. New copies of these items will also get the new name.</p>`;
    if (!await confirmDialog({title:'Review item names', content, yes:'Save and rename'})) return;
    const report = await applyRenames(this.saved, entries, plan);
    this.reload(); rerender();
    await resultDialog({title:'Item names', content:`<p>Renamed ${report.renamed} item(s); restored ${report.restored}.</p>${report.failed.length ? `<h4>Not changed</h4><ul>${report.failed.map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}`});
  }
}
