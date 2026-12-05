import {registerAncestryNames} from './ancestry-names.mjs';
import {registerItemRenames,getRenames,planRenames,applyRenames} from './item-renames.mjs';
import {registerAttunement,getCatalog as getAttunementCatalog,getLedger as getAttunementLedger,apSummary,purchase as purchaseAttunement,grantAp,removePurchase,AttunementWindow} from './attunement.mjs';
import {registerConduitUI} from "./kyber-conduit-ui.mjs";
import {hideLegacyResonanceRow} from './kyber-resonance-dialog.mjs';
import {isHandwrap} from "./kyber-conduit.mjs";
import {registerBladeLighting, reconcileTokenLights, setTokenIgnition, setWeaponLighting, setBladeColors, cleanupManagedLights,
  proposedIgnition,readIgnition,lightingStatus,defaultsFromGame,setWorldLightingDefaults,sweepOrphanBladeLights} from './kyber-lighting.mjs';
import {registerBladeLightingUI, openBladeLighting} from './kyber-lighting-gui.mjs';
import {registerBladeColorsUI,openBladeColors} from './kyber-blade-colors.mjs';
import {registerPf2eHudBladeIntegration} from './kyber-pf2e-hud.mjs';
import {registerPf2eHudForceIntegration} from './kyber-pf2e-hud-force.mjs';
import {registerKyberActionsUI,openKyberActions,executeHotbar,createHotbarMacro,useBlade} from './kyber-actions.mjs';
import {registerBladeIndicator} from './kyber-light-indicator.mjs';
import {planKyberBulkSync,applyKyberBulkSync} from './kyber-sync-preview.mjs';
import {isLightingOnlyItemUpdate} from './kyber-lighting-update.mjs';
import {storedKyberRules,kyberRulesEqual} from './kyber-managed-rules.mjs';
import {assessChatDamageOrigin} from './kyber-iwr-provenance.mjs';
import {managePropertyRunes,undoLastWeaponEdit,propertyRuneProposal} from './kyber-workshop.mjs';
import {openKyberWorkshop} from './kyber-workshop-gui.mjs';
import {DEFAULT_STAGES,defaultSlots,getBlueprint,saveStages,saveSlots,getCompendiumChoices,synchronizeBlueprint,syncAllBlueprint} from './force-admin.mjs';
import {registerForceRefocusInSpellcasting,registerCharacterSheetIntegration} from './sheet-integration.mjs';
import {installForceSpells,castForce,registerNativeForceCasting,registerForceSheetCastIntercept,getForceCastDiagnostics} from './force-runtime.mjs';
import {auditSpellCatalog,castingPreflight,characterForceReadiness} from './force-casting.mjs';
import {ensureForceStatistic,ensureForceEntry} from './force-statistic.mjs';
import {getForceState,configureForce,changeFp,setKnownPower,forceCatalog} from './force-state.mjs';
import {isKyberEnabled,enabledCharacters,highestMentalAttribute,hasManagedKyberTraining,ENABLED_FLAG} from './kyber-enable.mjs';
import {SKILL_ALIASES} from './force-rules.mjs';
import {featureList} from './features.mjs';
import {KyberControlPanel,registerKyberGui,registerSidebarShortcut} from './gui.mjs';
Hooks.on('renderDamageModifierDialog',hideLegacyResonanceRow);
registerBladeLighting();
registerConduitUI();
export const ID='tfrs-kyber-alpha';
const SLUG='tfrs-kyber-combat-training';
const NAME='Kyber Combat Training';
// RC63: managed items created before RC63 carry the old campaign prefix; the GM's sync renames them.
const LEGACY_NAME=/^TFRS /;
const targets=[['longsword','Standard Lightsaber',true],['shortsword','Shoto Lightsaber',true],['greatsword','Heavy Lightsaber',true],['staff','Double-Bladed Lightsaber',true],['spear','Saber-Pike',true],['dagger','Lightdagger',true],['shortbow','Kyber Carbine',false]];
import {diceAt} from './kyber-resonance.mjs';
export {diceAt} from './kyber-resonance.mjs';
export function proficiency(actor){
  const attacks=actor?.system?.proficiencies?.attacks??actor?.system?.martial??{};
  const simple=Number(attacks.simple?.rank),martial=Number(attacks.martial?.rank);
  const known=[simple,martial].filter(n=>Number.isInteger(n)&&n>=0&&n<=4);
  return known.length?Math.max(1,...known):null;
}
const level=a=>Number(a.system?.details?.level?.value??1);
const managed=a=>a.items.find(i=>i.type==='feat'&&(i.system?.slug===SLUG||i.getFlag(ID,'managed')===true));
// A handwrap is the native rune provider, never a replacement Kyber weapon.
const isKyber=w=>w.type==='weapon'&&!isHandwrap(w)&&(w.system?.traits?.value??[]).includes('kyber');
const melee=w=>w.system?.range?.increment==null && w.system?.range?.max==null && w.system?.rangeIncrement==null && !['ranged'].includes(w.system?.category);
// personal: optional proposed character adjustment, used only to preview a change before it is saved.
const adjustment=(a,world=Number(game.settings.get(ID,'globalAdjustment')),personal)=>Number(personal??a.getFlag(ID,'attackAdjustment')??0)+Number(world);
function rulesFor(a,worldAdjustment=Number(game.settings.get(ID,'globalAdjustment')),personal){
  const rank=proficiency(a),[diceNumber,dieSize]=diceAt(level(a));
  const rules=[];
  if(rank!==null) rules.push({key:'MartialProficiency',slug:'tfrs-kyber',label:'Kyber proficiency',definition:['item:trait:kyber'],value:rank});
  rules.push({key:'DamageDice',selector:'strike-damage',predicate:['item:trait:kyber'],hideIfDisabled:true,diceNumber,dieSize,damageType:'force',slug:'tfrs-kyber-resonance',label:'Kyber Crystal Resonance (Force)'});
  const value=adjustment(a,worldAdjustment,personal);
  if(value) rules.push({key:'FlatModifier',selector:'strike-attack-roll',predicate:['item:trait:kyber'],type:'untyped',value,label:'GM Kyber Attack Adjustment'});
  return rules;
}
const pending=new Set();
export async function syncActor(a){
  if(!game.user.isGM||a?.type!=='character'||pending.has(a.id))return;
  // RC55: only characters with Force and Kyber options enabled are managed.
  if(!isKyberEnabled(a))return;
  pending.add(a.id);
  try{
    const old=managed(a),enabled=game.settings.get(ID,'enabled');
    const rules=enabled?rulesFor(a):[];
    if(!old&&enabled)await a.createEmbeddedDocuments('Item',[{name:NAME,type:'feat',img:'icons/magic/symbols/rune-sigil-black-pink.webp',system:{slug:SLUG,category:'bonus',description:{value:'<p>Managed Kyber training. Uses the higher of simple and martial proficiency, minimum Trained. No legacy Martial/Caster tracks.</p>'},traits:{value:[],rarity:'common'},rules},flags:{[ID]:{managed:true}}}]);
    else if(old){
      const patch={};
      if(!kyberRulesEqual(storedKyberRules(old),rules))patch['system.rules']=rules;
      if(LEGACY_NAME.test(old.name??''))patch.name=NAME;
      if(Object.keys(patch).length)await old.update(patch);
    }
    // Finesse only on melee Kyber, and never strip character-owned item properties.
    if(enabled)for(const w of a.items.filter(isKyber))if(melee(w)&&!(w.system.traits.value??[]).includes('finesse'))await w.update({'system.traits.value':[...w.system.traits.value,'finesse']});
  }finally{pending.delete(a.id)}
}
export async function syncAll(){if(!game.user.isGM)throw Error('GM only');let count=0,unknown=[];for(const a of enabledCharacters()){if(proficiency(a)===null)unknown.push(a.name);await syncActor(a);count++}return {count,unknown};}
/** GM-scoped read-only preview; caller must explicitly confirm the same snapshot. */
const kyberSyncContext=()=>({
 enabled:game.settings.get(ID,'enabled'),
 globalAdjustment:Number(game.settings.get(ID,'globalAdjustment')),
 makeRules:rulesFor
});
export function previewAllSync(){
 if(!game.user.isGM)throw Error('GM only');
 return planKyberBulkSync(enabledCharacters(),kyberSyncContext());
}
export async function applyPreviewAllSync(preview,{confirmed=false}={}){
 if(!game.user.isGM)throw Error('GM only');
 const ctx=kyberSyncContext();
 return applyKyberBulkSync(preview,{
  confirmed,isGM:game.user.isGM,actors:enabledCharacters(),environment:ctx,
  runActor:async actor=>{
   if(game.settings.get(ID,'enabled')!==ctx.enabled ||
      Number(game.settings.get(ID,'globalAdjustment'))!==ctx.globalAdjustment){
     throw Error('World Kyber settings changed during update; actor skipped');
   }
   return syncActor(actor);
  }
 });
}
const adjustmentValue=(n,label)=>{n=Number(n);if(!Number.isInteger(n)||Math.abs(n)>10)throw Error(`${label} must be a whole number from -10 to +10`);return n;};
/** RC53: read-only preview of proposed world settings for every character. */
export function previewWorldChange({enabled,globalAdjustment}){
 if(!game.user.isGM)throw Error('GM only');
 if(typeof enabled!=='boolean')throw Error('Choose whether Kyber combat training is on');
 return planKyberBulkSync(enabledCharacters(),{enabled,globalAdjustment:adjustmentValue(globalAdjustment,'World adjustment'),makeRules:rulesFor});
}
/** Save both world settings, read both back, and name any value that did not persist. */
export async function saveWorldSettings({enabled,globalAdjustment}){
 if(!game.user.isGM)throw Error('GM only');
 const next={enabled,globalAdjustment:adjustmentValue(globalAdjustment,'World adjustment')};
 if(typeof next.enabled!=='boolean')throw Error('Choose whether Kyber combat training is on');
 const changed=[];
 if(game.settings.get(ID,'enabled')!==next.enabled){await game.settings.set(ID,'enabled',next.enabled);changed.push('enabled');}
 if(Number(game.settings.get(ID,'globalAdjustment'))!==next.globalAdjustment){await game.settings.set(ID,'globalAdjustment',next.globalAdjustment);changed.push('globalAdjustment');}
 const failed=[];
 if(game.settings.get(ID,'enabled')!==next.enabled)failed.push(`Kyber combat training (${next.enabled?'on':'off'})`);
 if(Number(game.settings.get(ID,'globalAdjustment'))!==next.globalAdjustment)failed.push(`world adjustment (${next.globalAdjustment})`);
 if(failed.length)throw Error(`These world settings did not save: ${failed.join(', ')}. Check Game Settings before trying again.`);
 return {changed};
}
/**
 * Save reviewed world settings, then optionally update characters with the same
 * reviewed plan. applyKyberBulkSync re-plans against the saved settings and the
 * current characters, and refuses if anything differs from the review.
 */
export async function applyWorldChange(review,{updateCharacters=false}={}){
 if(!game.user.isGM)throw Error('GM only');
 if(review?.scope!=='world-characters')throw Error('Review the world change first');
 // Refuse before writing anything if a character changed since the review.
 const fresh=previewWorldChange({enabled:review.enabled,globalAdjustment:review.globalAdjustment});
 const inputs=plan=>plan.entries.map(x=>({actorId:x.actorId,before:x.before,changes:x.changes,blocked:x.blocked}));
 if(!kyberRulesEqual(inputs(fresh),inputs(review)))throw Error('A character changed since the review. Review again; nothing was saved.');
 const saved=await saveWorldSettings({enabled:review.enabled,globalAdjustment:review.globalAdjustment});
 if(!updateCharacters||!review.changed)return {saved,result:null};
 return {saved,result:await applyPreviewAllSync(review,{confirmed:true})};
}
/** RC53: read-only preview of one character's proposed attack adjustment. */
export function previewCharacterAdjustment(actor,value){
 if(!game.user.isGM)throw Error('GM only');
 if(actor?.type!=='character')throw Error('Select a character');
 if(!isKyberEnabled(actor))throw Error(`${actor.name} doesn't have Force and Kyber options yet. Enable them on the Force tab first.`);
 const next=adjustmentValue(value,'Character adjustment');
 const ctx=kyberSyncContext();
 const plan=planKyberBulkSync([actor],{...ctx,makeRules:(a,world)=>rulesFor(a,world,a.id===actor.id?next:undefined)});
 return {actorId:actor.id,actorName:actor.name,before:Number(actor.getFlag(ID,'attackAdjustment')??0),value:next,plan};
}
const plannedChanges=plan=>plan.entries.map(x=>({actorId:x.actorId,changes:x.changes,blocked:x.blocked}));
/** Save one reviewed character adjustment and update only that character. */
export async function applyCharacterAdjustment(review){
 if(!game.user.isGM)throw Error('GM only');
 const actor=game.actors.get(review?.actorId);
 if(actor?.type!=='character')throw Error('The reviewed character no longer exists');
 if(Number(actor.getFlag(ID,'attackAdjustment')??0)!==review.before)throw Error(`${actor.name}'s adjustment changed since the review. Review it again.`);
 const again=previewCharacterAdjustment(actor,review.value);
 if(!kyberRulesEqual(plannedChanges(again.plan),plannedChanges(review.plan)))throw Error(`${actor.name} changed since the review. Review it again.`);
 if(review.plan.blocked)throw Error(`${actor.name} has duplicate managed Kyber training feats. Remove the extra feat before updating.`);
 if(review.before!==review.value){
  await actor.setFlag(ID,'attackAdjustment',review.value);
  if(Number(actor.getFlag(ID,'attackAdjustment')??0)!==review.value)throw Error(`${actor.name}'s adjustment did not save. Nothing else was changed.`);
 }
 const ctx=kyberSyncContext(),fresh=planKyberBulkSync([actor],ctx);
 if(!kyberRulesEqual(plannedChanges(fresh),plannedChanges(review.plan)))throw Error(`The adjustment saved, but ${actor.name}'s planned update changed. Review again before updating.`);
 return applyKyberBulkSync(fresh,{confirmed:true,isGM:true,actors:[actor],environment:ctx,runActor:syncActor});
}
/**
 * RC55: one GM click turns on Force and Kyber options for one character.
 * Marks the character as enabled, sets its Force casting attribute if it has none
 * (highest of INT, WIS and CHA; ties go to CHA, then WIS), adds managed Kyber
 * training when world training is on, and assigns its Force Powers from the
 * saved Force setup. Re-running it is safe and changes only what is out of date.
 */
export async function enableForceAndKyber(actor){
 if(!game.user.isGM)throw Error('Only a GM can enable Force and Kyber options');
 if(actor?.type!=='character')throw Error('Select a character');
 const before=getForceState(actor),attribute=before.attribute??highestMentalAttribute(actor);
 if(actor.getFlag(ID,ENABLED_FLAG)!==true)await actor.setFlag(ID,ENABLED_FLAG,true);
 if(!before.attribute)await configureForce(actor,{attribute});
 if(actor.getFlag(ID,ENABLED_FLAG)!==true||getForceState(actor).attribute!==attribute)throw Error(`${actor.name}'s Force settings did not save. Nothing else was changed.`);
 await syncActor(actor);
 const trainingOn=game.settings.get(ID,'enabled')===true;
 const force=await synchronizeBlueprint(actor);
 return {actor:actor.name,attribute,attributeChosen:!before.attribute,trainingOn,kyberTraining:hasManagedKyberTraining(actor),force};
}
export async function setAdjustment(actor,n){if(!game.user.isGM)throw Error('GM only');n=Number(n);if(!Number.isInteger(n)||Math.abs(n)>10)throw Error('Adjustment must be a whole number from -10 to +10');await actor.setFlag(ID,'attackAdjustment',n);await syncActor(actor)}
export async function createStarterWeapons(){
 if(!game.user.isGM)throw Error('GM only');
 const existing=new Set(game.items.contents.filter(i=>i.getFlag(ID,'starterKey')).map(i=>i.getFlag(ID,'starterKey')));
 const needed=targets.filter(([key])=>!existing.has(key));if(!needed.length)return{created:[],missing:[],skipped:targets.length};
 const packs=game.packs.filter(p=>p.metadata?.type==='Item'&&p.metadata?.id?.startsWith('pf2e.'));
 const found=new Map();for(const pack of packs){if(found.size===needed.length)break;try{const index=await pack.getIndex({fields:['system.slug']});for(const entry of index){const key=needed.find(([key])=>key===entry.system?.slug||key===entry.name?.toLowerCase())?.[0];if(key&&!found.has(key))found.set(key,{pack,id:entry._id})}}catch(e){console.warn('KyberUI: could not read pack',pack.collection,e)}}
 const created=[],missing=[];
 for(const [key,name,isMelee] of needed){const src=found.get(key);if(!src){missing.push(key);continue}const doc=await src.pack.getDocument(src.id);if(doc?.type!=='weapon'){missing.push(key);continue}const data=doc.toObject();delete data._id;delete data.folder;data.name=name;data.system.slug=`tfrs-${key}`;data.system.traits??={value:[]};data.system.traits.value=[...new Set([...(data.system.traits.value??[]),'kyber',...(isMelee?['finesse']:[])])];data.flags??={};data.flags[ID]={...(data.flags[ID]??{}),starterKey:key};created.push(data)}
 if(created.length)await Item.createDocuments(created);return {created:created.map(i=>i.name),missing,skipped:targets.length-needed.length};
}
Hooks.once('init',()=>{
 registerAncestryNames();registerItemRenames();registerAttunement();registerBladeLightingUI();registerBladeColorsUI();registerPf2eHudBladeIntegration();registerPf2eHudForceIntegration();registerKyberActionsUI();registerBladeIndicator();registerKyberGui();registerSidebarShortcut();registerCharacterSheetIntegration();registerForceRefocusInSpellcasting();registerNativeForceCasting();registerForceSheetCastIntercept();
 // Optional features: each is its own esmodules entry and registers itself before init.
 for(const feature of featureList())feature.register?.();
 game.settings.register(ID,'forcePointStages',{name:'Force Point level thresholds',scope:'world',config:false,type:Array,default:DEFAULT_STAGES});
 game.settings.register(ID,'forcePowerSlots',{name:'Force ability slot definitions',scope:'world',config:false,type:Array,default:defaultSlots()});
 game.settings.register(ID,'enabled',{name:'Enable Kyber Combat Training',scope:'world',config:false,type:Boolean,default:true});
 game.settings.register(ID,'globalAdjustment',{name:'Global Kyber attack modifier',scope:'world',config:false,type:Number,default:0});
});
Hooks.once('ready',()=>{
 // RC22: direct actor-owned PF2e rolls replace dialog scraping and chat listeners.
 game.modules.get(ID).api={syncActor,syncAll,enableForceAndKyber,isKyberEnabled,previewAllSync,applyPreviewAllSync,previewWorldChange,saveWorldSettings,applyWorldChange,previewCharacterAdjustment,applyCharacterAdjustment,setAdjustment,createStarterWeapons,diceAt,proficiency,getForceState,configureForce,changeFp,setKnownPower,forceCatalog,SKILL_ALIASES,installForceSpells,castForce,getForceCastDiagnostics,auditSpellCatalog:()=>auditSpellCatalog(game.packs),castingPreflight,characterForceReadiness,getBlueprint,saveStages,saveSlots,getCompendiumChoices,synchronizeBlueprint,syncAllBlueprint,openKyberWorkshop,openBladeLighting,openBladeColors,openKyberActions,kyberActions:{openKyberActions,executeHotbar,createHotbarMacro,useBlade},bladeLighting:{proposedIgnition,readIgnition,lightingStatus,defaultsFromGame,setTokenIgnition,setWeaponLighting,setBladeColors,setWorldLightingDefaults,reconcileTokenLights,cleanupManagedLights,sweepOrphanBladeLights},managePropertyRunes,undoLastWeaponEdit,propertyRuneProposal,assessChatDamageOrigin,openPanel:()=>KyberControlPanel.open(),itemRenames:{getRenames,planRenames,applyRenames},attunement:{getCatalog:getAttunementCatalog,getLedger:getAttunementLedger,apSummary,purchase:purchaseAttunement,grantAp,removePurchase,open:actor=>AttunementWindow.open(actor)},
  ...Object.assign({},...featureList().map(f=>f.api??{}))};
 if(game.user.isGM)ui.notifications.info('KyberUI is ready. Open it from Game Settings → KyberUI.');
});
Hooks.on('updateActor',(actor,changes)=>{if(!game.user.isGM||!game.settings.get(ID,'enabled'))return;if(foundry.utils.hasProperty(changes,'system.details.level.value')||foundry.utils.hasProperty(changes,'system.proficiencies.attacks')||foundry.utils.hasProperty(changes,'system.martial'))void syncActor(actor).catch(console.error)});
Hooks.on('createItem',item=>{if(game.user.isGM&&item.parent?.type==='character'&&isKyber(item))void syncActor(item.parent).catch(console.error)});
Hooks.on('updateItem',(item,change)=>{if(game.user.isGM&&item.parent?.type==='character'&&isKyber(item)&&!pending.has(item.parent.id)&&!isLightingOnlyItemUpdate(change))void syncActor(item.parent).catch(console.error)});

// Reconcile managed Force statistic after a level/ability revision. A GM-owned
// update in the disposable test world is required; never mutate player actors
// from a non-GM client, or loop on our own managed item changes.
const forceReconcilePending=new Set();
Hooks.on('updateActor',(actor,change)=>{
 if(!game.user.isGM||actor?.type!=='character'||forceReconcilePending.has(actor.id))return;
 if(!foundry.utils.hasProperty(change,'system.details.level.value')&&!foundry.utils.hasProperty(change,'system.abilities'))return;
 if(!getForceState(actor).attribute)return;
 forceReconcilePending.add(actor.id);
 void(async()=>{const state=getForceState(actor);await ensureForceStatistic(actor,state);await ensureForceEntry(actor,state);})()
 .catch(err=>console.warn('KyberUI Force statistic reconciliation failed',err))
 .finally(()=>forceReconcilePending.delete(actor.id));
});
