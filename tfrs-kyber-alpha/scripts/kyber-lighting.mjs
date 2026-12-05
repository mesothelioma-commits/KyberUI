/** Kyber UI blade lighting: no combat effects, no external runtime service.
 * V0.3 QA: Scene AmbientLight writes are opt-in and GM-only. The single-GM
 * guard prevents known different-GM conflicts; it is NOT a distributed lock
 * or a guarantee against multiple tabs logged in as the same GM.
 */
import {copySnapshot, snapshotsEqual, changedPaths} from './mutation-safety.mjs';
import {isHandwrap,isConduitLightingCarrier} from './kyber-conduit.mjs';

export const LIGHT_ID='tfrs-kyber-alpha';
export const LIGHT_SCHEMA=1;
export const DEFAULT_LIGHT=Object.freeze({schemaVersion:1,revision:0,unit:'ft',bright:5,dim:15,saturation:80});
const inFlight=new Map();
const plain=x=>copySnapshot(x);
const same=snapshotsEqual;
const validRevision=x=>Number.isSafeInteger(x)&&x>=0;
const freshID=()=>{
  if(typeof globalThis.crypto?.randomUUID==='function')return globalThis.crypto.randomUUID();
  if(typeof globalThis.foundry?.utils?.randomID==='function')return globalThis.foundry.utils.randomID(24);
  throw Error('No supported random binding identifier available');
};
const ids=(scene,token)=>{
  if(!scene?.id||!scene?.uuid||!token?.id||!token?.uuid||token.parent?.id!==scene.id)
    throw Error('TARGET_UNRESOLVED: placed token and Scene UUID required');
  return {sceneUuid:scene.uuid,tokenUuid:token.uuid};
};

export function validateColor(color) {
  if(typeof color!=='string'||!/^#[0-9A-Fa-f]{6}$/.test(color))throw Error('INVALID_COLOR: six-digit RGB hexadecimal color required');
  return color.toUpperCase();
}
export function validateRadius(value) {
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('INVALID_RADIUS: explicit radii required');
  const {bright,dim}=value;
  if(typeof bright!=='number'||typeof dim!=='number'||!Number.isFinite(bright)||!Number.isFinite(dim)||bright<0||bright>dim||dim>1000)
    throw Error('INVALID_RADIUS: require 0 <= bright <= dim <= 1000 feet');
  return {unit:'ft',bright,dim};
}
export function validateSaturation(percent) {
  if(!Number.isInteger(percent)||percent<0||percent>100)throw Error('INVALID_SATURATION: select a whole percentage from 0 to 100');
  return percent;
}
export function validateDefaults(value) {
  if(!value||value.schemaVersion!==1||!validRevision(value.revision)||value.unit!=='ft')throw Error('UNSUPPORTED_SCHEMA: invalid lighting world defaults');
  return {schemaVersion:1,revision:value.revision,...validateRadius(value),saturation:validateSaturation(value.saturation===undefined?DEFAULT_LIGHT.saturation:value.saturation)};
}
export function defaultsFromGame() {return validateDefaults(game.settings.get(LIGHT_ID,'bladeLightingDefaults'));}

/** Validate persisted appearance and explicit GM overrides. */
export function normalizeAppearance(config) {
  if(!config||typeof config!=='object'||Array.isArray(config))throw Error('NOT_CONFIGURED: explicit blade appearance required');
  const {schemaVersion=1,revision=1,enabled,emitters,radiusOverride=null,saturationOverride=null}=config;
  if(schemaVersion!==1||!validRevision(revision))throw Error('UNSUPPORTED_SCHEMA: weapon lighting configuration');
  if(typeof enabled!=='boolean')throw Error('INVALID_CONFIG: explicit enabled value required');
  if(!Array.isArray(emitters)||emitters.length<1||emitters.length>2||emitters.some((e,i)=>e?.id!==(i===0?'primary':'secondary')))
    throw Error('INVALID_CONFIG: primary plus optional secondary emitter required');
  const output=emitters.map(e=>({id:e.id,color:validateColor(e.color)}));
  if(radiusOverride!==null&&radiusOverride?.unit!=='ft')throw Error('INVALID_RADIUS: override units must be feet');
  return {schemaVersion:1,revision,enabled,emitters:output,saturationOverride:saturationOverride===null?null:validateSaturation(saturationOverride),radiusOverride:radiusOverride===null?null:validateRadius(radiusOverride)};
}
export function isKyberWeapon(item) {return item?.type==='weapon'&&(item.system?.traits?.value??[]).includes('kyber');}
export function isInherentBlade(item) {
  if (!isKyberWeapon(item) || isHandwrap(item)) return false;
  const {range, maxRange, rangeIncrement, category} = item.system;
  if (item.isRanged === true || item.isMelee === false || category === 'ranged') return false;
  // PF2e uses a numeric increment. Keep maximum-only and earlier structured ranges ranged.
  return !(Number(range) > 0 || Number(range?.increment) > 0 || Number(range?.max) > 0 ||
    Number(maxRange) > 0 || Number(rangeIncrement) > 0);
}
export function effectiveAppearance(item) {
  const raw = item?.flags?.[LIGHT_ID]?.bladeLighting;
  const inherent = isInherentBlade(item);
  if (raw == null) return inherent ? normalizeAppearance({
    revision: 0, enabled: true, emitters: [{id: 'primary', color: '#FFFFFF'}]
  }) : null;
  const saved = normalizeAppearance(raw);
  return inherent ? {...saved, enabled: true} : saved;
}
// Older callers can preview an absent stored flag as null. A real stored flag
// always requires the current appearance, even if it matches the default colors.
function appearanceMatches(item, before, expected) {
  return expected === null ? item.flags?.[LIGHT_ID]?.bladeLighting == null : same(before,normalizeAppearance(expected));
}
/** Kyber blades preserve their existing path. Handwrap lighting is authorized by
 * the exact conduit witness, not by inventing a Kyber trait or Fist item. */
export function isLightingSource(item) {
  return isHandwrap(item) ? isConduitLightingCarrier(item) : isKyberWeapon(item);
}
export function isLightingEligible(item) {return isLightingSource(item)&&effectiveAppearance(item)?.enabled===true;}
export function readIgnition(token) {
  if(typeof token?.uuid!=='string'||!token.uuid)throw Error('TARGET_UNRESOLVED: token UUID required');
  const data=token.flags?.[LIGHT_ID]?.bladeIgnition;
  if(data===undefined||data===null)return {schemaVersion:1,tokenUuid:token.uuid,revision:0,weapons:{}};
  if(data.schemaVersion!==1||data.tokenUuid!==token.uuid||!validRevision(data.revision)||!data.weapons||typeof data.weapons!=='object'||Array.isArray(data.weapons))
    throw Error('UNSUPPORTED_SCHEMA: ignition data requires GM recovery');
  for(const [id,b] of Object.entries(data.weapons)) {
    if(!/^[\w-]{1,128}$/.test(id)||!b||typeof b!=='object'||!['on','off'].includes(b.desiredState)||!validRevision(b.revision)||
       typeof b.bindingId!=='string'||!b.bindingId||typeof b.actorUuid!=='string'||typeof b.itemUuid!=='string'||
       typeof b.actorLink!=='boolean')throw Error('UNSUPPORTED_SCHEMA: invalid token weapon binding');
  }
  return plain(data);
}
export function proposedIgnition(token,weaponId,desiredState) {
  if(!/^[\w-]{1,128}$/.test(String(weaponId??''))||typeof desiredState!=='boolean')throw Error('INVALID_COMMAND: explicit weapon and on/off required');
  const before=readIgnition(token),after=plain(before),old=before.weapons[weaponId];
  const to=desiredState?'on':'off';
  const actor=token.actor,item=actor?.items?.get(weaponId);
  if(desiredState){
    if(!actor?.uuid||!item?.uuid||!isLightingEligible(item))throw Error('NOT_CONFIGURED: a valid enabled actor-owned Kyber blade is required');
  }
  if(old?.desiredState===to)return {before,after,changed:false};
  if(!old&&!desiredState)return {before,after,changed:false};
  const bindingId=desiredState?freshID():old.bindingId;
  after.weapons[weaponId]={bindingId,actorUuid:desiredState?actor.uuid:old.actorUuid,
    itemUuid:desiredState?item.uuid:old.itemUuid,actorLink:Boolean(token.actorLink),
    revision:(old?.revision??0)+1,desiredState:to};
  after.revision++;
  if(!validRevision(after.revision)||!validRevision(after.weapons[weaponId].revision))throw Error('UNSUPPORTED_SCHEMA: ignition revision limit reached');
  return {before,after,changed:true};
}
export function managedEmitterKey(sceneUuid,tokenUuid,weaponId,bindingId,emitterId) {
  return `${sceneUuid}|${tokenUuid}|${weaponId}|${bindingId}|${emitterId}`;
}
export function feetToSceneUnits(feet,scene) {
  const unit=String(scene?.grid?.units??'').trim().toLowerCase();
  if(['ft','feet','foot'].includes(unit))return feet;
  if(['m','meter','meters','metre','metres'].includes(unit))return feet*0.3048;
  if(['mi','mile','miles'].includes(unit))return feet/5280;
  if(['km','kilometer','kilometers','kilometre','kilometres'].includes(unit))return feet*0.0003048;
  throw Error(`UNSUPPORTED_UNITS: Scene distance unit ${unit||'(none)'}`);
}
export function expectedEmitters(scene,token,defaults=DEFAULT_LIGHT) {
  const identity=ids(scene,token),state=readIgnition(token),world=validateDefaults(defaults);
  if(token.hidden)return [];
  const actor=token.actor;
  if(!actor)throw Error('TARGET_UNRESOLVED: synthetic Actor is not initialized');
  const result=[];
  for(const [weaponId,b] of Object.entries(state.weapons)){
    if(b.desiredState!=='on')continue;
    const item=actor.items?.get(weaponId);
    if(!item)continue; // confirmed missing Item cannot emit; retained tombstone permits cleanup
    if(b.actorUuid!==actor.uuid||b.itemUuid!==item.uuid||b.actorLink!==Boolean(token.actorLink)||!isLightingSource(item))continue;
    const appearance=effectiveAppearance(item);
    if(!appearance?.enabled)continue;
    const dimensions=appearance.radiusOverride??world,bright=feetToSceneUnits(dimensions.bright,scene),dim=feetToSceneUnits(dimensions.dim,scene);
    for(const emitter of appearance.emitters){
      result.push({...identity,tokenId:token.id,weaponId,bindingId:b.bindingId,actorUuid:b.actorUuid,itemUuid:b.itemUuid,
        emitterId:emitter.id, color:emitter.color,saturation:appearance.saturationOverride??world.saturation,bright,dim,intentRevision:b.revision,
        configRevision:appearance.revision,defaultsRevision:appearance.radiusOverride===null||appearance.saturationOverride===null?world.revision:null,
        key:managedEmitterKey(identity.sceneUuid,identity.tokenUuid,weaponId,b.bindingId,emitter.id)});
    }
  }
  return result;
}
export function ownedLight(light) {
  const marker=light?.flags?.[LIGHT_ID]?.bladeEmitter;
  return marker?.schemaVersion===1&&marker.kind==='blade-illumination'&&
    typeof marker.sceneUuid==='string'&&typeof marker.tokenUuid==='string'&&
    typeof marker.weaponId==='string'&&typeof marker.bindingId==='string'&&
    ['primary','secondary'].includes(marker.emitterId)&&typeof marker.key==='string'&&marker.key===
    managedEmitterKey(marker.sceneUuid,marker.tokenUuid,marker.weaponId,marker.bindingId,marker.emitterId)?marker:null;
}
function collection(scene){return [...(scene.lights?.contents??scene.lights??[])];}
export function lightState(light) {
  // Foundry can transform the live light configuration. Verify the stored
  // AmbientLight document source rather than the prepared renderer model.
  const stored=typeof light?.toObject==='function'?light.toObject(true):(light?._source??light);
  const config=stored?.config;
  if(!stored||!config)throw Error('LIGHT_READBACK_UNCERTAIN: missing AmbientLight source fields');
  const snapshot={x:Number(stored.x),y:Number(stored.y),
    config:{bright:Number(config.bright),dim:Number(config.dim),
      color:String(config.color??'').toUpperCase(),alpha:Number(config.alpha),angle:Number(config.angle)},
    vision:Boolean(stored.vision),walls:Boolean(stored.walls),hidden:Boolean(stored.hidden)};
  try{return plain(snapshot);}
  catch(error){throw Error(`LIGHT_READBACK_UNCERTAIN: invalid persisted AmbientLight source: ${error?.message??String(error)}`);}
}
export function tokenSourcePosition(token) {
  // Do not read the animated PIXI object's current/previous position.
  // Foundry V14's TokenDocument source is the authoritative post-update value.
  const stored=typeof token?.toObject==='function'?token.toObject(true):(token?._source??token);
  const x=Number(stored?.x),y=Number(stored?.y);
  if(!Number.isFinite(x)||!Number.isFinite(y))throw Error('INVALID_GEOMETRY: stored token position');
  return {x,y};
}
function geometry(token,scene) {
  const {x,y}=tokenSourcePosition(token);
  const stored=typeof token.toObject==='function'?token.toObject(true):(token._source??token);
  const dimensions={x,y,width:stored?.width??token.width,height:stored?.height??token.height};
  const center=typeof token.getCenterPoint==='function'?token.getCenterPoint(dimensions):null;
  if(center&&Number.isFinite(center.x)&&Number.isFinite(center.y))return {x:center.x,y:center.y};
  const size=Number(scene.grid?.size);
  if(!Number.isFinite(size)||size<=0)throw Error('INVALID_GEOMETRY: scene grid size');
  return {x:x+Number(dimensions.width??1)*size/2,y:y+Number(dimensions.height??1)*size/2};
}
// Compare the source Foundry will store against the source it did store.
function persistedLightState(data) {
  const type=globalThis.CONFIG?.AmbientLight?.documentClass;
  const cleaned=typeof type?.cleanData==='function'?type.cleanData(plain(data),{partial:true}):data;
  return lightState(cleaned);
}
export function sceneLightPayload(scene,token,emitter) {
  const {x,y}=geometry(token,scene);
  const data=persistedLightState({x:Math.round(x),y:Math.round(y),config:{bright:emitter.bright,dim:emitter.dim,color:emitter.color,alpha:validateSaturation(emitter.saturation??DEFAULT_LIGHT.saturation)/100,angle:360},vision:false,walls:true,hidden:false});
  const marker={schemaVersion:1,kind:'blade-illumination',key:emitter.key,
    sceneUuid:emitter.sceneUuid,tokenUuid:emitter.tokenUuid,weaponId:emitter.weaponId,bindingId:emitter.bindingId,
    actorUuid:emitter.actorUuid,itemUuid:emitter.itemUuid,emitterId:emitter.emitterId,
    intentRevision:emitter.intentRevision,configRevision:emitter.configRevision,defaultsRevision:emitter.defaultsRevision,
    lastApplied:plain(data)};
  return {...data,flags:{[LIGHT_ID]:{bladeEmitter:marker}}};
}
export function lightMatches(light,payload) {
  return same(lightState(light),plain({x:payload.x,y:payload.y,config:payload.config,vision:payload.vision,walls:payload.walls,hidden:payload.hidden}))&&
    same(ownedLight(light),payload.flags[LIGHT_ID].bladeEmitter);
}
export function assertManagedLightUnchanged(light){
  const marker=ownedLight(light);
  if(!marker?.lastApplied)throw Error('LIGHT_STALE_UNVERIFIED: unknown managed-light identity/witness');
  const actual=lightState(light),prior=marker.lastApplied;
  if(same(actual,prior))return;
  // RC45 recorded pre-cleaning values. Only a deterministic native schema
  // conversion of a complete, otherwise valid witness qualifies for automatic recovery.
  if(same(lightState(prior),prior)&&same(actual,persistedLightState(prior)))return;
  const fields=changedPaths(prior,actual).join(', ');
  throw Error(`LIGHT_STALE_CONFLICT: light ${light.id} differs in ${fields}`);
}
export function planTokenLights(scene,token,defaults=DEFAULT_LIGHT) {
  const {sceneUuid,tokenUuid}=ids(scene,token),before=readIgnition(token),world=validateDefaults(defaults);
  const lights=collection(scene);
  const suspects=lights.filter(l=>{
    const raw=l.flags?.[LIGHT_ID]?.bladeEmitter;
    return raw&&!ownedLight(l)&&(raw.sceneUuid===sceneUuid||raw.tokenUuid===tokenUuid);
  });
  if(suspects.length)throw Error('LIGHT_IDENTITY_UNVERIFIED: ambiguous managed-light markers require GM review');
  const emitters=expectedEmitters(scene,token,world),ours=lights.filter(l=>ownedLight(l)?.sceneUuid===sceneUuid&&ownedLight(l)?.tokenUuid===tokenUuid);
  const byKey=new Map();for(const l of ours){const k=ownedLight(l).key;const arr=byKey.get(k)??[];arr.push(l);byKey.set(k,arr);}
  const create=[],update=[],remove=[];
  for(const emitter of emitters){const arr=byKey.get(emitter.key)??[],light=arr.shift(),payload=sceneLightPayload(scene,token,emitter);
    if(!light)create.push(payload);
    else {assertManagedLightUnchanged(light);if(!lightMatches(light,payload))update.push({_id:light.id,...payload});}
    byKey.set(emitter.key,arr);
  }
  for(const duplicates of byKey.values())for(const l of duplicates){assertManagedLightUnchanged(l);remove.push(l.id);}
  return {sceneUuid,tokenUuid,sceneId:scene.id,tokenId:token.id,create,update,remove,
    expected:emitters.map(e=>e.key),desiredPayloads:emitters.map(e=>sceneLightPayload(scene,token,e)),before,world,plannedExisting:ours.map(l=>({id:l.id,marker:plain(ownedLight(l)),state:lightState(l)}))};
}
export function lightingStatus(scene,token,weaponId) {
  let intent='unknown';
  try{
    const binding=readIgnition(token).weapons[weaponId];
    intent=binding?.desiredState==='on'?'on':'off';
    if(intent==='off'){
      const lights=collection(scene);
      if(lights.some(l=>{
        const raw=l.flags?.[LIGHT_ID]?.bladeEmitter;
        return raw?.tokenUuid===token.uuid&&(!raw.weaponId||raw.weaponId===weaponId)&&!ownedLight(l);
      }))throw Error('LIGHT_IDENTITY_UNVERIFIED: a marker for this token needs GM review.');
      const remaining=lights.filter(l=>{
        const m=ownedLight(l);
        return m?.sceneUuid===scene.uuid&&m.tokenUuid===token.uuid&&m.weaponId===weaponId;
      });
      return {intent,lightingVerified:!remaining.length,status:remaining.length?'stranded':'off',
        reason:remaining.length?`Found ${remaining.length} managed light(s) for this extinguished weapon.`:''};
    }
    const plan=planTokenLights(scene,token,defaultsFromGame());
    if(token.hidden)return {intent:'on',lightingVerified:false,status:'suppressed-hidden'};
    const current=plan.expected.filter(k=>k.includes(`|${weaponId}|${binding.bindingId}|`));
    return {intent:'on',lightingVerified:current.length>0&&!plan.create.length&&!plan.update.length&&!plan.remove.length,
      status:current.length===0?'blocked':plan.create.length||plan.update.length||plan.remove.length?'pending':'ignited'};
  }catch(err){return {intent,lightingVerified:false,status:'blocked',reason:err.message};}
}
export function isAutomationGM(){
  if(!globalThis.game?.user?.isGM)return false;
  const users=game.users?.contents??game.users?.values?.()??game.users??[];
  const active=[...users].filter(u=>u?.isGM===true&&u.active===true);
  return active.length===1&&active[0].id===game.user.id;
}
export function automationEnabled(){return game.settings.get(LIGHT_ID,'bladeLightingQaAutomation')===true;}
function assertSceneWriter(){
  if(!game.user?.isGM)throw Error('PERMISSION_DENIED: GM required for Scene lighting');
  if(!isAutomationGM())throw Error('AUTHORITY_CONFLICT: require exactly one active GM account for QA Scene writes');
}
function assertFreshPlan(scene,token,plan) {
  if(!same(readIgnition(token),plan.before)||!same(defaultsFromGame(),plan.world))throw Error('STALE_STATE: token intent/defaults changed; re-preview');
  if(!same(expectedEmitters(scene,token,plan.world).map(e=>sceneLightPayload(scene,token,e)),plan.desiredPayloads))
    throw Error('STALE_STATE: source Item, geometry, or lighting configuration changed; re-preview');
  for(const prior of plan.plannedExisting){
    const light=collection(scene).find(l=>l.id===prior.id);
    if(!light||!same(ownedLight(light),prior.marker)||!same(lightState(light),prior.state))throw Error('STALE_STATE: managed light changed; inspect before retry');
  }
  const fresh=planTokenLights(scene,token,plan.world);
  if(!same(fresh.expected,plan.expected)||!same(fresh.create,plan.create)||!same(fresh.update,plan.update)||!same(fresh.remove,plan.remove))
    throw Error('STALE_STATE: configuration, binding, or geometry changed; preview again');
}
// Creation, movement, removal and same-ID restoration share the placed-token
// queue. An uncertain write stops its dependent operations.
async function queueTokenLighting(keys,run,{deleted=false}={}) {
  const pending=keys.map(key=>inFlight.get(key)).filter(Boolean);
  const work=Promise.resolve().then(async()=>{
    if(pending.length){
      const results=await Promise.allSettled(pending);
      for(const result of results){
        if(result.status==='fulfilled')continue;
        // Committed token deletion has its own binding and light readback.
        // A failed movement must not veto inspection of the surviving emitters.
        if(!deleted)throw result.reason;
      }
    }
    return run();
  });
  for(const key of keys)inFlight.set(key,work);
  try{return await work;}
  finally{for(const key of keys)if(inFlight.get(key)===work)inFlight.delete(key);}
}
export async function reconcileTokenLights(scene,token,{dryRun=false,manual=false,expectedPlan=null}={}) {
  if(!game.user?.isGM)throw Error('PERMISSION_DENIED: GM only');
  if(dryRun)return {status:'preview',plan:planTokenLights(scene,token,defaultsFromGame())};
  return queueTokenLighting([token.uuid],()=>{
    const liveScene=game.scenes?.get(scene.id),liveToken=liveScene?.tokens?.get(token.id);
    if(!liveToken||liveToken!==token)throw Error('TARGET_UNRESOLVED: placed token changed');
    return applyTokenLights(liveScene,liveToken,{manual,expectedPlan});
  });
}
async function applyTokenLights(scene,token,{manual,expectedPlan}) {
  const plan=planTokenLights(scene,token,defaultsFromGame());
  if(expectedPlan&&!same(plan,expectedPlan))throw Error('STALE_STATE: lighting preview changed; preview again');
  assertSceneWriter();
  if(!automationEnabled()&&!manual)throw Error('AUTHORITY_UNAVAILABLE: automatic lighting disabled for QA');
  assertFreshPlan(scene,token,plan);
  if(plan.remove.length){await scene.deleteEmbeddedDocuments('AmbientLight',plan.remove);}
  // Do not blindly proceed to the next write phase after a failed removal.
  const afterRemove=collection(scene);
  if(plan.remove.some(id=>afterRemove.some(l=>l.id===id)))throw Error('LIGHT_READBACK_UNCERTAIN: removal failed');
  assertSceneWriter();
  if(!same(readIgnition(token),plan.before)||!same(defaultsFromGame(),plan.world)||
    !same(expectedEmitters(scene,token,plan.world).map(e=>sceneLightPayload(scene,token,e)),plan.desiredPayloads))
    throw Error('STALE_STATE: source configuration or ignition changed during Scene update');
  if(plan.update.length)await scene.updateEmbeddedDocuments('AmbientLight',plan.update);
  if(plan.create.length)await scene.createEmbeddedDocuments('AmbientLight',plan.create);
  // Verify the actual writes against this operation. An overlapping move or
  // Extinguish has its own queued intent and must not invalidate this readback.
  const saved=collection(scene).filter(l=>{
    const m=ownedLight(l);return m?.sceneUuid===plan.sceneUuid&&m.tokenUuid===plan.tokenUuid;
  });
  if(saved.length!==plan.desiredPayloads.length||!plan.desiredPayloads.every(p=>
    saved.some(l=>ownedLight(l).key===p.flags[LIGHT_ID].bladeEmitter.key&&lightMatches(l,p))))throw Error('LIGHT_READBACK_UNCERTAIN: inspect managed lights; do not retry blindly');
  return {status:'verified',verified:true,created:plan.create.length,updated:plan.update.length,removed:plan.remove.length,emitters:plan.expected.length};
}
export async function setTokenIgnition(sceneId,tokenId,weaponId,ignited,{expected}={}) {
  const scene=game.scenes.get(sceneId),token=scene?.tokens?.get(tokenId);
  if(!token)throw Error('TARGET_UNRESOLVED: token not found');
  if(typeof ignited!=='boolean')throw Error('INVALID_COMMAND: explicit on/off required');
  const actor=token.actor;
  if(!game.user?.isGM&&!(actor?.isOwner&&token.canUserModify?.(game.user,'update')))throw Error('PERMISSION_DENIED: token and Actor ownership required');
  if(!expected)throw Error('CONFIRMATION_REQUIRED: exact ignition preview required');
  const proposal=proposedIgnition(token,weaponId,ignited);
  if(!same(proposal.before,expected))throw Error('STALE_STATE: ignition preview changed');
  if(!proposal.changed)return {status:'unchanged',intentSaved:true,lightingVerified:lightingStatus(scene,token,weaponId).lightingVerified};
  await token.update({[`flags.${LIGHT_ID}.bladeIgnition`]:proposal.after});
  const actual=scene.tokens.get(tokenId);
  if(!actual||!same(readIgnition(actual),proposal.after))throw Error('IGNITION_READBACK_UNCERTAIN: inspect token before retry');
  return {status:'intent-saved',intentSaved:true,lightingVerified:false};
}
export async function setWeaponLighting(actorId,itemId,config,{expected,sceneId=null,tokenId=null,expectedItemUuid=null,expectedActorUuid=null,expectedDefaults=null}={}) {
  if(!game.user?.isGM)throw Error('PERMISSION_DENIED: GM only');
  if(expected===undefined)throw Error('CONFIRMATION_REQUIRED: existing config preview required');
  const token=sceneId&&tokenId?game.scenes.get(sceneId)?.tokens?.get(tokenId):null;
  if((sceneId||tokenId)&&!token)throw Error('TARGET_UNRESOLVED: effective token missing');
  const actor=token?.actor??game.actors.get(actorId),item=actor?.items?.get(itemId);
  if(!actor||!isLightingSource(item)||item.parent?.uuid!==actor.uuid)throw Error('TARGET_UNRESOLVED: actor-owned Kyber weapon or authorized Conduit Handwraps required');
  if((expectedItemUuid&&item.uuid!==expectedItemUuid)||(expectedActorUuid&&actor.uuid!==expectedActorUuid))throw Error('TARGET_CHANGED: lighting source changed');
  if(token&&actor.id!==actorId)throw Error('TARGET_CHANGED: token actor mismatch');
  const before=effectiveAppearance(item);
  if(expectedDefaults&&(config.radiusOverride==null||config.saturationOverride==null)&&!same(defaultsFromGame(),validateDefaults(expectedDefaults)))throw Error('STALE_STATE: inherited world settings changed; preview again');
  if(!appearanceMatches(item,before,expected))throw Error('STALE_STATE: weapon lighting changed');
  const next=normalizeAppearance({saturationOverride:before?.saturationOverride??null,...config,enabled:isInherentBlade(item)||config.enabled,revision:(before?.revision??0)+1});
  if(before&&same({...before,revision:0},{...next,revision:0}))return {status:'unchanged',verified:true};
  await item.update({[`flags.${LIGHT_ID}.bladeLighting`]:next});
  if(!same(effectiveAppearance(actor.items.get(itemId)),next))throw Error('WEAPON_READBACK_UNCERTAIN: inspect weapon before retry');
  return {status:'verified',verified:true};
}
export function mayEditBladeColors(actor,item) {
  if(!actor||!item||item.parent?.uuid!==actor.uuid)return false;
  if(game.user?.isGM)return true;
  if(actor.isOwner!==true)return false;
  if(typeof item.canUserModify==='function')return item.canUserModify(game.user,'update')===true;
  if(typeof actor.canUserModify==='function')return actor.canUserModify(game.user,'update')===true;
  return false;
}
/**
 * Player color edit: only the effective owned Item's emitter colors may change.
 * This never authorizes radii, lighting enablement, token intent or Scene writes.
 * Melee Kyber weapons inherit their appearance until the owner chooses colors.
 * Resolving an unlinked token through token.actor preserves synthetic Item ownership.
 */
export async function setBladeColors({actorUuid=null,sceneId=null,tokenId=null,weaponId,colors,expected}={}) {
  if(expected===undefined)throw Error('CONFIRMATION_REQUIRED: current blade-color preview required');
  if(!/^[\w-]{1,128}$/.test(String(weaponId??'')))throw Error('TARGET_REQUIRED: weapon ID');
  if(!Array.isArray(colors)||colors.length<1||colors.length>2)throw Error('INVALID_COLOR: select one or two colors');
  const emitters=colors.map((color,index)=>({id:index===0?'primary':'secondary',color:validateColor(color)}));
  const token=sceneId&&tokenId?game.scenes?.get(sceneId)?.tokens?.get(tokenId):null;
  if((sceneId||tokenId)&&!token)throw Error('TARGET_UNRESOLVED: effective token is unavailable');
  const actor=token?.actor??[...(game.actors?.contents??game.actors?.values?.()??[])].find(a=>a.uuid===actorUuid);
  const item=actor?.items?.get(weaponId);
  if(!actor?.uuid||!isLightingSource(item)||item.parent?.uuid!==actor.uuid)
    throw Error('TARGET_UNRESOLVED: an effective actor-owned Kyber weapon or Conduit Handwraps is required');
  if(actorUuid&&actor.uuid!==actorUuid&&actor.id!==actorUuid)
    throw Error('TARGET_CHANGED: selected token does not match its Actor');
  if(!mayEditBladeColors(actor,item))
    throw Error('PERMISSION_DENIED: you cannot edit this weapon');
  const before=effectiveAppearance(item);
  if(!appearanceMatches(item,before,expected))throw Error('STALE_STATE: blade colors changed; preview again');
  const next=normalizeAppearance(before?{
    ...before,revision:before.revision+1,emitters
  }:{schemaVersion:1,revision:1,enabled:false,emitters,radiusOverride:null});
  if(before&&same({...before,revision:0},{...next,revision:0}))return {status:'unchanged',verified:true,enabled:before.enabled};
  const path=`flags.${LIGHT_ID}.bladeLighting`;
  // Existing Item color edits must not resend a GM's policy from an older snapshot.
  if(item.flags?.[LIGHT_ID]?.bladeLighting!=null)await item.update({[`${path}.emitters`]:emitters,[`${path}.revision`]:next.revision});
  else await item.update({[path]:next});
  const latest=token?game.scenes?.get(sceneId)?.tokens?.get(tokenId)?.actor?.items?.get(weaponId):
    [...(game.actors?.contents??game.actors?.values?.()??[])].find(a=>a.uuid===actor.uuid)?.items?.get(weaponId);
  if(!latest||latest.uuid!==item.uuid||!same(effectiveAppearance(latest),next))
    throw Error('COLORS_READBACK_UNCERTAIN: inspect the Item before retrying');
  return {status:'verified',verified:true,enabled:next.enabled,revision:next.revision,
    lightingPending:true};
}

export async function setWorldLightingDefaults(next,{expected}={}) {
  if(!game.user?.isGM)throw Error('PERMISSION_DENIED: GM only');
  const before=defaultsFromGame();
  if(!expected||!same(before,validateDefaults(expected)))throw Error('STALE_STATE: preview world defaults again');
  const radius=validateRadius(next);
  const saturation=validateSaturation(next.saturation===undefined?before.saturation:next.saturation);
  if(radius.bright===before.bright&&radius.dim===before.dim&&saturation===before.saturation)return {status:'unchanged',verified:true};
  const updated={schemaVersion:1,revision:before.revision+1,...radius,saturation};
  await game.settings.set(LIGHT_ID,'bladeLightingDefaults',updated);
  if(!same(defaultsFromGame(),updated))throw Error('DEFAULTS_READBACK_UNCERTAIN: inspect before retry');
  return {status:'verified',verified:true};
}
export async function cleanupManagedLights(scene,{tokenId=null,dryRun=true,expected=null}={}) {
  if(!game.user?.isGM)throw Error('PERMISSION_DENIED: GM only');
  const targetToken=tokenId?scene.tokens?.get(tokenId):null;
  if(tokenId&&!targetToken)throw Error('TARGET_UNRESOLVED: token-specific cleanup requires an existing token; use Scene orphan cleanup after deletion');
  const matching=collection(scene).filter(l=>{
    const m=ownedLight(l);return m?.sceneUuid===scene.uuid&&(!tokenId||m.tokenUuid===targetToken.uuid);
  });
  for(const l of matching)assertManagedLightUnchanged(l);
  const preview=matching.map(l=>({id:l.id,marker:plain(ownedLight(l)),state:lightState(l)}));
  if(dryRun)return {status:'preview',lights:preview,ids:preview.map(l=>l.id)};
  assertSceneWriter();
  if(!expected||!same(expected,preview))throw Error('STALE_STATE: cleanup plan changed; preview again');
  if(automationEnabled())throw Error('CLEANUP_REQUIRED: pause automatic lighting before cleanup');
  if(matching.length)await scene.deleteEmbeddedDocuments('AmbientLight',matching.map(l=>l.id));
  if(matching.some(l=>collection(scene).some(now=>now.id===l.id)))throw Error('CLEANUP_READBACK_UNCERTAIN');
  return {status:'verified',removed:matching.length};
}
/** Explicit GM recovery for an extinguished weapon with residual native lights. */
export async function recoverExtinguishedLights(scene,token,weaponId,{expected=null}={}) {
  if(!game.user?.isGM)throw Error('PERMISSION_DENIED: GM only');
  const currentScene=game.scenes.get(scene.id),current=currentScene?.tokens.get(token.id);
  if(!current||current.uuid!==token.uuid||currentScene.uuid!==scene.uuid)throw Error('TARGET_UNRESOLVED: select the placed token again');
  const binding=readIgnition(current).weapons[weaponId],item=current.actor?.items?.get(weaponId);
  if(binding?.desiredState!=='off'||!item||binding.actorUuid!==current.actor.uuid||binding.itemUuid!==item.uuid)
    throw Error('Extinguish this weapon on the selected token before recovery.');
  const lights=collection(currentScene).filter(light=>{
    const m=ownedLight(light);
    return m?.sceneUuid===currentScene.uuid&&m.tokenUuid===current.uuid&&m.weaponId===weaponId&&
      m.actorUuid===binding.actorUuid&&m.itemUuid===binding.itemUuid;
  });
  const entries=lights.map(light=>{
    const marker=ownedLight(light);
    if(!marker.lastApplied||light.locked)throw Error('A locked or unverified light needs individual GM review.');
    const actual=lightState(light);
    return {id:light.id,emitter:marker.emitterId,actual,prior:plain(marker.lastApplied),
      source:plain(light.toObject?.(true)??light._source??light)};
  }).sort((a,b)=>a.id.localeCompare(b.id));
  const preview={sceneUuid:currentScene.uuid,tokenUuid:current.uuid,itemUuid:item.uuid,binding:plain(binding),entries};
  if(expected===null)return preview;
  assertSceneWriter();
  if(automationEnabled())throw Error('Pause lighting movement tracking before removing stranded lights.');
  if(!same(preview,expected))throw Error('STALE_STATE: selection or light changed. Preview again.');
  const ids=entries.map(e=>e.id);
  if(ids.length)await currentScene.deleteEmbeddedDocuments('AmbientLight',ids);
  if(collection(currentScene).some(l=>ids.includes(l.id)))throw Error('CLEANUP_READBACK_UNCERTAIN');
  return {removed:ids.length};
}
// PF2e retrieves party members by deleting the individual TokenDocuments.
function orphanPreview(scene,deleted=null){
  const lights=[],blocked=[];
  const prefix=scene.uuid+'.Token.';
  const removedState=deleted?.state;
  for(const light of collection(scene)){
    const raw=light.flags?.[LIGHT_ID]?.bladeEmitter;
    if(raw?.sceneUuid!==scene.uuid||typeof raw.tokenUuid!=='string'||!raw.tokenUuid.startsWith(prefix))continue;
    if(deleted&&raw.tokenUuid!==deleted.uuid)continue;
    const tokenId=raw.tokenUuid.slice(prefix.length);
    if(!/^[\w-]{1,128}$/.test(tokenId)||scene.tokens.get(tokenId))continue;
    const marker=ownedLight(light);
    try{
      if(!marker||!marker.bindingId||!/^[\w-]{1,128}$/.test(marker.weaponId)||typeof marker.actorUuid!=='string'||
          !marker.actorUuid||typeof marker.itemUuid!=='string'||!marker.itemUuid.endsWith('.Item.'+marker.weaponId)||
          (!removedState&&marker.itemUuid!==marker.actorUuid+'.Item.'+marker.weaponId&&
            !(marker.actorUuid.startsWith(raw.tokenUuid+'.Actor.')&&marker.itemUuid===raw.tokenUuid+'.Item.'+marker.weaponId))||
          !validRevision(marker.intentRevision))throw Error('Incomplete Kyber light identity');
      if(light.locked||light._source?.locked)throw Error('Locked light');
      if(removedState){
        const binding=removedState.weapons[marker.weaponId];
        if(binding?.bindingId!==marker.bindingId||binding.actorUuid!==marker.actorUuid||binding.itemUuid!==marker.itemUuid)
          throw Error('Light binding differs from the removed token');
      }
      assertManagedLightUnchanged(light);
      lights.push({id:light.id,marker:plain(marker),state:lightState(light),
        source:plain(light.toObject?.(true)??light._source??light)});
    }catch(error){blocked.push({id:light.id,reason:error.message});}
  }
  lights.sort((a,b)=>a.id.localeCompare(b.id));
  return {status:'preview',lights,ids:lights.map(x=>x.id),blocked};
}
async function removeOrphanLights(scene,preview){
  if(preview.ids.length)await scene.deleteEmbeddedDocuments('AmbientLight',preview.ids);
  if(collection(scene).some(light=>preview.ids.includes(light.id)))throw Error('CLEANUP_READBACK_UNCERTAIN');
  return {status:'verified',removed:preview.ids.length};
}
export async function sweepOrphanBladeLights(scene,{dryRun=true,expected=null}={}) {
  if(!game.user?.isGM)throw Error('PERMISSION_DENIED: GM only');
  const live=game.scenes?.get(scene.id);
  if(!live||live.uuid!==scene.uuid)throw Error('TARGET_UNRESOLVED: select the scene again');
  const preview=orphanPreview(live);
  if(dryRun)return preview;
  assertSceneWriter();
  if(automationEnabled())throw Error('Pause automatic lighting before orphan cleanup');
  if(!expected||!same(expected,preview.lights))throw Error('STALE_STATE: orphan cleanup preview changed');
  const owners=[...new Set(preview.lights.map(light=>light.marker.tokenUuid))];
  return queueTokenLighting(owners,()=>{
    assertSceneWriter();
    if(automationEnabled())throw Error('Pause automatic lighting before orphan cleanup');
    if(game.scenes.get(live.id)!==live||!same(expected,orphanPreview(live).lights))
      throw Error('STALE_STATE: scene or lights changed while waiting');
    return removeOrphanLights(live,preview);
  });
}
function removedTokenLighting(token){
  if(!token?.parent||!isAutomationGM()||!automationEnabled())return;
  const parent=token.parent,tokenId=token.id;
  let deleted;
  try { deleted={uuid:token.uuid,state:readIgnition(token)}; }
  catch(error){console.warn('KyberUI token removal needs GM light review:',error);return;}
  return queueTokenLighting([deleted.uuid],async()=>{
    if(parent.tokens.get(tokenId)===token)await new Promise(resolve=>setTimeout(resolve,0));
    const scene=game.scenes?.get(parent.id);
    if(scene!==parent||scene.tokens.get(tokenId)||!isAutomationGM()||!automationEnabled())return;
    const preview=orphanPreview(scene,deleted);
    if(preview.blocked.length)console.warn('KyberUI retained lights for GM review:',preview.blocked);
    return removeOrphanLights(scene,preview);
  },{deleted:true}).catch(error=>console.warn('KyberUI token removal needs GM light review:',error));
}
// RC53: say plainly why gather paused and what the GM can do about it.
export function gatherWarning(error) {
  const message = String(error?.message ?? error ?? '');
  if (message.startsWith('AUTHORITY_CONFLICT'))
    return 'KyberUI paused Party gather: another GM is connected, so KyberUI cannot safely turn off blades. Ask other GMs to log out, or extinguish the blades first, then gather again.';
  if (message.startsWith('PERMISSION_DENIED')) return 'KyberUI paused Party gather: only a GM can turn off blades during gather.';
  return 'KyberUI paused Party gather. ' + message;
}
// PF2e's native Party HUD uses a single button for both gather and release.
// Capture the click on the HUD root so PF2e can build or replace its button.
function registerPartyGather() {
  const hudListeners = new WeakMap();
  const gathering = new WeakSet();
  const forwarding = new WeakSet();
  function members(scene, party) {
    return [...new Set(party.actor.members.flatMap(actor => actor.getActiveTokens(true, true)))]
      .filter(token => scene.tokens.get(token.id) === token);
  }
  function lightsForMember(scene, token) {
    return collection(scene).filter(light => {
      const marker = light.flags?.[LIGHT_ID]?.bladeEmitter;
      return marker?.tokenUuid === token.uuid;
    });
  }
  function hasLitBlade(scene, token) {
    return Object.values(readIgnition(token).weapons).some(binding => binding.desiredState === 'on') ||
      lightsForMember(scene, token).length > 0;
  }
  function assertPlacement(scene, token) {
    assertSceneWriter();
    if (globalThis.canvas?.scene !== scene || scene.tokens.get(token.id) !== token)
      throw Error('The scene or token changed. Open the Party HUD again.');
  }
  function verifiedMemberLights(scene, token, ignition) {
    const lights = lightsForMember(scene, token);
    for (const light of lights) {
      const marker = ownedLight(light), binding = ignition.weapons[marker?.weaponId];
      if (!marker || marker.sceneUuid !== scene.uuid || !binding ||
          marker.bindingId !== binding.bindingId || marker.actorUuid !== binding.actorUuid ||
          marker.itemUuid !== binding.itemUuid || light.locked || light._source?.locked)
        throw Error('A blade light is locked or its binding needs GM review.');
      assertManagedLightUnchanged(light);
    }
    return lights;
  }
  async function extinguish(scene, token) {
    await queueTokenLighting([token.uuid], async () => {
      assertPlacement(scene, token);
      let ignition = readIgnition(token);
      verifiedMemberLights(scene, token, ignition);
      for (const [weaponId, binding] of Object.entries(ignition.weapons)) {
        if (binding.desiredState !== 'on') continue;
        assertPlacement(scene, token);
        const proposal = proposedIgnition(token, weaponId, false);
        await setTokenIgnition(scene.id, token.id, weaponId, false, {expected: ignition});
        ignition = proposal.after;
      }
      assertPlacement(scene, token);
      if (!same(readIgnition(token), ignition)) throw Error('Blade state changed during gather.');
      const lights = verifiedMemberLights(scene, token, ignition);
      if (lights.length) await scene.deleteEmbeddedDocuments('AmbientLight', lights.map(light => light.id));
      if (hasLitBlade(scene, token)) throw Error('A member still has an active blade light.');
    });
  }
  Hooks.on('renderTokenHUD', (app, html, data) => {
    const root = html?.addEventListener ? html : html?.[0];
    if (!root?.addEventListener) return;
    const previous = hudListeners.get(root);
    if (previous) root.removeEventListener('click', previous, true);
    const party = app?.object?.document ?? globalThis.canvas?.scene?.tokens?.get(data?._id);
    if (!party?.actor?.isOfType?.('party')) return;
    async function onClick(event) {
      const button = event.target?.closest?.('button.clown-car');
      if (!button || button.disabled || forwarding.has(button) || !game.user?.isGM) return;
      const scene = party.parent;
      if (!scene || globalThis.canvas?.scene !== scene || scene.tokens.get(party.id) !== party) return;
      if (gathering.has(party)) {
        event.stopImmediatePropagation();
        return;
      }
      try {
        const roster = members(scene, party);
        const lit = roster.filter(token => hasLitBlade(scene, token));
        if (!lit.length) return;
        // Keep PF2e's own click handler, membership, movement and animation.
        // Forward once, after every intended weapon and emitter reads back off.
        event.stopImmediatePropagation();
        gathering.add(party);
        for (const token of lit) await extinguish(scene, token);
        assertPlacement(scene, party);
        const current = members(scene, party);
        if (current.length !== roster.length || !current.every(t => roster.includes(t) && !hasLitBlade(scene, t)))
          throw Error('Party members or ignition changed during gather.');
        forwarding.add(button);
        try { button.click(); } finally { forwarding.delete(button); }
      } catch (error) {
        event.stopImmediatePropagation();
        globalThis.ui?.notifications?.warn(gatherWarning(error));
      } finally {
        gathering.delete(party);
      }
    }
    hudListeners.set(root, onClick);
    root.addEventListener('click', onClick, true);
  });
}

export function registerBladeLighting() {
  registerPartyGather();
  Hooks.once('init',()=>{
    game.settings.register(LIGHT_ID,'bladeLightingDefaults',{name:'Kyber blade lighting defaults (feet)',scope:'world',config:false,type:Object,default:plain(DEFAULT_LIGHT)});
    game.settings.register(LIGHT_ID,'bladeLightingQaAutomation',{name:'Follow Kyber blade movement',scope:'world',config:false,type:Boolean,default:true});
  });
  const queued=new Map();
  const guarded=(scene,token)=>{
    if(!game.user?.isGM||!automationEnabled()||!isAutomationGM()||!scene||!token)return;
    const key=`${scene.uuid}/${token.uuid}`;
    const entry=queued.get(key);
    if(entry){entry.pending=true;return;}
    const state={pending:false};queued.set(key,state);
    void(async()=>{
      try{
        do{
          state.pending=false;
          // Resolve again after a movement, avoiding captured geometry or an
          // old on-state. Stop on ANY uncertain/failed write, never auto-retry.
          const liveScene=game.scenes?.get(scene.id);
          const current=liveScene?.tokens?.get(token.id);
          if(!current||!automationEnabled()||!isAutomationGM())return;
          try{
            const result=await reconcileTokenLights(liveScene,current);
            if(result.status!=='verified')return;
          }catch(error){
            if(!(state.pending&&String(error.message).startsWith('STALE_STATE:')))throw error;
          }
        }while(state.pending);
      }catch(error){
        console.warn('Kyber lighting requires a fresh GM preview/reconciliation:',error);
      }finally{queued.delete(key);}
    })();
  };
  // Document-only relocations and resizes do not always have a moveToken
  // event. Coalesce by placed document and use only committed coordinates.
  const moves=new WeakMap();
  Hooks.on('updateToken',(token,changes={})=>{
    const positional=['x','y'].filter(k=>Object.hasOwn(changes,k));
    if(!positional.length){guarded(token.parent,token);return;}
    if(!isAutomationGM()||!automationEnabled())return;
    const ticket={};moves.set(token,ticket);
    setTimeout(()=>{
      if(moves.get(token)!==ticket)return;
      const scene=game.scenes?.get(token.parent?.id),current=scene?.tokens?.get(token.id);
      if(!current)return;
      if(current.movement?.finished){followMovement(current,current.movement);return;}
      const actual=tokenSourcePosition(current);
      if(positional.every(k=>actual[k]===changes[k]))guarded(scene,current);
    },0);
  });
  function followMovement(token,movement){
    if(!isAutomationGM()||!automationEnabled())return;
    const ticket={};moves.set(token,ticket);
    void(async()=>{
      const completed=await movement?.finished;
      if(moves.get(token)!==ticket)return;
      const scene=game.scenes?.get(token.parent?.id),current=scene?.tokens?.get(token.id);
      if(!current)return;
      // A stopped move can commit an intermediate square. Always read its
      // current document. Never move the light to an uncommitted destination.
      const dest=movement?.destination;
      if(completed!==false&&dest&&Number.isFinite(dest.x)&&Number.isFinite(dest.y)){
        const actual=tokenSourcePosition(current);
        if(actual.x!==dest.x||actual.y!==dest.y)return;
      }
      guarded(scene,current);
    })().catch(error=>console.warn('Kyber lighting movement requires review:',error));
  }
  Hooks.on('moveToken',followMovement);
  Hooks.on('createToken',token=>guarded(token.parent,token));
  Hooks.on('deleteToken',removedTokenLighting);
  Hooks.on('updateItem',item=>{if(item?.type!=='weapon')return;
    if(!isAutomationGM()||!automationEnabled())return;
    for(const scene of game.scenes?.contents??game.scenes?.values?.()??game.scenes??[])
      for(const token of scene.tokens?.contents??scene.tokens?.values?.()??scene.tokens??[])
      if(token.actor?.items?.get(item.id)?.uuid===item.uuid && token.flags?.[LIGHT_ID]?.bladeIgnition?.weapons?.[item.id])guarded(scene,token);
  });
  Hooks.on('deleteItem',item=>{if(!isAutomationGM()||!automationEnabled())return;
    for(const scene of game.scenes?.contents??game.scenes?.values?.()??game.scenes??[])
      for(const token of scene.tokens?.contents??scene.tokens?.values?.()??scene.tokens??[])
      if(token.actor?.id===item.parent?.id)guarded(scene,token);
  });
  Hooks.on('canvasReady',()=>{if(canvas?.scene)for(const token of canvas.scene.tokens?.contents??canvas.scene.tokens?.values?.()??canvas.scene.tokens??[])guarded(canvas.scene,token);});
  Hooks.on('updateSetting',setting=>{
    if(!String(setting.key??'').startsWith(`${LIGHT_ID}.bladeLighting`))return;
    if(isAutomationGM()&&automationEnabled())for(const scene of game.scenes?.contents??game.scenes?.values?.()??game.scenes??[])
      for(const token of scene.tokens?.contents??scene.tokens?.values?.()??scene.tokens??[])guarded(scene,token);
  });
  Hooks.once('ready',()=>{
    if(!isAutomationGM()||!automationEnabled())return;
    for(const scene of game.scenes?.contents??game.scenes?.values?.()??game.scenes??[])
      for(const token of scene.tokens?.contents??scene.tokens?.values?.()??scene.tokens??[])guarded(scene,token);
    // Never sweep orphans automatically on module startup.
  });
}
