/** World display labels for native PF2e ancestries, languages and skills. */
import {SKILL_ALIASES} from './force-rules.mjs';
import {KyberApplication} from './kyber-app.mjs';
import {confirmDialog} from './kyber-ui-helpers.mjs';
const MODULE = 'tfrs-kyber-alpha';
const SETTING = 'ancestryLanguageNames';
const MODES = {pathfinder: 'Pathfinder', both: 'Both', starwars: 'Star Wars'};
const empty = () => ({revision: 0, mode: 'both', ancestries: {}, languages: {}});
const setting = () => JSON.parse(game.settings.get(MODULE, SETTING));
const esc = text => String(text ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const sorted = list => list.sort((a,b) => a.name.localeCompare(b.name));
// Worlds saved before RC52 have no skills field. A saved empty map means the
// GM cleared every skill alias; only a missing map inherits the defaults.
const skillAliases = state => state.skills ?? SKILL_ALIASES;
const groups = {ancestries:'Ancestry', languages:'Language', skills:'Skill', icons:'Ancestry icon', descriptions:'Ancestry description'};
// RC55: custom ancestry icons. A missing map means no custom icons.
const ancestryIcons = state => state.icons ?? {};
const catalogGroup = group => (group === 'icons' || group === 'descriptions') ? 'ancestries' : group;
// RC56: custom ancestry descriptions (slug -> sanitized HTML). A missing map means none.
const ancestryDescriptions = state => state.descriptions ?? {};
const DESCRIPTION_LIMIT = 20000;
const DESCRIPTION_TAGS = new Set(['p','br','strong','b','em','i','u','s','h2','h3','h4','h5','h6','ul','ol','li','blockquote','hr','span','div','a','table','thead','tbody','tr','th','td','img','code','sup','sub']);
const DESCRIPTION_ATTRIBUTES = new Set(['class','title','alt','colspan','rowspan','data-uuid','data-id','data-type','data-pack']);
const VOID_TAGS = new Set(['br','hr','img']);
const escapeAttribute = value => String(value).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function safeUrl(value) {
  const url = String(value ?? '').trim();
  if (!url || /[\u0000-\u001F\u007F\\]/u.test(url)) return false;
  if (/^https?:\/\//i.test(url) || url.startsWith('#')) return true;
  return !/^[a-z][a-z0-9+.-]*:/i.test(url) && !url.startsWith('//');
}
/**
 * Allow-list HTML cleaner for GM-written ancestry descriptions: keeps ordinary
 * formatting, links and images; drops scripts, styles, frames, event handlers
 * and unsafe URLs; escapes any stray angle brackets in text.
 */
export function sanitizeDescription(value) {
  const raw = String(value ?? '').trim();
  if (raw.length > DESCRIPTION_LIMIT) throw Error(`Keep a description under ${DESCRIPTION_LIMIT.toLocaleString('en')} characters.`);
  const html = raw.replace(/<!--[\s\S]*?(?:-->|$)/g,'').replace(/<(script|style|iframe|object|embed|template|noscript|svg|math|textarea|select)\b[\s\S]*?(?:<\/\1\s*>|$)/gi,'');
  const tag = /<\/?([a-zA-Z][a-zA-Z0-9-]*)\b((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
  let out = '', last = 0, match;
  const text = t => t.replace(/</g,'&lt;').replace(/>/g,'&gt;');
  while ((match = tag.exec(html))) {
    out += text(html.slice(last, match.index)); last = tag.lastIndex;
    const name = match[1].toLowerCase();
    if (!DESCRIPTION_TAGS.has(name)) continue;
    if (match[0].startsWith('</')) { if (!VOID_TAGS.has(name)) out += `</${name}>`; continue; }
    const kept = [];
    for (const a of match[2].matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) {
      const key = a[1].toLowerCase(), val = a[2] ?? a[3] ?? a[4] ?? '';
      if ((key === 'href' && name === 'a') || (key === 'src' && name === 'img')) { if (safeUrl(val)) kept.push(`${key}="${escapeAttribute(val.trim())}"`); }
      else if (DESCRIPTION_ATTRIBUTES.has(key)) kept.push(`${key}="${escapeAttribute(val)}"`);
    }
    out += `<${name}${kept.length ? ' ' + kept.join(' ') : ''}>`;
  }
  return (out + text(html.slice(last))).trim();
}
const valueFor = (group, value) => group === 'icons' ? validateIcon(value) : group === 'descriptions' ? sanitizeDescription(value) : validateLabel(value);
const previousMap = (state, group) => group === 'skills' ? skillAliases(state) : group === 'icons' ? ancestryIcons(state) : group === 'descriptions' ? ancestryDescriptions(state) : state[group];
const IMAGE = /\.(webp|png|jpe?g|gif|svg|avif)$/i;
/** A Foundry file path or http(s) URL to an image; empty clears the icon. */
export function validateIcon(value) {
  const path = String(value ?? '').trim();
  if (!path) return '';
  if (path.length > 512 || /[\u0000-\u001F\u007F<>"'`\\]/u.test(path) || /(^|\/)\.\.(\/|$)/.test(path) ||
      (/^[a-z][a-z0-9+.-]*:/i.test(path) && !/^https?:\/\//i.test(path)) || !IMAGE.test(path.split(/[?#]/)[0])) {
    throw Error('Choose an image file (webp, png, jpg, gif, svg or avif) from Foundry\'s file browser.');
  }
  return path;
}
export function nativeSkillName(slug, fallback = slug) {
  const key = globalThis.CONFIG?.PF2E?.skills?.[slug]?.label ?? fallback;
  return globalThis.game?.i18n?.localize?.(key) ?? key;
}
function skillCatalog() {
  return new Map(Object.keys(CONFIG.PF2E.skills ?? {}).map(slug => [slug,{slug,name:nativeSkillName(slug)}]));
}
let catalogPromise;
let indexedCatalog;
let traitCatalog;
function nativeLabels() {
  const localRows = labels => new Map(Object.entries(labels ?? {}).map(([slug,key]) =>
    [slug,{slug,name:game.i18n.localize(key)}]));
  return traitCatalog ??= {ancestries:localRows(CONFIG.PF2E.ancestryTraits),languages:localRows(CONFIG.PF2E.languages),skills:skillCatalog()};
}

export function nameCatalog() {
  if (!catalogPromise) catalogPromise = loadCatalog().catch(error => { catalogPromise = null; throw error; });
  return catalogPromise;
}
async function loadCatalog() {
  const cfg = CONFIG.PF2E;
  const local = key => game.i18n.localize(key);
  const pack = game.packs.get('pf2e.ancestries');
  if (!pack) throw Error('PF2e ancestry compendium is unavailable.');
  const index = await pack.getIndex({fields:['system.slug','system.languages.value','system.additionalLanguages.value']});
  const ancestries = new Map();
  for (const row of index.values()) {
    const slug = row.system?.slug || game.pf2e.system.sluggify(row.name);
    ancestries.set(slug, {slug, id:row._id, name:row.name, img:row.img, trait:cfg.ancestryTraits[slug] ? local(cfg.ancestryTraits[slug]) : row.name,
      granted:row.system?.languages?.value ?? [], additional:row.system?.additionalLanguages?.value ?? []});
  }
  const languages = new Map(Object.entries(cfg.languages).map(([slug,key]) => [slug,{slug,name:local(key)}]));
  return indexedCatalog = {ancestries, languages, skills:skillCatalog()};
}

function validateLabel(value) {
  const label = String(value ?? '').trim();
  if ([...label].length > 80 || /[\u0000-\u001F\u007F<>]/u.test(label)) throw Error('Use a name of up to 80 characters without angle brackets or control characters.');
  return label;
}
export async function saveDisplayNames(before, mode, edits, catalog) {
  if (!game.user?.isGM) throw Error('Only a GM can save world display names.');
  if (!Object.hasOwn(MODES,mode)) throw Error('Unknown display mode.');
  if (JSON.stringify(setting()) !== JSON.stringify(before)) throw Error('Another GM changed the names. Reopen the editor to review them.');
  const next = structuredClone(before);
  next.mode = mode;
  for (const {group,slug,value} of edits) {
    if (!Object.hasOwn(groups,group) || !catalog[catalogGroup(group)]?.has(slug) || Object.hasOwn(Object.prototype,slug)) throw Error('Unknown PF2e entry.');
    const label = valueFor(group, value);
    if (group === 'icons') next.icons ??= {};
    if (group === 'descriptions') next.descriptions ??= {};
    if (group === 'skills' && (skillAliases(next)[slug] ?? '') === label) continue;
    if (group === 'skills') next.skills ??= {...SKILL_ALIASES};
    if (label) next[group][slug] = label;
    else delete next[group][slug];
  }
  if (JSON.stringify(before) === JSON.stringify(next)) return false;
  next.revision++;
  // An atomic string setting also preserves deletions across Foundry versions.
  await game.settings.set(MODULE,SETTING,JSON.stringify(next));
  const actual = setting();
  const equal = (a,b) => Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([k,v]) => Object.hasOwn(b,k) && b[k] === v);
  if (actual.revision !== next.revision || actual.mode !== next.mode || !equal(actual.ancestries,next.ancestries) || !equal(actual.languages,next.languages) || !equal(skillAliases(actual),skillAliases(next)) || !equal(ancestryIcons(actual),ancestryIcons(next)) || !equal(ancestryDescriptions(actual),ancestryDescriptions(next))) {
    throw Error('Display names changed during save. Reopen the editor and check the current names.');
  }
  refreshMounted();
  return true;
}
export function labelFor(native, alias, mode) {
  if (!alias || mode === 'pathfinder' || alias === native) return native;
  return mode === 'both' ? native + '/' + alias : alias;
}

const originals = new WeakMap();
const mounted = new Set();
const mountFor = new WeakMap();
const word = /[\p{L}\p{N}_]/u;
function hasBoundary(text,start,length) {
  return !word.test(text[start-1] || ' ') && !word.test(text[start+length] || ' ');
}
function renameText(native, entries, mode) {
  if (mode === 'pathfinder' || !entries.length) return native;
  // One pass over original text prevents chaining aliases or remapping part of a word.
  let result = '', i = 0;
  const lower = native.toLocaleLowerCase();
  while (i < native.length) {
    const hit = entries.find(e => lower.startsWith(e.from.toLocaleLowerCase(),i) && hasBoundary(native,i,e.from.length));
    if (!hit) { result += native[i++]; continue; }
    result += labelFor(native.slice(i,i+hit.from.length),hit.to,mode);
    i += hit.from.length;
  }
  return result;
}
function projectText(element, entries, mode, keyedAlias) {
  if (!element || element.isContentEditable || element.closest('input,textarea,[contenteditable]:not([contenteditable="false"]),.ProseMirror,script,style,pre,code')) return;
  for (const node of element.childNodes) {
    if (node.nodeType === 1) { projectText(node,entries,mode,keyedAlias); continue; }
    if (node.nodeType !== 3) continue;
    const previous = originals.get(node);
    const native = previous && previous.shown === node.nodeValue ? previous.native : node.nodeValue;
    // A typed label such as Common (Taldane) is one PF2e language.
    const shown = keyedAlias === undefined ? renameText(native,entries,mode)
      : native.replace(/\S(?:[\s\S]*\S)?/u, label => labelFor(label,keyedAlias,mode));
    if (shown !== node.nodeValue) node.nodeValue = shown;
    if (shown === native) originals.delete(node);
    else originals.set(node,{native,shown});
  }
}
function aliasEntries(rows, aliases) {
  const entries = [];
  for (const [slug,to] of Object.entries(aliases)) {
    const item = rows.get(slug);
    if (item) for (const from of new Set([item.name,item.trait].filter(Boolean))) entries.push({slug,from,to});
  }
  return entries.sort((a,b) => b.from.length-a.from.length);
}
const SPECIES_FLAG = 'speciesName';
/** The GM-set species name shown on this character's sheet, if any. */
export function speciesNameOf(actor) {
  if (actor?.type !== 'character') return '';
  const value = actor.getFlag?.(MODULE,SPECIES_FLAG);
  return typeof value === 'string' ? value.trim() : '';
}
/** GM only: set or clear one character's species name, then read it back. */
export async function setSpeciesName(actor, value) {
  if (!game.user?.isGM) throw Error('Only a GM can change a species name.');
  if (actor?.type !== 'character') throw Error('Select a character.');
  const label = validateLabel(value);
  if (label) await actor.setFlag(MODULE,SPECIES_FLAG,label);
  else if (actor.getFlag(MODULE,SPECIES_FLAG) !== undefined) await actor.unsetFlag(MODULE,SPECIES_FLAG);
  if (speciesNameOf(actor) !== label) throw Error(`${actor.name}'s species name did not save.`);
  refreshMounted();
  return label;
}
/** GM dialog to edit a character's species name. */
export async function editSpeciesName(actor) {
  const D = globalThis.foundry?.applications?.api?.DialogV2;
  if (!D) throw Error('Foundry dialogs are unavailable.');
  const current = speciesNameOf(actor);
  const choice = await D.wait({window:{title:`Species name: ${actor.name}`}, rejectClose:false, modal:true,
    content:`<p>Shown on this character's sheet instead of the ancestry's Star Wars name. The PF2e ancestry and its rules are unchanged, and the display mode still applies.</p>
      <label>Species name <input type="text" name="speciesName" maxlength="80" value="${esc(current)}" placeholder="World ancestry name"></label>`,
    buttons:[{action:'save',label:'Save',default:true,callback:(_e,button)=>({value:button.form.elements.speciesName.value})},
      {action:'clear',label:'Use the ancestry name',callback:()=>({value:''})},{action:'cancel',label:'Cancel'}]});
  if (!choice || typeof choice !== 'object') return null;
  return setSpeciesName(actor, choice.value);
}
/** GM pencil next to the ancestry on a PF2e character sheet. */
function mountSpeciesButton(app, html) {
  if (!game.user?.isGM) return;
  const actor = app?.actor ?? app?.document;
  if (actor?.type !== 'character') return;
  for (const root of new Set([elementOf(html), elementOf(app.element)].filter(Boolean))) {
    for (const value of root.querySelectorAll('.detail.ancestry.selected h3 .value')) {
      if (value.parentElement.querySelector('.kyber-species-edit')) continue;
      const button = root.ownerDocument.createElement('a');
      button.className = 'kyber-species-edit';
      button.setAttribute('role','button'); button.tabIndex = 0;
      button.dataset.tooltip = 'KyberUI: species name for this character';
      button.setAttribute('aria-label','Edit species name for this character');
      button.innerHTML = '<i class="fa-solid fa-pen-to-square"></i>';
      const open = event => { event.preventDefault(); event.stopPropagation(); void editSpeciesName(actor).catch(error => ui.notifications.error(error.message)); };
      button.addEventListener('click',open);
      button.addEventListener('keydown',event => { if (event.key === 'Enter' || event.key === ' ') open(event); });
      value.after(button);
    }
  }
}
const descriptionCache = new Map();
async function enrichDescription(html) {
  const TE = globalThis.foundry?.applications?.ux?.TextEditor?.implementation ?? globalThis.TextEditor;
  if (!TE?.enrichHTML) return html;
  try { return await TE.enrichHTML(html, {async:true}); } catch { return html; }
}
/**
 * RC56: on an ancestry item sheet, show the GM's Star Wars description in Star
 * Wars and Both modes. The PF2e description stays in the document; Both mode
 * keeps it one click away, and Pathfinder mode shows only it.
 */
export async function projectDescription(app, root, state) {
  const item = app?.item ?? app?.document;
  if (item?.type !== 'ancestry' || !root?.querySelectorAll) return;
  const slug = item.slug ?? item.system?.slug;
  const custom = state.mode !== 'pathfinder' && slug ? ancestryDescriptions(state)[slug] : '';
  for (const main of root.querySelectorAll('section.tab.description section.main, [data-tab="description"] section.main')) {
    const key = custom ? `${slug}:${state.mode}:${state.revision}` : '';
    if ((main.dataset.kyberDescription ?? '') === key) continue;
    main.querySelectorAll(':scope > .kyber-description, :scope > .kyber-native-toggle').forEach(el => el.remove());
    main.classList.remove('kyber-sw-description');
    delete main.dataset.kyberDescription;
    if (!custom) continue;
    main.dataset.kyberDescription = key;
    const cacheKey = `${slug}:${state.revision}`;
    if (!descriptionCache.has(cacheKey)) descriptionCache.set(cacheKey, enrichDescription(custom));
    const enriched = await descriptionCache.get(cacheKey);
    if (main.dataset.kyberDescription !== key) continue; // a newer render took over
    const doc = main.ownerDocument;
    const block = doc.createElement('div');
    block.className = 'kyber-description';
    block.innerHTML = enriched;
    if (state.mode === 'both') {
      const toggle = doc.createElement('details');
      toggle.className = 'kyber-native-toggle';
      toggle.innerHTML = '<summary>Pathfinder description</summary>';
      main.prepend(block, toggle);
    } else {
      main.classList.add('kyber-sw-description');
      main.prepend(block);
    }
  }
}
/** The PF2e text of an element, before any projection. */
function nativeText(element) {
  let text = '';
  for (const node of element?.childNodes ?? []) {
    if (node.nodeType === 3) { const previous = originals.get(node); text += previous && previous.shown === node.nodeValue ? previous.native : node.nodeValue; }
    else if (node.nodeType === 1) text += nativeText(node);
  }
  return text;
}
const originalIcons = new WeakMap();
/** Show a custom icon on a picker row's image, or put the PF2e icon back. */
function projectIcon(img, path) {
  if (!img?.getAttribute) return;
  if (path) {
    if (!originalIcons.has(img)) originalIcons.set(img,img.getAttribute('src'));
    if (img.getAttribute('src') !== path) img.setAttribute('src',path);
  } else if (originalIcons.has(img)) {
    const native = originalIcons.get(img);
    originalIcons.delete(img);
    if (native == null) img.removeAttribute('src'); else img.setAttribute('src',native);
  }
}
/** Change visible structured labels only. All input names, attribute IDs, values and document data stay native. */
export function projectNames(app,root,catalog,state) {
  const ancestry = aliasEntries(catalog.ancestries,state.ancestries);
  const language = aliasEntries(catalog.languages,state.languages);
  const skills = aliasEntries(catalog.skills ?? new Map(),skillAliases(state));
  const referenceNames = [...ancestry,...skills].sort((a,b) => b.from.length-a.from.length);
  const apply = (selector, entries) => { for (const el of root.querySelectorAll(selector)) projectText(el,entries,state.mode); };
  const actor = app?.actor ?? app?.document;
  const ancestrySlug = actor?.ancestry?.slug ?? actor?.ancestry?.system?.slug;
  // RC56: a GM-set species name for this character replaces the world alias here.
  const species = speciesNameOf(actor);
  const worldAlias = ancestrySlug && Object.hasOwn(state.ancestries,ancestrySlug) ? state.ancestries[ancestrySlug] : undefined;
  for (const label of root.querySelectorAll('.detail.ancestry .value')) {
    projectText(label, ancestry, state.mode, species || worldAlias);
  }
  apply('[data-item-type="ancestry"] .item-name, .tags.traits .tag, .tags .tag[data-trait]:not(.rarity), tagify-tags[name="system.traits.value"] .tagify__tag-text, .tagify[name="system.traits.value"] .tagify__tag-text, .traits-list .tag, .tags:not(.light) .tag[data-slug]:not(.rarity), [data-weakness], [data-immunity], [data-resistance], [data-item-type="lore"] .name:not(input), [data-item-type="lore"] [data-action="roll-check"]:not(.modifier):not(.d20), a[data-uuid^="Compendium.pf2e.ancestries."], .tags .tag[data-tooltip^="PF2E.Trait"]', ancestry);
  if (species) for (const el of root.querySelectorAll('[data-item-type="ancestry"] .item-name')) projectText(el,[],state.mode,species);
  const ancestryPack = app?.collection?.collection === 'pf2e.ancestries' || app?.collection?.metadata?.id === 'pf2e.ancestries';
  if (ancestryPack) apply('[data-document-id] .entry-name',ancestry);
  const item = app?.item ?? app?.document;
  const ancestrySheet = item?.type === 'ancestry';
  if (item?.pack?.startsWith('pf2e.') || item?.sourceId?.startsWith('Compendium.pf2e.')) {
    apply('.item-description .editor-content:not([contenteditable]), [data-tab="description"] .editor-content:not([contenteditable])',referenceNames);
  }
  if (ancestrySheet) {
    apply('.window-title, .item-title:not(input), .item-name:not(input)',ancestry);
    apply('.item-summary .description, .editor-content:not([contenteditable])',referenceNames);
    apply('.form-group-trait .abc-traits-list .tag-legacy',language);
    // RC66: the GM's custom icon on the ancestry's own sheet header too (GM report:
    // it showed only in the ancestry picker). Display only: item.img is unchanged,
    // so PF2e's image editor still opens on the saved image.
    const slug = item.slug ?? item.system?.slug;
    const icons = ancestryIcons(state);
    const custom = state.mode !== 'pathfinder' && slug && Object.hasOwn(icons,slug) ? icons[slug] : '';
    for (const img of root.querySelectorAll('.sheet-header img[data-edit="img"]')) projectIcon(img, custom);
  }
  if (/CompendiumBrowser/.test(app?.constructor?.name ?? '')) {
    for (const group of root.querySelectorAll('fieldset')) {
      if (group.querySelector('.filter-conjunction')) for (const el of group.querySelectorAll('.sv-item--content, [role="option"]')) projectText(el,ancestry,state.mode);
    }
    apply('.result-link',ancestry);
    apply('[data-filter-type="traits"] label, [data-filter-name="traits"] label, [data-field="traits"] label, .tags .tag:not(.rarity)',ancestry);
  }
  if (isAncestryPicker(app)) {
    // PF2e's ancestry picker (opened from the character sheet) lists world and
    // compendium items. PF2e 8.6 searches its own name index, which
    // indexPickerAliases extends with the world names; older builds match the visible row text.
    // A pf2e.ancestries row resolves by document ID to its slug; other rows match by name.
    const resolve = pickerSlugs(catalog);
    const icons = ancestryIcons(state);
    for (const row of root.querySelectorAll('li[data-uuid]')) {
      const name = row.querySelector('.name');
      if (!name) continue;
      const {keyed, slug} = resolve(row.dataset?.uuid, nativeText(name));
      if (keyed) projectText(name,[],state.mode,Object.hasOwn(state.ancestries,keyed) ? state.ancestries[keyed] : undefined);
      else projectText(name,ancestry,state.mode);
      // RC55: the GM's custom icon, in Star Wars and Both modes.
      projectIcon(row.querySelector('img'), state.mode !== 'pathfinder' && slug && Object.hasOwn(icons,slug) ? icons[slug] : '');
    }
  }
  for (const el of root.querySelectorAll('.languages [data-slug]')) {
    const slug=el.dataset.slug;
    projectText(el,language.filter(entry=>entry.slug===slug),state.mode,state.languages[slug]);
  }
  apply('[data-attribute="languages"] .tag, [data-property="system.languages"] option[value], [data-property="system.additionalLanguages"] option[value]',language);
  apply('.prerequisites, .item-prerequisites, [name="system.prerequisites.value"] .tagify__tag-text, .recall-knowledge .section-body',referenceNames);
  // Work from the native skill slug wherever it is present. For composite
  // labels only substitute the skill name, leaving notes, bonuses and DCs intact.
  function applySkill(element, slug) {
    projectText(element,skills.filter(entry => entry.slug === slug),state.mode);
  }
  for (const row of root.querySelectorAll('[data-statistic]:not([data-item-type="lore"])')) {
    const slug = row.dataset.statistic;
    if (!catalog.skills?.has(slug)) continue;
    for (const el of row.querySelectorAll('.name:not(input), a.roll[data-action="roll-check"]:not([data-variant])')) applySkill(el,slug);
  }
  for (const box of root.querySelectorAll('.modifiers-tooltip[data-stat]')) {
    applySkill(box.querySelector('.sidebar_title h2'),box.dataset.stat);
  }
  for (const option of root.querySelectorAll('select[name="system.initiative.statistic"] option[value]')) applySkill(option,option.value);
  for (const el of root.querySelectorAll('[data-kyber-skill]')) applySkill(el,el.dataset.kyberSkill);
  for (const link of root.querySelectorAll('.inline-check[data-pf2-check]')) {
    const label = link.querySelector('.label');
    if (label) applySkill(label,link.dataset.pf2Check);
  }
  for (const picker of root.querySelectorAll('[data-config-types="skills"][data-property="system.trainedSkills"]')) {
    for (const tag of picker.closest('.form-group')?.querySelectorAll('.abc-traits-list .tag-legacy') ?? []) {
      projectText(tag,skills,state.mode);
    }
  }
  if (app?.options?.id === 'recall-knowledge-breakdown') apply('tbody tr td:first-child',skills);
  if (isNpcSkillsEditor(app)) apply('label.name[for$="-modifier"], .skill-selector select option[value]',skills);
  function rollSkills(context) {
    // Skill checks include <slug>-check. Initiative may inherit the native
    // skill domain or carry the base slug in roll options. Lore has its own slug.
    const domains = new Set(context.domains ?? []);
    const options = new Set(context.options ?? []);
    return skills.filter(({slug}) => domains.has(slug) || domains.has(slug+'-check') ||
      (context.type === 'initiative' && options.has(slug)));
  }
  if (isSkillCheck(app?.context)) apply('.window-title',rollSkills(app.context));
  const check = app?.flags?.pf2e?.context;
  if (app?.isContentVisible !== false && isSkillCheck(check)) {
    apply('.flavor-text h4.action, .dice-roll .dice-flavor',rollSkills(check));
  }
  const languagePicker = app?.options?.id === 'language-selector' || app?.constructor?.name === 'LanguageSelector' ||
    app?.options?.configTypes?.includes('languages');
  const traitPicker = app?.options?.configTypes?.some(t => ['creatureTraits','ancestryTraits','featTraits'].includes(t));
  const skillPicker = app?.options?.configTypes?.includes('skills');
  if (languagePicker || traitPicker || skillPicker) {
    for (const label of root.querySelectorAll('label.option')) {
      const slug = label.querySelector('input[name]')?.getAttribute('name');
      if (skillPicker) { applySkill(label.querySelector('span'),slug); continue; }
      projectText(label.querySelector('span'), (languagePicker?language:ancestry).filter(entry=>entry.slug===slug),state.mode,(languagePicker?state.languages:state.ancestries)[slug]);
    }
  }
  // Lore on an editable PC sheet has a native rename field. An adjacent display
  // label keeps the saved title and its inline editor independent.
  const editableNames = ancestrySheet ? '[data-item-type="lore"] input.name, .sheet-header input[name="name"]' : '[data-item-type="lore"] input.name';
  for (const input of root.querySelectorAll(editableNames)) {
    const value = input.value, shown = renameText(value,ancestry,state.mode);
    let display = input.parentElement.querySelector('.kyber-displayed-name');
    if (shown === value) { display?.remove(); input.classList.remove('kyber-native-name'); continue; }
    if (!display) {
      display = input.ownerDocument.createElement('button');
      display.type = 'button'; display.className = 'kyber-displayed-name';
      if (input.disabled || input.readOnly) display.disabled = true;
      display.addEventListener('click',event => { event.preventDefault(); input.classList.remove('kyber-native-name'); display.hidden = true; input.addEventListener('blur',()=>{ if (display.isConnected) { display.hidden=false; input.classList.add('kyber-native-name'); } },{once:true}); input.focus(); });
      
      input.after(display); input.classList.add('kyber-native-name');
    }
    if (display.textContent !== shown) display.textContent = shown;
    display.title = 'Edit ' + value;
  }
}
// Native form elements are themselves indexed collections of controls.
function elementOf(value) {
  if (value?.nodeType === 1) return value;
  return value?.[0]?.nodeType === 1 ? value[0] : null;
}
function isNpcSkillsEditor(app) {
  return app?.constructor?.name === 'NPCSkillsEditor' || app?.options?.classes?.includes?.('npc-skills-editor');
}
/** Resolve an ABCPicker row to an ancestry slug: pf2e.ancestries rows by document ID, others by name. */
function pickerSlugs(catalog) {
  const slugById = new Map([...catalog.ancestries.values()].filter(row => row.id).map(row => [row.id,row.slug]));
  const slugByName = new Map();
  for (const row of catalog.ancestries.values()) for (const n of [row.name,row.trait]) if (n) slugByName.set(n.toLocaleLowerCase(),row.slug);
  return (uuid, name) => {
    const id = /^Compendium\.pf2e\.ancestries\.(?:Item\.)?([^.]+)$/.exec(uuid ?? '')?.[1];
    const keyed = (id && slugById.get(id)) || undefined;
    return {keyed, slug:keyed || slugByName.get(String(name ?? '').trim().toLocaleLowerCase())};
  };
}
/**
 * RC59: PF2e 8.6's ABCPicker searches its own index of item names (a TextSearch
 * over `name` and Babele's `originalName`), not the visible row text. Index the
 * world's Star Wars name in `originalName` as well, so either name finds the row.
 * Display data and the selected item are unchanged.
 */
export function indexPickerAliases(context, catalog, state) {
  const search = context?.search, items = context?.state?.items;
  if (typeof search?.index !== 'function' || !Array.isArray(items)) return false;
  const resolve = pickerSlugs(catalog);
  search.index(items.map(item => {
    const {slug} = resolve(item.uuid, item.name);
    const alias = state.mode !== 'pathfinder' && slug && Object.hasOwn(state.ancestries,slug) ? state.ancestries[slug] : '';
    const originalName = [item.originalName, alias].filter(Boolean).join(' | ');
    return {id:item.uuid, name:item.name, originalName:originalName || undefined};
  }));
  return true;
}
const patchedPickers = new WeakSet(), pickerKeys = new WeakMap();
/** Wrap the picker class's context so every (re)render indexes the aliases, then reindex this open window once per settings change. */
function syncPickerSearch(app, state) {
  const Picker = app?.constructor, original = Picker?.prototype?._prepareContext;
  if (typeof original !== 'function') return;
  if (!patchedPickers.has(Picker)) {
    patchedPickers.add(Picker);
    Picker.prototype._prepareContext = async function(...args) {
      const context = await original.apply(this,args);
      try { if (isAncestryPicker(this)) indexPickerAliases(context, indexedCatalog ?? nativeLabels(), setting()); }
      catch (error) { console.warn('KyberUI picker search', error); }
      return context;
    };
  }
  const key = `${state.mode}:${JSON.stringify(state.ancestries)}:${!!indexedCatalog}`;
  if (pickerKeys.get(app) === key) return;
  pickerKeys.set(app,key);
  Promise.resolve().then(() => app._prepareContext()).catch(error => console.warn('KyberUI picker search', error));
}
/** PF2e 8.x ABCPicker (ApplicationV2) in its ancestry mode. */
function isAncestryPicker(app) {
  return app?.options?.itemType === 'ancestry' &&
    (!!app.options.classes?.includes?.('abc-picker') || /ABCPicker/.test(app?.constructor?.name ?? ''));
}
function isSkillCheck(context) { return context?.type === 'skill-check' || context?.type === 'initiative'; }
function nameSurface(app) {
  return app?.actor?.system || app?.document?.system || app?.item?.system || app?.object?.system ||
    app?.collection?.collection === 'pf2e.ancestries' || app?.collection?.metadata?.id === 'pf2e.ancestries' ||
    ['language-selector','recall-knowledge-breakdown','tfrs-kyber-control'].includes(app?.options?.id) ||
    isNpcSkillsEditor(app) || isAncestryPicker(app) || isSkillCheck(app?.context) || /CompendiumBrowser|LanguageSelector|TagSelector/.test(app?.constructor?.name ?? '');
}
function releaseMount(record) {
  record.observer?.disconnect();
  record.mountObserver?.disconnect();
  mounted.delete(record);
}
function queueMount(record) {
  if (record.queued) return;
  record.queued = true;
  requestAnimationFrame(() => {
    record.queued = false;
    if (mounted.has(record)) applyMount(record);
  });
}
function applyMount(record) {
  const app = record.app.deref(), pending = record.pending?.deref();
  if (!app) { releaseMount(record); return; }
  const live = record.chat ? null : elementOf(app.element);
  // Render hooks can supply detached or partial HTML. Always resolve the
  // window again so a sheet replacement cannot strand its old text nodes.
  const root = live?.isConnected ? live : pending?.isConnected ? pending : live ?? pending;
  if (!root) return;
  const state = setting();
  const enabled = state.mode !== 'pathfinder' && (Object.keys(state.ancestries).length || Object.keys(state.languages).length || Object.keys(skillAliases(state)).length || Object.keys(ancestryIcons(state)).length || Object.keys(ancestryDescriptions(state)).length || !!speciesNameOf(app?.actor ?? app?.document));
  record.mountObserver?.disconnect();
  if (!enabled && !record.projected) return;
  if (!record.chat && !root.isConnected && root.ownerDocument?.documentElement) {
    // Some render hooks finish well before the new window enters the DOM.
    record.mountObserver ??= new MutationObserver(()=>{
      if (elementOf(record.app.deref()?.element)?.isConnected || record.pending?.deref()?.isConnected) queueMount(record);
    });
    record.mountObserver.observe(root.ownerDocument.documentElement,{childList:true,subtree:true});
    return;
  }
  record.observer?.disconnect();
  const catalog = indexedCatalog ?? nativeLabels();
  projectNames(app,root,catalog,state);
  if (!record.chat && isAncestryPicker(app)) syncPickerSearch(app,state);
  if (!record.chat) void projectDescription(app,root,state).catch(error => console.warn('KyberUI description', error));
  record.projected = !!enabled;
  if (enabled && !record.chat) {
    record.observer ??= new MutationObserver(()=>queueMount(record));
    record.observer.observe(root,{childList:true,characterData:true,subtree:true});
  }
  // PF2e trait and language keys work even if this player cannot index the pack.
  // Enrich free-text matches once, if additional ancestry names are available.
  if (enabled && !indexedCatalog && !record.requestedCatalog) {
    record.requestedCatalog = true;
    nameCatalog().then(()=>{ if (mounted.has(record)) queueMount(record); }).catch(()=>{});
  }
}
function track(app, html, chat = false) {
  const pending = elementOf(html);
  if (!app || (!chat && !nameSurface(app) && !pending?.querySelector?.('[data-kyber-skill]')) || (chat && !pending)) return;
  const key = chat ? pending : app;
  let record = mountFor.get(key);
  if (!record) {
    if (chat && mounted.size >= 128 && mounted.size % 64 === 0) {
      for (const old of mounted) if (old.chat && !old.pending?.deref()?.isConnected) releaseMount(old);
    }
    record = {app:new WeakRef(app),chat};
    mountFor.set(key,record);
  }
  if (pending) record.pending = new WeakRef(pending);
  mounted.add(record);
  queueMount(record);
}
function refreshMounted() {
  // A sheet may already be open when settings arrive, or its hook's pending
  // element may have been replaced after the previous animation frame.
  for (const app of Object.values(globalThis.ui?.windows ?? {})) track(app,app.element);
  for (const app of globalThis.foundry?.applications?.instances?.values?.() ?? []) track(app,app.element);
  for (const record of mounted) {
    if (!record.app.deref() || (record.chat && !record.pending?.deref()?.isConnected)) releaseMount(record);
    else queueMount(record);
  }
}

/**
 * GM editor for world display names. A plain component so the KyberUI panel's
 * Names tab and the standalone window share one implementation.
 */
export class NamesEditor {
  constructor() { this.catalog = null; this.before = null; this.draft = null; this.selected = undefined; this.other = ''; this.otherSkill = ''; }
  /** Standalone window markup: the editor body in its own form. */
  async html() { return `<form class="tfrs-form kyber-names-editor">${await this.bodyHtml()}</form>`; }
  /** RC56: the editor sections only; the KyberUI panel's Names tab is itself the form. */
  async bodyHtml() {
    if (!game.user?.isGM) return '<p>Only a GM can edit world names.</p>';
    this.catalog = await nameCatalog();
    this.before ??= structuredClone(setting());
    this.draft ??= structuredClone(this.before);
    this.draft.skills ??= {...SKILL_ALIASES};
    this.draft.icons ??= {};
    this.draft.descriptions ??= {};
    const cat = this.catalog, d = this.draft;
    const rows = sorted([...cat.ancestries.values()]);
    const current = cat.ancestries.get(this.selected) ?? rows[0];
    this.selected = current?.slug;
    const select = (list,selected) => list.map(({slug,name})=>`<option value="${esc(slug)}" ${slug===selected?'selected':''}>${esc(name)}</option>`).join('');
    const edit = (group, row) => `<label class="kyber-name-row"><span>${esc(row.name)}</span><input type="text" maxlength="80" data-name-group="${group}" data-slug="${esc(row.slug)}" value="${esc(d[group][row.slug] ?? '')}" placeholder="Star Wars name"></label>`;
    const iconRow = row => {
      const path = d.icons[row.slug] ?? '';
      return `<div class="kyber-icon-row"><img src="${esc(path || row.img || 'icons/svg/mystery-man.svg')}" alt="" data-icon-preview="${esc(row.slug)}">
        <input type="text" data-name-group="icons" data-slug="${esc(row.slug)}" value="${esc(path)}" placeholder="PF2e icon" aria-label="${esc(row.name)} icon">
        <button type="button" data-action="pick-icon" data-slug="${esc(row.slug)}">Choose or upload</button>
        <button type="button" data-action="clear-icon" data-slug="${esc(row.slug)}">Use PF2e icon</button></div>
        <p class="hint">Shown in PF2e's ancestry picker and on the ancestry's sheet in Star Wars and Both modes. Use Upload inside the file browser to add your own image.</p>`;
    };
    // RC56: the GM's Star Wars description. Foundry's own rich-text editor when available.
    const descriptionRow = row => {
      const value = d.descriptions[row.slug] ?? '';
      const field = globalThis.customElements?.get?.('prose-mirror')
        ? `<prose-mirror class="kyber-description-editor" data-name-group="descriptions" data-slug="${esc(row.slug)}" value="${esc(value)}"></prose-mirror>`
        : `<textarea class="kyber-description-editor" rows="8" data-name-group="descriptions" data-slug="${esc(row.slug)}" placeholder="Star Wars description (HTML allowed)">${esc(value)}</textarea>`;
      return `<h4>Star Wars description</h4>${field}
        <p class="hint">Shown on the ancestry's sheet in Star Wars and Both modes (Both keeps the Pathfinder description one click away). Leave empty to use the PF2e description. Scripts and unsafe links are removed when you save.</p>`;
    };
    const granted = current?.granted ?? [];
    const additional = (current?.additional ?? []).filter(k => !granted.includes(k));
    const langRows = keys => keys.map(k=>cat.languages.get(k)).filter(Boolean).map(row=>edit('languages',row)).join('');
    const others = sorted([...cat.languages.values()].filter(row=>![...granted,...additional].includes(row.slug)));
    const other = others.find(row=>row.slug === this.other);
    const featured = Object.keys(SKILL_ALIASES).map(slug=>cat.skills.get(slug)).filter(Boolean);
    const otherSkills = sorted([...cat.skills.values()].filter(row=>!Object.hasOwn(SKILL_ALIASES,row.slug)));
    const selectedSkill = otherSkills.find(row=>row.slug===this.otherSkill);
    return `<section class="tfrs-section"><label>World display <select name="mode">${select(Object.entries(MODES).map(([slug,name])=>({slug,name})),d.mode)}</select></label>
      <p>Pathfinder shows PF2e names, Star Wars shows your names, and Both shows them together, for example Religion/Force Traditions.</p>
      <h3>Ancestry and languages</h3>
      <label>Pathfinder ancestry <select name="ancestry">${select(rows,this.selected)}</select></label>
      ${current?edit('ancestries',current):'<p>No ancestries found.</p>'}
      ${current?iconRow(current):''}
      ${current?descriptionRow(current):''}
      <h4>Starting languages</h4>${langRows(granted)||'<p>None listed.</p>'}
      ${additional.length?`<details><summary>Additional language choices</summary>${langRows(additional)}</details>`:''}
      <label>Other language <select name="other"><option value="">Choose a language</option>${select(others,other?.slug)}</select></label>
      ${other?edit('languages',other):''}
      <p>A language name applies everywhere that language appears. Clear a name to go back to the Pathfinder label.</p>
      <h3>Skill names</h3>${featured.map(row=>edit('skills',row)).join('')}
      <label>Other skill <select name="otherSkill"><option value="">Choose a skill</option>${select(otherSkills,selectedSkill?.slug)}</select></label>
      ${selectedSkill?edit('skills',selectedSkill):''}
      <p>Clear a skill name to use its Pathfinder label in every mode. Rolls always use the original PF2e skill.</p>
      <button type="button" data-action="save-names">Review and save names</button></section>`;
  }
  /** @param html query() view; @param rerender callback that redraws this editor */
  activateListeners(html, rerender) {
    if (!game.user?.isGM) return;
    html.find('[data-name-group]').on('input change',event=>{
      const {nameGroup,slug} = event.currentTarget.dataset;
      this.draft[nameGroup][slug] = event.currentTarget.value;
    });
    html.find('[name="mode"]').on('change',e=>{this.draft.mode=e.currentTarget.value;});
    const setIcon = (slug, path) => {
      this.draft.icons[slug] = path;
      html.find('[data-name-group="icons"]').each((_i,input)=>{ if (input.dataset.slug === slug) input.value = path; });
      const row = this.catalog?.ancestries?.get(slug);
      html.find('[data-icon-preview]').each((_i,img)=>{ if (img.dataset.iconPreview === slug) img.setAttribute('src', path || row?.img || 'icons/svg/mystery-man.svg'); });
    };
    html.find('[data-action="pick-icon"]').on('click',e=>{
      const slug = e.currentTarget.dataset.slug;
      const Picker = globalThis.foundry?.applications?.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
      if (!Picker) { ui.notifications.error('Foundry\'s file browser is unavailable.'); return; }
      const current = this.draft.icons[slug] || '';
      new Picker({type:'image', current, callback:path=>{
        try { setIcon(slug, validateIcon(path)); } catch (error) { ui.notifications.error(error.message); }
      }}).render({force:true});
    });
    html.find('[data-action="clear-icon"]').on('click',e=>setIcon(e.currentTarget.dataset.slug,''));
    for (const [field,prop] of [['ancestry','selected'],['other','other'],['otherSkill','otherSkill']]) {
      html.find(`[name="${field}"]`).on('change',e=>{this[prop]=e.currentTarget.value; rerender();});
    }
    html.find('[data-action="save-names"]').on('click',async()=>{
      try {
        // Read the submitted form as well as draft changes from other ancestry rows.
        html.find('[data-name-group]').each((_index,input)=>{
          this.draft[input.dataset.nameGroup][input.dataset.slug] = input.value;
        });
        this.draft.mode = html.find('[name="mode"]').val();
        const edits = [];
        for (const group of Object.keys(groups)) for (const [slug,typed] of Object.entries(this.draft[group])) {
          const value = valueFor(group, typed);
          const previous = previousMap(this.before, group);
          if ((previous[slug] ?? '') !== value) edits.push({group,slug,value});
        }
        const before = this.before, mode = this.draft.mode;
        if (!edits.length && before.mode===mode) { ui.notifications.info('World display names are already current.'); return; }
        const lines = edits.map(({group,slug,value})=>{
          const native = this.catalog[catalogGroup(group)].get(slug).name;
          if (group === 'descriptions') return `<li>Ancestry description · ${esc(native)} — ${value ? (ancestryDescriptions(before)[slug] ? 'updated' : 'added') : 'removed (PF2e description)'}</li>`;
          if (group === 'icons') return `<li>${groups[group]} · ${esc(native)} — ${esc(ancestryIcons(before)[slug] || 'PF2e icon')} → ${esc(value || 'PF2e icon')}</li>`;
          return `<li>${groups[group]} · ${esc(native)} — ${esc((group==='skills'?skillAliases(before):before[group])[slug] || native)} → ${esc(value || native)}</li>`;
        });
        if (!await confirmDialog({title:'Save world display names?',content:`<p>World display: ${MODES[before.mode]} → ${MODES[mode]}</p><ul>${lines.join('')}</ul><p>Everyone's sheets update straight away. PF2e data and rolls are not changed.</p>`,yes:'Save names'})) return;
        await saveDisplayNames(before,mode,edits,this.catalog);
        this.before=null;this.draft=null;rerender();
        ui.notifications.info('World display names saved.');
      } catch(error) { ui.notifications.error(error.message); }
    });
  }
}

export class AncestryNamesPanel extends KyberApplication {
  static DEFAULT_OPTIONS = {id:'kyber-ancestry-names', window:{title:'Ancestry, language and skill names', icon:'fa-solid fa-language'}, position:{width:520}};
  constructor(...args) { super(...args); this.editor = new NamesEditor(); }
  // Editor state stays readable on the window, as it was before RC53.
  get draft() { return this.editor.draft; } set draft(value) { this.editor.draft = value; }
  get before() { return this.editor.before; } set before(value) { this.editor.before = value; }
  get catalog() { return this.editor.catalog; }
  get selected() { return this.editor.selected; } set selected(value) { this.editor.selected = value; }
  get other() { return this.editor.other; } set other(value) { this.editor.other = value; }
  get otherSkill() { return this.editor.otherSkill; } set otherSkill(value) { this.editor.otherSkill = value; }
  renderBody() { return this.editor.html(); }
  /** Compatibility alias for earlier harnesses: returns the editor markup. */
  _renderInner() { return this.renderBody(); }
  activateListeners(html) { this.editor.activateListeners(html, () => void this.render()); }
}

export function registerAncestryNames() {
  game.settings.register(MODULE,SETTING,{scope:'world',config:false,type:String,default:JSON.stringify(empty()),onChange:refreshMounted});
  // RC53: the names editor lives on the KyberUI panel's Names tab; it no longer has its own Game Settings menu.
  for (const hook of ['renderActorSheet','renderItemSheet','renderApplication','renderApplicationV2']) Hooks.on(hook,(app,html)=>track(app,html));
  // RC56: GM pencil to set a per-character species name on the PF2e sheet.
  Hooks.on('renderActorSheet',(app,html)=>{ mountSpeciesButton(app,html); globalThis.requestAnimationFrame?.(()=>mountSpeciesButton(app,app.element)); });
  const forget = app => {
    for (const record of mounted) if (record.app.deref() === app) releaseMount(record);
  };
  for (const hook of ['closeActorSheet','closeItemSheet','closeApplication','closeApplicationV2']) Hooks.on(hook,forget);
  Hooks.on('renderChatMessageHTML',(message,html)=>track(message,html,true));
}
