// One authoritative native PF2e statistic definition for KyberUI Force casting.
// Uses PF2e SpecialStatistic + FlatModifier, NOT synthetic spellcasting proficiency.
import {getForceState} from './force-state.mjs';
const ID='tfrs-kyber-alpha';
export const STAT_KEY='tfrs-universal-force-statistic';
export const ENTRY_KEY='universal-force-entry';
export const STAT_SLUG='tfrs-universal-force';
export const FORCE_ENTRY_NAME='Force Powers';
export const FORCE_STAT_NAME='Universal Force Statistic';
const LEGACY_NAME=/^TFRS /;
export function forceStatisticRules(attribute,level,rank){
 if(!['int','wis','cha'].includes(attribute))throw Error('Force attribute must be INT, WIS, or CHA');
 return [
  {key:'SpecialStatistic',slug:STAT_SLUG,label:'Universal Force',attribute,type:'attack-roll'},
  {key:'FlatModifier',selector:STAT_SLUG,type:'proficiency',value:level+2*rank,label:'Universal Force Proficiency'}
 ];
}
export function forceStatisticStatus(actor,state=getForceState(actor)){
 const entry=actor.items.find(i=>i.getFlag?.(ID,'runtimeKey')===ENTRY_KEY);
 const stat=actor.getStatistic?.(STAT_SLUG);
 const nativeAttack=Number(entry?.statistic?.check?.mod);
 const nativeDC=Number(entry?.statistic?.dc?.value);
 const wantedAttack=state.stat?.attack, wantedDC=state.stat?.dc;
 return {configured:!!state.attribute,entryPresent:!!entry,statisticPresent:!!stat,
   nativeAttack:Number.isFinite(nativeAttack)?nativeAttack:null,
   nativeDC:Number.isFinite(nativeDC)?nativeDC:null,
   expectedAttack:wantedAttack??null,expectedDC:wantedDC??null,
   verified:!!entry&&!!stat&&Number.isFinite(nativeAttack)&&Number.isFinite(nativeDC)&&nativeAttack===wantedAttack&&nativeDC===wantedDC};
}
export async function ensureForceStatistic(actor,state=getForceState(actor)){
 if(!state.attribute)return {changed:false,reason:'Force casting attribute not configured'};
 const rules=forceStatisticRules(state.attribute,state.level,state.rank);
 const existing=actor.items.find(i=>i.getFlag?.(ID,'runtimeKey')===STAT_KEY);
 if(!existing){
  await actor.createEmbeddedDocuments('Item',[{type:'feat',name:FORCE_STAT_NAME,system:{category:'bonus',slug:STAT_KEY,traits:{value:[]},rules},flags:{[ID]:{runtimeKey:STAT_KEY}}}]);
  return {changed:true,reason:'Created managed Force statistic'};
 }
 const patch={};
 if(JSON.stringify(existing.system.rules)!==JSON.stringify(rules))patch['system.rules']=rules;
 // RC63: rename a managed statistic created before RC63 under the old campaign prefix.
 if(LEGACY_NAME.test(existing.name??''))patch.name=FORCE_STAT_NAME;
 if(Object.keys(patch).length){
  await existing.update(patch);
  return {changed:true,reason:'Updated managed Force statistic'};
 }
 return {changed:false,reason:'Force statistic already configured'};
}
export async function ensureForceEntry(actor,state=getForceState(actor)){
 if(!state.attribute)return {entry:null,changed:false,reason:'Force casting attribute not configured'};
 let entry=actor.items.find(i=>i.getFlag?.(ID,'runtimeKey')===ENTRY_KEY);
 if(!entry){const made=await actor.createEmbeddedDocuments('Item',[{type:'spellcastingEntry',name:FORCE_ENTRY_NAME,
  system:{prepared:{value:'innate'},tradition:{value:'occult'},ability:{value:state.attribute},showSlotlessLevels:{value:true},proficiency:{slug:STAT_SLUG}},
  flags:{[ID]:{runtimeKey:ENTRY_KEY}}}]);
  return {entry:made?.[0]??null,changed:true,reason:'Created native Force Powers entry'};
 }
 const patch={};
 if(entry.name!==FORCE_ENTRY_NAME)patch.name=FORCE_ENTRY_NAME;
 if(entry.system?.ability?.value!==state.attribute)patch['system.ability.value']=state.attribute;
 if(entry.system?.proficiency?.slug!==STAT_SLUG)patch['system.proficiency.slug']=STAT_SLUG;
 if(Object.keys(patch).length)await entry.update(patch);
 return {entry,changed:Object.keys(patch).length>0,reason:Object.keys(patch).length?'Repaired native Force Powers entry':'Native Force Powers entry already configured'};
}
