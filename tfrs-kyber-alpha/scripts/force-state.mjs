import {fpMaximum,forceRank,forceMaxSpellRank,extraPowerSlots,FORCE_CATALOG,STARTING_POWERS,forceStatistic,allowedPower} from './force-rules.mjs';
import {featureHooks} from './features.mjs';
import {maximumAt} from './force-admin.mjs';
const ID='tfrs-kyber-alpha';
const int=(n,def=0)=>Number.isInteger(Number(n))?Number(n):def;
export function getForceState(actor){
 const level=int(actor?.system?.details?.level?.value,1),max=maximumAt(level,globalThis.game?.settings?.get?.(ID,'forcePointStages')??undefined),saved=actor.getFlag(ID,'forceState')??{};
 const current=Math.max(0,Math.min(max,int(saved.current,max)));
 const attribute=['int','wis','cha'].includes(saved.attribute)?saved.attribute:null;
 const modifier=attribute?int(actor.system?.abilities?.[attribute]?.mod,0):null;
 const known=[...new Set([...(saved.known??[]).filter(x=>typeof x==='string'),...STARTING_POWERS])];
 const chosen=known.filter(x=>!STARTING_POWERS.includes(x));
 return {level,max,current,attribute,modifier,known,chosen,freeSlots:extraPowerSlots(level),remainingChoices:Math.max(0,extraPowerSlots(level)-chosen.length),stat:modifier===null?null:forceStatistic(level,modifier),rank:forceRank(level),spellRank:forceMaxSpellRank(level),...Object.assign({},...featureHooks('forceStateFields').map(fields=>fields(saved)))};
}
export function requireGM(){if(!game.user.isGM)throw Error('Only the GM may change Force configuration')}
export async function configureForce(actor,{attribute,...options}={}){requireGM();if(actor.type!=='character')throw Error('Character required');
 const old=actor.getFlag(ID,'forceState')??{},next={...old};
 if(attribute!==undefined){if(!['int','wis','cha'].includes(attribute))throw Error('Choose INT, WIS or CHA');next.attribute=attribute}
 // Optional features validate and apply their own saved fields.
 for(const configure of featureHooks('configureForceState'))configure(old,next,options);
 await actor.setFlag(ID,'forceState',next);return getForceState(actor)}
export async function changeFp(actor,delta){if(!game.user.isGM&&!actor.isOwner)throw Error('No permission');if(!Number.isInteger(delta)||![-1,1].includes(delta))throw Error('FP change must be +1 or -1');const state=getForceState(actor);if(state.current+delta<0||state.current+delta>state.max)throw Error('Force Points at boundary');const old=actor.getFlag(ID,'forceState')??{};await actor.setFlag(ID,'forceState',{...old,current:state.current+delta});return getForceState(actor)}
export async function meditate(actor){if(!game.user.isGM&&!actor.isOwner)throw Error('No permission');throw Error('Meditation requires 10 uninterrupted minutes. Use +1 FP after the GM confirms time elapsed; automatic time verification is not installed.')}
export async function setKnownPower(actor,powerId,enabled){requireGM();const s=getForceState(actor);if(STARTING_POWERS.includes(powerId))throw Error('Starting techniques cannot be removed');if(!allowedPower(powerId,s.level))throw Error('Power is not yet available at this level');const old=actor.getFlag(ID,'forceState')??{},other=(old.known??[]).filter(x=>!STARTING_POWERS.includes(x));const known=enabled?[...new Set([...other,powerId])]:other.filter(x=>x!==powerId);if(known.length>extraPowerSlots(s.level))throw Error('No free Force Training choices left');await actor.setFlag(ID,'forceState',{...old,known});return getForceState(actor)}
export const forceCatalog=FORCE_CATALOG;
