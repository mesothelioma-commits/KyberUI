/** Native PF2e rune catalog labels only; no custom rune definitions or capacity rules. */
const VALID = /^[a-z][a-z0-9-]{0,79}$/;
export function propertyRuneOptions(catalog, localize = value => value) {
 if (!catalog || typeof catalog !== 'object' || Array.isArray(catalog)) return [];
 return Object.entries(catalog).filter(([id]) => VALID.test(id)).map(([id,definition]) => {
  const labelKey = typeof definition === 'string' ? definition :
    (definition?.name ?? definition?.label ?? definition?.slug ?? id);
  const translated = localize(String(labelKey));
  return {id,label:typeof translated==='string'&&translated.trim()?translated:id};
 }).sort((a,b) => a.label.localeCompare(b.label) || a.id.localeCompare(b.id));
}
export function selectedPropertyRunes(values) {
 if (!Array.isArray(values)) throw Error('Rune selectors must be an array');
 const keys=values.map(v=>String(v??'').trim()).filter(Boolean);
 if(keys.length>4||keys.some(id=>!VALID.test(id))||new Set(keys).size!==keys.length){
  throw Error('Select no more than four distinct, valid property runes');
 }
 return keys;
}
