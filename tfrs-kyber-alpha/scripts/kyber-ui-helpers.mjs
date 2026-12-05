/** Shared KyberUI window helpers. No world writes and no Foundry globals on import. */
export const MODULE_ID = 'tfrs-kyber-alpha';

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[ch]));
}
export function opt(value, label, selected) {
  return `<option value="${esc(value)}" ${value === selected ? 'selected' : ''}>${esc(label)}</option>`;
}
export const entries = collection => [...(collection?.contents ?? collection?.values?.() ?? collection ?? [])];
export const moduleVersion = () => globalThis.game?.modules?.get?.(MODULE_ID)?.version ?? 'unknown';

function dialogApi() {
  const D = globalThis.foundry?.applications?.api?.DialogV2;
  if (!D) throw Error('Foundry DialogV2 is unavailable. KyberUI requires Foundry V14.');
  return D;
}
/** Native Foundry confirmation. Resolves true only for an explicit Confirm. */
export async function confirmDialog({title, content, yes = 'Confirm', no = 'Cancel'}) {
  const result = await dialogApi().confirm({window:{title}, content, yes:{label:yes}, no:{label:no}, rejectClose:false, modal:true});
  return result === true;
}
/**
 * Several explicit choices. Resolves the chosen action, or null when closed.
 * @param {{title:string, content:string, buttons:{action:string,label:string,default?:boolean}[]}} options
 */
export async function choiceDialog({title, content, buttons}) {
  const result = await dialogApi().wait({window:{title}, content, buttons, rejectClose:false, modal:true});
  return typeof result === 'string' ? result : null;
}
export async function resultDialog({title, content}) {
  await dialogApi().prompt({window:{title}, content, ok:{label:'Close'}, rejectClose:false});
}
export function saveJson(data, filename) {
  const save = globalThis.foundry?.utils?.saveDataToFile ?? globalThis.saveDataToFile;
  if (typeof save !== 'function') throw Error('Foundry file export is unavailable');
  save(JSON.stringify(data, null, 2), 'application/json', filename);
}

/**
 * Minimal jQuery-style view over native elements. ApplicationV2 hands windows
 * an HTMLElement; this keeps the existing, tested listener code readable.
 */
export function query(root) {
  const wrap = list => ({
    length: list.length,
    0: list[0],
    [Symbol.iterator]: () => list[Symbol.iterator](),
    find: selector => wrap(list.flatMap(el => [...(el?.querySelectorAll?.(selector) ?? [])])),
    on(types, callback) {
      for (const el of list) for (const type of String(types).split(/\s+/).filter(Boolean)) el.addEventListener(type, callback);
      return this;
    },
    val(value) {
      if (value === undefined) return list[0]?.value;
      for (const el of list) el.value = value;
      return this;
    },
    is(selector) { return list.some(el => selector === ':checked' ? el?.checked === true : el?.matches?.(selector)); },
    prop(name, value) {
      if (value === undefined) return list[0]?.[name];
      for (const el of list) el[name] = value;
      return this;
    },
    text(value) {
      if (value === undefined) return list[0]?.textContent ?? '';
      for (const el of list) el.textContent = value;
      return this;
    },
    each(callback) { list.forEach((el, index) => callback.call(el, index, el)); return this; },
    map(callback) { const out = list.map((el, index) => callback.call(el, index, el)); return {get: () => out, toArray: () => out}; },
    toArray: () => [...list],
    get: index => index === undefined ? [...list] : list[index]
  });
  return wrap(root ? [root] : []);
}
