// GM-authored, world-wide Force Power slot definitions. No changes to PF2e class features.
import {FORCE_CATALOG,STARTING_POWERS} from './force-rules.mjs';
import {auditSpellCatalog} from './force-casting.mjs';
import {ensureForceStatistic,ensureForceEntry,forceStatisticStatus} from './force-statistic.mjs';
import {configureForce,getForceState} from './force-state.mjs';
import {enabledCharacters} from './kyber-enable.mjs';
const getSyncForceState=getForceState;
const ID='tfrs-kyber-alpha';
export const DEFAULT_STAGES=Object.freeze([{level:1,fp:3},{level:5,fp:5},{level:11,fp:7}]);
export const TYPES=Object.freeze(['spell','class','general','skill','ancestry','other']);
export const defaultSlots=()=>FORCE_CATALOG.map(p=>({id:p.id,label:p.name,type:'spell',sourceUuid:null,sourceName:p.spell,cost:p.rank===0?0:1,unlockLevel:p.minLevel,default:true}));
export function validateStages(stages){
 if(!Array.isArray(stages)||!stages.length||stages.length>20)throw Error('Provide 1–20 FP stages');
 const entries=stages.map(x=>({level:Number(x.level),fp:Number(x.fp)}));
 if(entries.some(x=>!Number.isInteger(x.level)||x.level<1||x.level>20||!Number.isInteger(x.fp)||x.fp<0||x.fp>99))throw Error('Stages must have levels 1–20 and whole FP values 0–99');
 entries.sort((a,b)=>a.level-b.level);
 if(entries[0].level!==1||new Set(entries.map(x=>x.level)).size!==entries.length)throw Error('First FP stage must be level 1; levels must be unique');
 return entries;
}
export function maximumAt(level,stages=DEFAULT_STAGES){const n=Number(level);if(!Number.isInteger(n)||n<1||n>20)throw Error('Invalid character level');return validateStages(stages).filter(x=>x.level<=n).at(-1).fp;}
export function validateSlots(slots){
 if(!Array.isArray(slots)||slots.length!==FORCE_CATALOG.length)throw Error('Every Force Power slot must be present');
 const ids=new Set();return slots.map(x=>{
  const base=FORCE_CATALOG.find(p=>p.id===x.id);
  if(!base||ids.has(x.id))throw Error(`Duplicate/unknown slot ${x.id}`);ids.add(x.id);
  if(!TYPES.includes(x.type))throw Error(`Unsupported item type for ${x.id}`);
  if(!Number.isInteger(Number(x.cost))||Number(x.cost)<0||Number(x.cost)>20)throw Error(`Invalid FP cost in ${x.id}`);
  if(x.sourceUuid!=null&&(typeof x.sourceUuid!=='string'||!x.sourceUuid.startsWith('Compendium.')))throw Error(`Invalid compendium source in ${x.id}`);
  return {id:base.id,label:base.name,type:x.type,sourceUuid:x.sourceUuid??null,sourceName:String(x.sourceName??base.spell).slice(0,120),cost:Number(x.cost),unlockLevel:base.minLevel,default:!x.sourceUuid};
 });
}
export function getBlueprint(){return {stages:validateStages(game.settings.get(ID,'forcePointStages')),slots:validateSlots(game.settings.get(ID,'forcePowerSlots'))};}
export async function saveStages(stages){if(!game.user.isGM)throw Error('GM only');return game.settings.set(ID,'forcePointStages',validateStages(stages));}
export async function saveSlots(slots){if(!game.user.isGM)throw Error('GM only');return game.settings.set(ID,'forcePowerSlots',validateSlots(slots));}
export async function getCompendiumChoices(type){
 if(!TYPES.includes(type))throw Error('Invalid choice type');const result=[];
 for(const pack of game.packs.filter(p=>p.metadata?.type==='Item'&&p.metadata?.id?.startsWith('pf2e.'))){
  try{for(const item of await pack.getIndex({fields:['system.category']})){
   if(type==='spell'?item.type!=='spell':item.type!=='feat')continue;
   if(type!=='spell'&&type!=='other'&&item.system?.category!==type)continue;
   result.push({uuid:`Compendium.${pack.collection}.${item._id}`,name:item.name,type:item.type,category:item.system?.category??'',pack:pack.title??pack.collection});
  }}catch(error){console.warn('KyberUI pack lookup skipped',pack.collection,error)}
 }
 return result.sort((a,b)=>a.name.localeCompare(b.name));
}
// Interactive PF2e rules (notably ChoiceSet) must never be resolved by an unattended world-wide sync.
// Their prompt is actor-specific and can recurse through embedded-item creation callbacks.
export function requiresActorChoice(data){
 const rules=data?.system?.rules;
 return Array.isArray(rules)&&rules.some(r=>r&&['ChoiceSet','GrantItem'].includes(r.key));
}
const syncingActors=new Set();
export async function synchronizeBlueprint(actor){
 if(!game.user.isGM)throw Error('GM only');if(actor?.type!=='character')throw Error('Character required');
 if(syncingActors.has(actor.id))throw Error(`Synchronization already running for ${actor.name}`);
 syncingActors.add(actor.id);
 try{return await synchronizeActorOnce(actor);}finally{syncingActors.delete(actor.id)}
}
// Plan first; never remove a working item before its replacement source is resolved.
// Default spells are real slots, not an instruction to silently skip them.
export async function planForceAssignments(actor,slots,audit,resolve=fromUuid){
 const state=actor.getFlag(ID,'forceState')??{};
 const known=new Set([...STARTING_POWERS,...(state.known??[])]);
 const level=Number(actor.system.details.level.value);
 const desired=slots.filter(s=>known.has(s.id)&&level>=s.unlockLevel);
 const plan=[];
 for(const slot of desired){
  const source=slot.sourceUuid?{uuid:slot.sourceUuid}:audit.entries.find(e=>e.power===slot.id);
  if(!source?.uuid){plan.push({slot,status:'unresolved',reason:'PF2e compendium source not found'});continue;}
  if(!slot.sourceUuid&&(source.ambiguity||!source.rankVerified)){
   plan.push({slot,status:'unresolved',reason:source.ambiguity?'Ambiguous spell compendium match':'PF2e spell base rank mismatch/unverified'});continue;
  }
  let doc;
  try{doc=await resolve(source.uuid);}catch(e){plan.push({slot,status:'unresolved',reason:`Source load error: ${e.message}`});continue;}
  if(!doc||(slot.type==='spell'?doc.type!=='spell':doc.type!=='feat')){
   plan.push({slot,status:'unresolved',reason:'Source unavailable or item type mismatch'});continue;
  }
  const data=doc.toObject();
  if(slot.type!=='spell'&&requiresActorChoice(data)){
   plan.push({slot,status:'unresolved',reason:'Actor-specific ChoiceSet/GrantItem; bulk selection disabled'});continue;
  }
  plan.push({slot,status:'ready',doc,uuid:source.uuid});
 }
 return {desired,plan};
}
async function synchronizeActorOnce(actor){
 const {slots}=getBlueprint();
 const audit=await auditSpellCatalog(game.packs);
 const {desired,plan}=await planForceAssignments(actor,slots,audit);
 const hasSpell=plan.some(p=>p.status==='ready'&&p.slot.type==='spell');
 let entry=actor.items.find(i=>i.getFlag(ID,'runtimeKey')==='universal-force-entry');
 const rows=[];let created=0,removed=0,retained=0;
 const state=getSyncForceState(actor);
 if(hasSpell){
  if(!state.attribute){
   for(const p of plan.filter(p=>p.status==='ready'&&p.slot.type==='spell')){p.status='unresolved';p.reason='Force casting attribute not configured. Use Configure Force Attributes in GM manager.';}
  }else{
   await ensureForceStatistic(actor,state);
   const ensured=await ensureForceEntry(actor,state);entry=ensured.entry;
  }
 }
 for(const p of plan){
  const s=p.slot;const all=actor.items.filter(i=>i.getFlag(ID,'managedSlot')===s.id ||(i.type==='spell'&&i.getFlag(ID,'powerId')===s.id));
  if(p.status!=='ready'){rows.push({slot:s.label,id:s.id,status:'unresolved',detail:p.reason,existing:all.length});continue;}
  if(s.type==='spell'&&!entry){rows.push({slot:s.label,id:s.id,status:'unresolved',detail:'Native Force Powers entry unavailable'});continue;}
  const matches=all.filter(i=>i.type===p.doc.type&&i.getFlag(ID,'sourceUuid')===p.uuid&&(i.getFlag(ID,'managedSlot')===s.id||i.getFlag(ID,'powerId')===s.id));
  let keeper=matches[0];
  // Replace legacy KyberUI-only spell/feat items for this slot, never any unrelated feat.
  const excess=all.filter(i=>i.id!==keeper?.id);
  if(!keeper){
   const data=p.doc.toObject();delete data._id;delete data.folder;
   data.name=s.label;
   if(s.type==='spell')data.system.location={...(data.system.location??{}),value:entry.id};
   data.flags={...(data.flags??{}),[ID]:{...(data.flags?.[ID]??{}),managedSlot:s.id,sourceUuid:p.uuid,blueprintType:s.type,cost:s.cost,...(s.type==='spell'?{powerId:s.id,runtimeKey:`force-power:${s.id}`}:{})}};
   const made=await actor.createEmbeddedDocuments('Item',[data]);
   keeper=made?.[0];
   if(!keeper){rows.push({slot:s.label,id:s.id,status:'failed',detail:'PF2e did not create item; previous items preserved'});continue;}
   created++;
  }else{
   const patch={};
   if(keeper.name!==s.label)patch.name=s.label;
   if(keeper.getFlag(ID,'managedSlot')!==s.id)patch[`flags.${ID}.managedSlot`]=s.id;
   if(keeper.getFlag(ID,'blueprintType')!==s.type)patch[`flags.${ID}.blueprintType`]=s.type;
   if(keeper.getFlag(ID,'cost')!==s.cost)patch[`flags.${ID}.cost`]=s.cost;
   if(s.type==='spell'){
    if(keeper.getFlag(ID,'runtimeKey')!==`force-power:${s.id}`)patch[`flags.${ID}.runtimeKey`]=`force-power:${s.id}`;
    if(keeper.system?.location?.value!==entry.id)patch['system.location.value']=entry.id;
   }
   if(Object.keys(patch).length)await keeper.update(patch);
   retained++;
  }
  if(excess.length){await actor.deleteEmbeddedDocuments('Item',excess.map(i=>i.id));removed+=excess.length;}
  rows.push({slot:s.label,id:s.id,status:excess.length?'reconciled':matches.length?'already-present':'installed',detail:excess.length?`${excess.length} duplicate/stale managed items removed`:'',source:p.uuid});
 }
 // Explicitly list dormant training slots separately from failed assignments.
 const plannedIds=new Set(desired.map(s=>s.id));
 for(const s of slots.filter(s=>!plannedIds.has(s.id)))rows.push({slot:s.label,id:s.id,status:'locked-or-not-known',detail:`Unlocked at level ${s.unlockLevel}; additional training requires a known-power selection`});
 const statistic=hasSpell&&state.attribute?forceStatisticStatus(actor,getForceState(actor)):null;
 if(statistic&&!statistic.verified){rows.push({slot:'Force casting statistic',id:'force-statistic',status:'unverified-statistic',detail:`Native PF2e attack ${statistic.nativeAttack??'unavailable'} / DC ${statistic.nativeDC??'unavailable'}, expected ${statistic.expectedAttack} / ${statistic.expectedDC}; reopen sheet and confirm before use.`});}
 const unresolved=rows.filter(r=>['unresolved','failed','unverified-statistic'].includes(r.status)).map(r=>`${r.slot}: ${r.detail}`);
 const starting=rows.filter(r=>STARTING_POWERS.includes(r.id));
 return {created,removed,retained,startingAssigned:starting.filter(r=>['installed','already-present','reconciled'].includes(r.status)).length,
   startingTotal:STARTING_POWERS.length,forceAttribute:state.attribute??null,statistic,rows,unresolved};
}
/**
 * RC53 read-only preview of syncAllBlueprint. Uses the same planner and the same
 * managed-item identity as synchronizeActorOnce, and writes nothing. The
 * returned blueprint fingerprint lets the caller refuse a stale assignment.
 */
export async function previewForceAssignments({audit=null,resolve=fromUuid}={}){
 if(!game.user.isGM)throw Error('GM only');
 const blueprint=getBlueprint();
 const catalog=audit??await auditSpellCatalog(game.packs);
 const actors=[];
 for(const actor of enabledCharacters().sort((a,b)=>a.name.localeCompare(b.name))){
  const {plan}=await planForceAssignments(actor,blueprint.slots,catalog,resolve);
  const attribute=getSyncForceState(actor).attribute;
  const row={id:actor.id,name:actor.name,install:[],keep:[],remove:0,unresolved:[]};
  for(const p of plan){
   const s=p.slot;
   const all=actor.items.filter(i=>i.getFlag(ID,'managedSlot')===s.id||(i.type==='spell'&&i.getFlag(ID,'powerId')===s.id));
   if(p.status!=='ready'){row.unresolved.push(`${s.label}: ${p.reason}`);continue;}
   if(s.type==='spell'&&!attribute){row.unresolved.push(`${s.label}: Force casting attribute not set`);continue;}
   const matches=all.filter(i=>i.type===p.doc.type&&i.getFlag(ID,'sourceUuid')===p.uuid);
   (matches.length?row.keep:row.install).push(s.label);
   row.remove+=all.length-(matches.length?1:0);
  }
  actors.push(row);
 }
 return {fingerprint:JSON.stringify(blueprint),actorIds:actors.map(a=>a.id),actors};
}
/** Apply only the blueprint and roster that were previewed. */
export async function applyPreviewedForceAssignments(preview){
 if(!game.user.isGM)throw Error('GM only');
 if(!preview?.fingerprint)throw Error('Review the assignment before applying it');
 if(JSON.stringify(getBlueprint())!==preview.fingerprint)throw Error('Force setup changed since the review. Review it again.');
 const ids=enabledCharacters().map(a=>a.id).sort();
 if(JSON.stringify(ids)!==JSON.stringify([...preview.actorIds].sort()))throw Error('The list of characters changed since the review. Review it again.');
 return syncAllBlueprint();
}
export async function syncAllBlueprint(){
 if(!game.user.isGM)throw Error('GM only');
 const results=[];
 for(const a of enabledCharacters()){
  try{results.push({actor:a.name,...await synchronizeBlueprint(a)});}
  catch(error){results.push({actor:a.name,created:0,removed:0,unresolved:[`Sync failed: ${error.message}`]});}
 }
 return results;
}

// GM-authorized per-actor setting: never infer Force attribute from class or ancestry.
export async function saveForceAttributes(assignments){
 if(!game.user.isGM)throw Error('GM only');
 if(!Array.isArray(assignments))throw Error('Assignments array required');
 const out=[];
 for(const row of assignments){
  const actor=game.actors.get(row.actorId);
  if(!actor||actor.type!=='character'){out.push({actorId:row.actorId,status:'not-found'});continue;}
  if(!['int','wis','cha'].includes(row.attribute)){out.push({actor:actor.name,status:'skipped',reason:'No Force attribute selected'});continue;}
  await configureForce(actor,{attribute:row.attribute});
  const state=getForceState(actor);
  await ensureForceStatistic(actor,state);
  const entry=actor.items.find(i=>i.getFlag(ID,'runtimeKey')==='universal-force-entry');
  if(entry)await ensureForceEntry(actor,state);
  out.push({actor:actor.name,status:'saved',attribute:row.attribute});
 }
 return out;
}
