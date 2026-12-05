// Release 1: actor-owned native PF2e spell items and slotless casts.
// Never mutates ordinary class slots or focus resources. All records are scoped to managed flags.
import {FORCE_CATALOG,forceMaxSpellRank} from './force-rules.mjs';
import {getForceState} from './force-state.mjs';
import {recordForceResourceEvent} from './force-resource-audit.mjs';
import {getBlueprint} from './force-admin.mjs';
import {auditSpellCatalog,castingPreflight} from './force-casting.mjs';
import {ensureForceStatistic,ensureForceEntry,forceStatisticStatus} from './force-statistic.mjs';
const ID='tfrs-kyber-alpha';
export const FORCE_SPELLBOOK_SECTION='Force Powers';
const ENTRY_KEY='universal-force-entry',STAT_KEY='universal-force-statistic';
const power=p=>FORCE_CATALOG.find(x=>x.id===p);
/** RC58: rank and FP cost of a spell bought with Attunement Points. */
export function attunedPower(spell){
 const cantrip=(spell?.system?.traits?.value??[]).includes('cantrip');
 const rank=cantrip?0:Math.max(1,Math.min(10,Number(spell?.system?.level?.value)||1));
 const raw=Number(spell?.getFlag?.(ID,'cost'));
 return {rank,cost:Number.isInteger(raw)&&raw>=0&&raw<=10?raw:(cantrip?0:1)};
}
export const assertOwner=a=>{if(!a||a.type!=='character'||!a.isOwner&&!game.user.isGM)throw Error('Owned character required')};
export const managed=(a,key)=>a.items.find(i=>i.getFlag(ID,'runtimeKey')===key);
export const timeNow=()=>Number(game.time?.worldTime??0);
export async function installForceSpells(actor){assertOwner(actor);if(!game.user.isGM)throw Error('Only GM may synchronize Force spells');
 const state=getForceState(actor);if(!state.attribute)throw Error('Choose a Force attribute first');
 const report=await auditSpellCatalog(game.packs);const invalid=[];let imported=0;
 await ensureForceStatistic(actor,state);
 const {entry}=await ensureForceEntry(actor,state);
 if(!entry)throw Error('Could not create Force Powers spellcasting entry');
 const statStatus=forceStatisticStatus(actor,state);
 if(!statStatus.verified)invalid.push({id:'statistic',reason:`PF2e Force entry not yet verified: native attack ${statStatus.nativeAttack}, DC ${statStatus.nativeDC}; expected attack ${statStatus.expectedAttack}, DC ${statStatus.expectedDC}. Reopen the sheet and inspect. Do not use consequential Force rolls until resolved.`});
 for(const id of state.known){const custom=getBlueprint().slots.find(s=>s.id===id);if(custom?.sourceUuid||custom?.type!=='spell')continue;const p=power(id),match=report.entries.find(e=>e.power===id);
  if(!p||!match?.uuid||match.ambiguity||!match.rankVerified){invalid.push({id,reason:'Missing, ambiguous or rank-mismatched PF2e spell'});continue}
  if(managed(actor,`force-power:${id}`))continue;
  const doc=await fromUuid(match.uuid);if(!doc||doc.type!=='spell'){invalid.push({id,reason:'Spell document unavailable'});continue}
  const data=doc.toObject();delete data._id;delete data.folder;
  data.name=p.name;data.system.location={...(data.system.location??{}),value:entry.id};
  data.flags={...(data.flags??{}),[ID]:{runtimeKey:`force-power:${id}`,sourceUuid:match.uuid,powerId:id}};
  await actor.createEmbeddedDocuments('Item',[data]);imported++;
 }
 patchEntryPrototype(entry);return {imported,invalid,entryId:entry.id,found:report.found};
}
// Wrap the managed spellcasting entry's cast method; this is the entry point used by
// PF2e spellbook casts in supported builds. Verify live in PF2e 8.6.0 before use.
const transactionLocks=new Set();
const diagnostics=[];
const MAX_DIAGNOSTICS=150;
function recordCast(actor,powerId,status,extra={}){
 const item={at:new Date().toISOString(),actorId:actor?.id??null,powerId:powerId??null,status,...extra};
 diagnostics.push(item);if(diagnostics.length>MAX_DIAGNOSTICS)diagnostics.shift();
 return item;
}
export function getForceCastDiagnostics(){return {format:'tfrs-force-cast-diagnostics',schema:1,version:game?.modules?.get?.(ID)?.version??'unknown',events:diagnostics.map(e=>({...e}))};}
export function validateForceStatistic(entry,actor,state){
 const stat=actor.getStatistic?.('tfrs-universal-force');
 const entryCheck=Number(entry?.statistic?.check?.mod);
 const entryDC=Number(entry?.statistic?.dc?.value);
 const derivedCheck=Number(stat?.check?.mod);
 const expected=state.stat?.attack;
 const expectedDC=state.stat?.dc;
 const entryMatches=Number.isFinite(entryCheck)&&entryCheck===expected&&Number(entryDC)===expectedDC;
 const ruleMatches=Number.isFinite(derivedCheck)&&derivedCheck===expected;
 return {ok:entryMatches&&ruleMatches,entryCheck:Number.isFinite(entryCheck)?entryCheck:null,entryDC:Number.isFinite(entryDC)?entryDC:null,derivedCheck:Number.isFinite(derivedCheck)?derivedCheck:null,expected,expectedDC,level:state.level};
}
export async function transactManagedForceCast(entry,spell,options,original){
 const actor=entry?.actor??entry?.parent;
 if(!actor||entry.getFlag?.(ID,'runtimeKey')!==ENTRY_KEY)return original();
 assertOwner(actor);
 const powerId=spell?.getFlag?.(ID,'powerId');
 if(!powerId)throw Error('Unmanaged spell in the KyberUI Force entry — casting blocked');
 const state=getForceState(actor);
 // RC58: a spell bought with Attunement Points carries its own FP cost (set by the GM in the
 // Attunement catalog) and was level-checked at purchase. Catalog powers keep 1 FP per ranked cast.
 const attuned=spell?.getFlag?.(ID,'attunementId');
 const p=attuned?attunedPower(spell):power(powerId);
 if(!attuned){
  if(!p||!state.known.includes(powerId))throw Error('Force Power not known');
  if(state.level<p.minLevel||p.rank>forceMaxSpellRank(state.level))throw Error('Force Power is not available at this level');
 }
 const cost=attuned?p.cost:(p.rank>0?1:0);
 if(state.current<cost){recordCast(actor,powerId,'blocked-no-fp',{level:state.level,fp:state.current,cost});throw Error('Insufficient Force Points')}
 if(!state.attribute)throw Error('Universal Force attribute not selected');
 const stat=actor.getStatistic?.('tfrs-universal-force');
 const validation=validateForceStatistic(entry,actor,state);
 if(!validation.ok){
  recordCast(actor,powerId,'blocked-statistic-mismatch',validation);
  throw Error(`KyberUI Force statistic mismatch at level ${validation.level} — expected +${validation.expected}/DC ${validation.expectedDC}, entry ${validation.entryCheck}/DC ${validation.entryDC}, derived ${validation.derivedCheck}. Re-synchronize character Force powers.`);
 }
 const key=actor.uuid;
 if(transactionLocks.has(key))throw Error('Force cast already in progress');
 transactionLocks.add(key);recordCast(actor,powerId,'transaction-started',{level:state.level,fpBefore:state.current,cost});
 try{
  const rank=Math.max(p.rank,forceMaxSpellRank(state.level));
  const result=await original({...options,rank,consume:false});
  if(result===false||result===null){recordCast(actor,powerId,'cast-cancelled',{level:state.level});return result;}
  if(cost>0){const fresh=getForceState(actor);
   if(fresh.current!==state.current)throw Error('Force Points changed during cast; GM reconciliation required');
   const old=actor.getFlag(ID,'forceState')??{};
   await actor.setFlag(ID,'forceState',{...old,current:state.current-cost});
   recordCast(actor,powerId,'fp-spent',{level:state.level,fpBefore:state.current,fpAfter:state.current-cost});
   recordForceResourceEvent(actor,'ranked-force-cast',{before:state.current,after:state.current-cost,status:'spent',detail:powerId});
  }
  else recordCast(actor,powerId,'cantrip-cast-no-fp',{level:state.level});
  return result;
 }catch(error){recordCast(actor,powerId,'transaction-error',{reason:String(error?.message??error)});throw error;
 }finally{transactionLocks.delete(key)}
}
export function registerNativeForceCasting(){
 Hooks.once('ready',()=>{
  // The managed entry is only patchable once a character has been synchronized.
  // Avoid global patches to unrelated spellcasting systems.
  for(const actor of game.actors.contents.filter(a=>a.type==='character')){
   const entry=managed(actor,ENTRY_KEY);if(entry)patchEntryPrototype(entry);
  }
 });
 Hooks.on('createItem',item=>{if(item.type==='spellcastingEntry'&&item.getFlag?.(ID,'runtimeKey')===ENTRY_KEY)patchEntryPrototype(item)});
}
const patched=new WeakSet();
function patchEntryPrototype(entry){
 const proto=Object.getPrototypeOf(entry);if(!proto||patched.has(proto)||typeof proto.cast!=='function')return false;
 const native=proto.cast;
 proto.cast=async function(spell,options={}){
  return transactManagedForceCast(this,spell,options,opts=>native.call(this,spell,opts??options));
 };
 patched.add(proto);return true;
}
// PF2e 8.x character-sheet [data-action="cast-spell"] is event-delegated.
// Capture only KyberUI-managed spell rows before PF2e's handler and run the same
// guarded entry transaction as the panel. Never intercept unrelated entries.
export function registerForceSheetCastIntercept(){
 Hooks.on('renderActorSheet',(app,html)=>{
  const actor=app.actor??app.document;
  if(actor?.type!=='character')return;
  const root=app.element instanceof HTMLElement?app.element:(html?.[0]??html);
  if(!(root instanceof HTMLElement)||root.dataset.tfrsForceCastIntercept==='1')return;
  root.dataset.tfrsForceCastIntercept='1';
  root.addEventListener('click',event=>{
   const button=event.target?.closest?.('[data-action="cast-spell"], [data-action="spell-cast"]');
   if(!button||!root.contains(button))return;
   const row=button.closest('[data-item-id], [data-spell-id]');
   const itemId=row?.dataset?.itemId??row?.dataset?.spellId;
   const spell=actor.items.get(itemId);
   const powerId=spell?.getFlag?.(ID,'powerId');
   if(!powerId)return; // Other PF2e spells remain entirely untouched
   recordCast(actor,powerId,'sheet-click-detected',{action:button.dataset.action,level:getForceState(actor).level});
   const entry=actor.items.get(spell.system?.location?.value);
   if(entry?.getFlag?.(ID,'runtimeKey')!==ENTRY_KEY){recordCast(actor,powerId,'sheet-entry-not-managed');return;}
   event.preventDefault();event.stopImmediatePropagation();
   // A canceled/invalid cast is stopped before PF2e's sheet handler.
   if(!actor.isOwner&&!game.user.isGM){ui.notifications.error('KyberUI: Only the character owner can cast Force Powers');return}
   const configured=getForceState(actor), p=power(powerId);
   if(p?.rank>0&&configured.current<1){ui.notifications.warn('KyberUI: Insufficient Force Points');return}
   const rawRank=Number(row.dataset.castRank);
   const rank=Number.isInteger(rawRank)&&rawRank>=1&&rawRank<=10?rawRank:undefined;
   const slotId=Number(row.dataset.slotId);
   void(async()=>{
    // Call the entry's native casting method through the shared FP guard.
    // registerNativeForceCasting installs the wrapped prototype at ready time.
    patchEntryPrototype(entry);
    if(typeof entry.cast!=='function')throw Error('PF2e Force casting is unavailable');
    await entry.cast(spell,{rank,slotId:Number.isInteger(slotId)?slotId:undefined,message:true});
   })().catch(err=>{ui.notifications.error(`KyberUI Force cast: ${err.message}`);console.error('KyberUI managed Force cast failed',err)});
  },true);
 });
}
export async function castForce(actor,powerId){
 assertOwner(actor);
 const spell=managed(actor,`force-power:${powerId}`),entry=managed(actor,ENTRY_KEY);
 if(!spell||!entry||typeof entry.cast!=='function')throw Error('Synchronize Force spells first');
 patchEntryPrototype(entry);
 return entry.cast(spell,{message:true});
}
const activeCasts=new Set();
