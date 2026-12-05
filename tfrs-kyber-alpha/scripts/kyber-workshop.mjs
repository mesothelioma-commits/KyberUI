// GM-only Kyber Workshop. Conservative PF2e weapon transformations; no custom mitigation hooks.
import {conversionPreview, runeEditPreview, weaponUndoPreview, commitConversion, commitRunes, commitUndo} from './kyber-workshop-transactions.mjs';
const ID='tfrs-kyber-alpha';
const gm=()=>{if(!game?.user?.isGM)throw Error('Kyber Workshop is GM-only');};
export const normalizedTraits=arr=>[...new Set((Array.isArray(arr)?arr:[]).filter(x=>typeof x==='string'))];
export function isMeleeWeapon(data){
 const s=data?.system??{};
 return s.range?.increment==null&&s.range?.max==null&&s.rangeIncrement==null&&s.category!=='ranged'&&s.group!=='bow'&&s.group!=='firearm';
}
export function kyberCandidate(source,{name=null,img=null,description=null}={}){
 if(!source||source.type!=='weapon')throw Error('Only PF2e weapon items can be converted');
 const data=structuredClone(typeof source.toObject==='function'?source.toObject():source);
 delete data._id;delete data.folder;delete data.sort;delete data.ownership;
 if(name!==null){if(typeof name!=='string'||!name.trim()||name.length>120)throw Error('Weapon name must be 1–120 characters');data.name=name.trim()}
 if(img!==null){if(typeof img!=='string'||img.length>1024||!/^(modules\/|worlds\/|icons\/|https?:\/\/)/.test(img))throw Error('Invalid image path');data.img=img}
 if(description!==null){if(typeof description!=='string'||description.length>4000)throw Error('Description exceeds 4000 characters');data.system.description??={};data.system.description.value=description}
 data.system??={};data.system.traits??={value:[]};
 data.system.traits.value=normalizedTraits([...(data.system.traits.value??[]),'kyber',...(isMeleeWeapon(data)?['finesse']:[])]);
 data.flags??={};data.flags[ID]={...(data.flags[ID]??{}),workshopManaged:true,workshopSource:source.uuid??source.flags?.core?.sourceId??null};
 return data;
}
export const summarizeWeapon=data=>({name:data.name,baseDamage:data.system?.damage??null,traits:data.system?.traits?.value??[],range:data.system?.range??null,runic:data.system?.runes??null,managed:!!data.flags?.[ID]?.workshopManaged});
export async function listWeaponSources(query=''){
 gm();const q=String(query).trim().toLowerCase();if(q.length>100)throw Error('Search term too long');
 const results=[];
 for(const w of game.items.contents.filter(x=>x.type==='weapon'))if(!q||w.name.toLowerCase().includes(q))results.push({uuid:w.uuid,name:w.name,where:'World Items'});
 for(const pack of game.packs.filter(x=>x.metadata?.type==='Item'&&x.metadata?.id?.startsWith('pf2e.'))){
  try{const index=await pack.getIndex({fields:['type']});for(const row of index){if(row.type!=='weapon'||(q&&!row.name.toLowerCase().includes(q)))continue;results.push({uuid:`Compendium.${pack.collection}.${row._id}`,name:row.name,where:pack.title??pack.collection});if(results.length>=120)return results}}catch(e){console.warn('TFRS Kyber Workshop: unreadable pack',pack.collection,e)}
 }
 return results.slice(0,120);
}
export async function getWeapon(uuid){gm();if(typeof uuid!=='string'||!uuid)throw Error('Select a source weapon');const doc=await fromUuid(uuid);if(doc?.type!=='weapon')throw Error('Selected item is not a weapon');return doc;}
const active=new Set();
const snapshot=item=>({name:item.name,img:item.img,traits:structuredClone(item.system?.traits?.value??[]),runes:structuredClone(item.system?.runes??{})});
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function propertyRuneProposal(item,propertyRunes){
 if(item?.type!=='weapon')throw Error('Weapon required');
 if(!Array.isArray(propertyRunes)||propertyRunes.length>4||propertyRunes.some(x=>typeof x!=='string'||!(/^[a-z][a-z0-9-]{0,79}$/).test(x)))throw Error('Invalid property rune identifiers');
 if(new Set(propertyRunes).size!==propertyRunes.length)throw Error('Duplicate property rune');
 const before=snapshot(item);const after=structuredClone(before);
 after.runes.property=propertyRunes.slice();
 return {before,after,warning:'Rune eligibility, actual capacity and PF2e validation must be checked before committing; ARP fundamentals are unchanged.'};
}
const findActorWeapon = (actorId,itemId) => {
 gm();
 const actor=game.actors.get(actorId);
 if(actor?.type!=='character')throw Error('Character not found');
 const item=actor.items.get(itemId);
 if(item?.type!=='weapon')throw Error('Weapon not found');
 return {actor,item};
};

export function previewActorWeaponConversion(actorId,itemId){
 const {item}=findActorWeapon(actorId,itemId);
 return conversionPreview(item,{isMeleeWeapon,normalizedTraits});
}

export function previewLastWeaponUndo(actorId,itemId){
 const {item}=findActorWeapon(actorId,itemId);
 return weaponUndoPreview(item);
}

function validateRuneChange(item,propertyRunes){
 propertyRuneProposal(item,propertyRunes); // Pure syntax/duplicate validation.
 // Fail closed instead of guessing ARP/property capacity, rune catalog or validation rules.
 const max=Number(item.system?.runes?.potency??0);
 if(!Number.isInteger(max)||max<0||propertyRunes.length>max)throw Error('Property rune capacity exceeds native potency; no changes made');
 const native=globalThis.CONFIG?.PF2E?.runes?.weapon?.property;
 if(!native||propertyRunes.some(key=>!Object.hasOwn(native,key)))throw Error('Rune not found in installed PF2e catalog; no changes made');
}

/** Native-validated full preview including managed identity and history. */
export function previewPropertyRuneEdit(actorId,itemId,propertyRunes){
 const {item}=findActorWeapon(actorId,itemId);
 validateRuneChange(item,propertyRunes);
 return runeEditPreview(item,propertyRunes);
}

export async function managePropertyRunes(actorId,itemId,propertyRunes,expectedPreview){
 const {actor,item}=findActorWeapon(actorId,itemId);
 validateRuneChange(item,propertyRunes);
 if(!expectedPreview)throw Error('Full rune preview and confirmation required');
 return commitRunes(actor,item,propertyRunes,expectedPreview);
}

export async function undoLastWeaponEdit(actorId,itemId,expectedPreview){
 const {actor,item}=findActorWeapon(actorId,itemId);
 return commitUndo(actor,item,expectedPreview);
}

export async function createWorldWeapon(sourceUuid,options={}){
 gm();const source=await getWeapon(sourceUuid);const data=kyberCandidate(source,options);
 const match=game.items.contents.find(x=>x.getFlag(ID,'workshopManaged')&&x.name===data.name&&x.getFlag(ID,'workshopSource')===data.flags[ID].workshopSource);
 if(match)return {status:'already-present',name:match.name,id:match.id};
 const item=await Item.create(data);return {status:'created',name:item.name,id:item.id};
}
export async function assignWeapon(sourceUuid,actorId,options={}){
 gm();const actor=game.actors.get(actorId);if(!actor||actor.type!=='character')throw Error('Select a character actor');
 const key=actor.id;if(active.has(key))throw Error('Assignment already in progress for this character');active.add(key);
 try{
  const source=await getWeapon(sourceUuid);const data=kyberCandidate(source,options);
  const existing=actor.items.find(x=>x.type==='weapon'&&x.getFlag(ID,'workshopManaged')&&x.name===data.name&&x.getFlag(ID,'workshopSource')===data.flags[ID].workshopSource);
  if(existing)return {status:'already-present',actor:actor.name,name:existing.name,id:existing.id};
  const result=await actor.createEmbeddedDocuments('Item',[data]);
  if(result.length!==1)throw Error('PF2e weapon creation did not return exactly one item');
  await game.modules.get(ID)?.api?.syncActor?.(actor);
  return {status:'assigned',actor:actor.name,name:result[0].name,id:result[0].id};
 }finally{active.delete(key)}
}
export async function convertActorWeapon(actorId,itemId,expectedPreview,{confirmed=false}={}){
 const {actor,item}=findActorWeapon(actorId,itemId);
 // Deliberately do not support the old unpreviewed conversion signature.
 if(!expectedPreview)throw Error('Conversion preview and explicit confirmation required');
 return commitConversion(actor,item,isMeleeWeapon,expectedPreview,{confirmed,normalizedTraits});
}
