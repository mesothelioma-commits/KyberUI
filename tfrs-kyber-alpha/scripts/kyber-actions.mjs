/** Kyber player actions, independent of PF2e sheet titlebar and spellcasting.
 * One-action ignition is a GM-requested presentation/action-cost convention:
 * no undocumented PF2e action-budget mutation or unrelated effects.
 */
import {LIGHT_ID,isKyberWeapon,readIgnition,proposedIgnition,setTokenIgnition,reconcileTokenLights,
  lightingStatus,isAutomationGM,automationEnabled,isLightingEligible,isLightingSource,effectiveAppearance} from './kyber-lighting.mjs';
import {featureList,featureHooks,listText} from './features.mjs';
import {getForceState} from './force-state.mjs';
// Lazy access avoids bootstrapping sheet hooks when pure action helpers are imported.
const executeRefocus=async(actor,button)=>{const sheet=await import('./sheet-integration.mjs');return sheet.executeRefocus(actor,button);};
import {mountStrikeAction} from './kyber-strike-actions.mjs';
import {openBladeLighting} from './kyber-lighting-gui.mjs';
import {openBladeColors} from './kyber-blade-colors.mjs';
import {findStrikeRow} from './kyber-strike-actions.mjs';
import {KyberApplication} from './kyber-app.mjs';
import {esc,entries as values} from './kyber-ui-helpers.mjs';
const safeId=value=>typeof value==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(value);
function allowed(actor){return !!actor&&(game.user?.isGM===true||actor.isOwner===true);}
function worldActor(uuid){return values(game.actors).find(a=>a.uuid===uuid||a.id===uuid)??null;}
export function availableTokens({actorUuid=null,sceneId=null}={}){
 const scene=(sceneId&&game.scenes?.get(sceneId))??canvas?.scene;
 const tokens=values(scene?.tokens).filter(t=>t?.actor&&allowed(t.actor)&&
   (!actorUuid||t.actor.uuid===actorUuid||t.actor.id===actorUuid));
 return {scene,tokens};
}
/** Return the exact player-selected token; never guess among identical linked tokens. */
export function selectedToken({actorUuid=null,weaponId=null}={}){
 const selected=values(canvas?.tokens?.controlled).map(t=>t.document??t).filter(t=>t?.actor&&allowed(t.actor));
 const matches=selected.filter(t=>(!actorUuid||t.actor.uuid===actorUuid||t.actor.id===actorUuid)&&
   (!weaponId||!!t.actor.items?.get(weaponId)));
 if(matches.length!==1)throw Error('Select exactly one owned token with the requested weapon on the current Scene');
 return matches[0];
}
/** Explicit confirmed on/off. Token permission is checked again by lighting service. */
export async function useBlade({sceneId,tokenId,weaponId,desiredState,confirmed=false}={}){
 if(!confirmed)throw Error('CONFIRMATION_REQUIRED: review the target and weapon');
 if(!safeId(sceneId)||!safeId(tokenId)||!safeId(weaponId)||typeof desiredState!=='boolean')
   throw Error('Select an exact Scene, token, weapon and on/off operation');
 const scene=game.scenes?.get(sceneId),token=scene?.tokens?.get(tokenId),item=token?.actor?.items?.get(weaponId);
 if(!scene||!token||!isLightingSource(item)||!allowed(token.actor))throw Error('Token or owned Kyber weapon unavailable');
 if(desiredState&&!isLightingEligible(item))throw Error(`${item.name}: blade lighting is not enabled/configured. Ask the GM to open Blade Illumination, select this token and weapon, choose blade colors, and save the enabled configuration.`);
 const plan=proposedIgnition(token,weaponId,desiredState);
 const intent=await setTokenIgnition(scene.id,token.id,weaponId,desiredState,{expected:plan.before});
 let light=null,lightError=null;
 // A direct user-confirmed GM action may perform its own Scene reconciliation;
 // never imply that a non-GM can write AmbientLights or that GM session locks exist.
 if(game.user.isGM&&isAutomationGM()&&(!automationEnabled()||!plan.changed)){
   try{light=await reconcileTokenLights(scene,scene.tokens.get(token.id),{manual:true});}
   catch(error){lightError=error?.message??String(error);}
 }
 const latest=scene.tokens.get(token.id),status=lightingStatus(scene,latest,weaponId);
 if(game.user.isGM&&status.status==='blocked'&&status.reason)lightError??=status.reason;
 return {intent: intent.status, intentSaved:intent.intentSaved,desiredState,
   actionCost:desiredState&&plan.changed?1:0,lightingVerified:status.lightingVerified,
   lightingStatus:status.status??'off',lightError};
}
/** Token/weapon target and allowed actor are resolved at execution, never serialized in a privileged Macro payload. */
// Optional features may add actor-level macro kinds.
const extraKinds=()=>Object.assign({},...featureHooks('macroKinds'));
const macroKinds=()=>['ignite','extinguish','open',...Object.keys(extraKinds())];
export async function executeHotbar({kind,actorUuid,weaponId=null}={}){
 if(!macroKinds().includes(kind))throw Error('Unknown Kyber macro action');
 if(kind==='open')return openKyberActions({actorUuid});
 const extra=extraKinds()[kind];
 const token=selectedToken({actorUuid,weaponId:extra?null:weaponId});
 if(extra)return extra.run(token.actor);
 const desiredState=kind==='ignite';
 const item=token.actor.items?.get(weaponId);
 if(!isLightingSource(item))throw Error('Kyber weapon not found on selected token');
 if(desiredState&&!isLightingEligible(item))throw Error(`${item.name}: blade lighting is not enabled/configured. The GM must select this token and weapon under Blade Illumination, enable lighting, choose its color and save before Ignite can work.`);
 const result=await useBlade({sceneId:token.parent.id,tokenId:token.id,weaponId,
   desiredState,confirmed:true});
 if(result.lightError)ui.notifications.warn(`${item.name}: lighting could not be verified — ${result.lightError}`);
 else if(result.lightingVerified)ui.notifications.info(`${item.name}: ${desiredState?'blade ignited':'blade extinguished'}`);
 // Do not nag players when only intent was saved; GM diagnostics retain actual light status.
 if(desiredState&&result.lightingVerified&&game.user.isGM&&!automationEnabled())
   ui.notifications.warn('Blade light created. It will not follow the token until blade light tracking is turned on in Blade Lighting.');
 return result;
}
export function macroCommand({kind,actorUuid,weaponId=null}={}){
 if(!macroKinds().includes(kind)||typeof actorUuid!=='string'||!actorUuid)
   throw Error('Invalid macro target');
 if(['ignite','extinguish'].includes(kind)&&!safeId(weaponId))throw Error('Invalid macro weapon');
 const payload=JSON.stringify({kind,actorUuid,weaponId});
 return `(async()=>{try{const api=game.modules.get('tfrs-kyber-alpha')?.api?.kyberActions; if(!api)throw Error('Kyber UI actions unavailable');await api.executeHotbar(${payload});}catch(e){ui.notifications.error('Kyber UI: '+e.message);}})();`;
}
/** Creates only an opt-in native world Macro; no actor, item or world data is changed. */
export async function createHotbarMacro({kind,actorUuid,weaponId=null,actorName='',weaponName=''}={}){
 const actor=worldActor(actorUuid);
 if(!actor||!allowed(actor))throw Error('No permission to create an action for this actor');
 if(['ignite','extinguish'].includes(kind)&&!isLightingSource(actor.items?.get(weaponId)))
   throw Error('Selected actor does not own this Kyber weapon');
 const command=macroCommand({kind,actorUuid,weaponId});
 const extra=extraKinds()[kind];
 const name=extra?extra.name(actor,actorName):
   kind==='open'?`Kyber Actions (${actorName||actor.name})`:
   `Kyber: ${kind==='ignite'?'Ignite':'Extinguish'} ${weaponName||actor.items.get(weaponId).name}`;
 const result=await Macro.create({name,type:'script',scope:'global',command,
   img:'icons/magic/light/explosion-star-small-orange.webp',flags:{[LIGHT_ID]:{managedMacro:true,actionKind:kind,schemaVersion:1}}});
 if(!result?.id)throw Error('Macro creation did not return a saved document');
 return result;
}
export class KyberActionsPanel extends KyberApplication {
 static DEFAULT_OPTIONS={id:'kyber-player-actions',window:{title:'Kyber Actions',icon:'fa-solid fa-bolt'},position:{width:490}};
 constructor(...args){super(...args);this.sceneId=globalThis.canvas?.scene?.id??'';this.tokenId='';this.actorUuid='';this.message='';this.error='';}
 html(){
   const visible=globalThis.canvas?.scene;
   if(visible&&visible.id!==this.sceneId){
     this.sceneId=visible.id;
     const selected=globalThis.canvas?.tokens?.controlled??[];
     this.tokenId=selected.length===1?selected[0]?.document?.id??'':'';
   }
   const {scene,tokens}=availableTokens({actorUuid:this.actorUuid||null,sceneId:this.sceneId});
   const token=tokens.find(t=>t.id===this.tokenId)??tokens[0]??null;
   this.sceneId=scene?.id??'';this.tokenId=token?.id??'';
   const actor=token?.actor??worldActor(this.actorUuid);
   const weapons=values(actor?.items).filter(isLightingSource);
   const fp=actor?.type==='character'?getForceState(actor):null;
   return `<form class="tfrs-form kyber-player-actions"><header class="tfrs-head"><h2>Kyber Actions</h2>
     <p>Choose your token, then use its ${listText(['blades','Refocus',...featureHooks('actionsNoun')],'or')}.</p></header>
     <section class="tfrs-section"><label>Token <select name="token">${tokens.map(t=>`<option value="${esc(t.id)}" ${t.id===this.tokenId?'selected':''}>${esc(t.name)}</option>`).join('')}</select></label>
     ${!token?'<p>Select or place an owned token on the active Scene to ignite a blade.</p>':''}</section>
     <section class="tfrs-section"><h3>Kyber blades</h3>${weapons.length?weapons.map(w=>{
       const on=token?readIgnition(token).weapons[w.id]?.desiredState==='on':false;
       let configured=false;try{configured=isLightingEligible(w);}catch{}
       const canUse=on||configured;
       return `<div class="kyber-action-row"><span>${esc(w.name)} — ${on?'Ignition on':'Ignition off'}${!canUse?' (blade light not configured)':''}</span>
       ${canUse?`<button type="button" data-act="blade" data-item="${esc(w.id)}" ${!token?'disabled':''}>${on?'Extinguish':'Ignite (1 action)'}</button>`:''}
       <button type="button" data-act="blade-colors" data-item="${esc(w.id)}">Blade colors</button>
       ${canUse?`<button type="button" data-act="macro-ignite" data-item="${esc(w.id)}">Create Ignite macro</button>`:''}</div>`;
     }).join(''):'<p>No Kyber weapons on the selected character.</p>'}
     ${game.user.isGM?'<button type="button" data-act="configure-blade">Blade lighting settings (GM)</button>':''}</section>
     ${fp?`<section class="tfrs-section kyber-refocus-actions"><h3>Force Points: ${fp.current} / ${fp.max}</h3>
       <p>Refocus restores 1 FP after 10 uninterrupted minutes. It does not advance world time.</p>
       <button type="button" data-act="refocus" ${fp.current>=fp.max||!allowed(actor)?'disabled':''}>Refocus +1 FP (10 min)</button></section>`:''}
     ${featureList().map(f=>f.actionsPanelHtml?.(actor)??'').join('')}
     <p>Drag generated macros from the Foundry Macros directory to your hotbar. Select exactly one owned token before using them.</p>
     ${this.message?`<p role="status">${esc(this.message)}</p>`:''}${this.error?`<p role="alert">${esc(this.error)}</p>`:''}</form>`;
 }
 activateListeners(html){
   html.find('[name="token"]').on('change',e=>{this.tokenId=e.currentTarget.value;this.render()});
   html.find('[data-act]').on('click',async event=>{
     const kind=event.currentTarget.dataset.act,weaponId=event.currentTarget.dataset.item;
     const token=game.scenes?.get(this.sceneId)?.tokens?.get(this.tokenId);
     const actor=token?.actor??worldActor(this.actorUuid);
     this.error='';this.message='';
     try{
       if(kind==='blade'){
         if(globalThis.canvas?.scene?.id!==this.sceneId)throw Error('The scene changed. Select the token on the current scene and try again.');
         if(!token||!weaponId)throw Error('Select an owned token and weapon');
         const on=readIgnition(token).weapons[weaponId]?.desiredState==='on';
         const desiredState=!on;
         const result=await useBlade({sceneId:this.sceneId,tokenId:token.id,weaponId,desiredState,confirmed:true});
         this.message=result.lightError?`Lighting could not be verified: ${result.lightError}`:
           result.lightingVerified?(desiredState?'Blade ignited.':'Blade extinguished.'):
           (desiredState?'Ignition saved.':'Extinguishing saved.');
       }else if(kind==='blade-colors'){
         if(!actor||!allowed(actor))throw Error('An owned actor is required');
         openBladeColors({sceneId:token?.parent?.id??null,tokenId:token?.id??null,actorUuid:actor.uuid,weaponId});
         this.message='Blade colors opened in a separate window.';
       }else if(kind==='configure-blade'){
         if(!game.user.isGM)throw Error('GM only');
         game.modules.get(LIGHT_ID)?.api?.openBladeLighting?.({sceneId:this.sceneId,tokenId:this.tokenId});
         this.message='Blade lighting opened in a separate window.';
       }else if(kind==='refocus'){
         if(!actor||actor.type!=='character'||!allowed(actor))throw Error('Character ownership required');
         const result=await executeRefocus(actor);
         this.message=result?.status==='restored'?'Refocus restored 1 FP.':
           result?.status==='full'?'Force Points are already full.':
           result?.message??'Refocus unavailable.';
       }else if(kind==='macro-ignite'){
         if(!actor)throw Error('Choose a character');
         const result=await createHotbarMacro({kind:'ignite',actorUuid:actor.uuid,weaponId});
         this.message=`Macro created: ${result.name}. Drag it from the Macros directory onto the hotbar.`;
       }else{
         let handled;
         for(const handle of featureHooks('handleAction')){handled=await handle(kind,actor,{allowed});if(handled!==undefined)break;}
         if(handled===undefined)throw Error('Unknown Kyber action');
         this.message=handled;
       }
     }catch(error){this.error=error?.message??String(error);console.warn('Kyber Actions:',error);}
     await this.render();
   });
 }
}
export function openKyberActions({sceneId=null,tokenId=null,actorUuid=null}={}){
 const panel=KyberActionsPanel.existing()??new KyberActionsPanel();
 const scene=globalThis.canvas?.scene;
 const targetScene=scene?.id??sceneId;
 const selected=globalThis.canvas?.tokens?.controlled??[];
 const selectedId=selected.length===1?selected[0]?.document?.id:null;
 panel.tokenId=(sceneId===targetScene?tokenId:null)??selectedId??(panel.sceneId===targetScene?panel.tokenId:'');
 panel.sceneId=targetScene??'';
 if(actorUuid)panel.actorUuid=actorUuid; else if(tokenId)panel.actorUuid='';
 if(panel.rendered){panel.bringToTop?.();void panel.render();}else void panel.render({force:true});
 return panel;
}
const sheetWatchers=new WeakMap();
function safeBladeAppearance(item){
 try{return isLightingEligible(item);}catch{return false;}
}
/** Native Strike controls: duplicate the actual auxiliary-button structure, not its native behavior. */
export function makeKyberAuxiliaryButton(row,itemId,kind,label,listener){
 const native=row?.querySelector?.('.auxiliary-actions button[data-action="auxiliary-action"]');
 const button=native?.cloneNode?.(false)??document.createElement('button');
 button.type='button';
 // Never duplicate PF2e's auxiliary action indices or event dispatch semantics.
 button.removeAttribute?.('data-action');
 button.removeAttribute?.('data-auxiliary-action-index');
 button.removeAttribute?.('disabled');
 button.className='use-action kyber-strike-action';
 button.dataset.kyberStrikeItem=itemId;
 button.dataset.kyberStrikeActionId=kind==='colors'?'colors':'blade';
 button.dataset.kyberStrikeKind=kind;
 button.title=kind==='colors'?`Choose blade colors for ${label}`:
   `${kind==='extinguish'?'Extinguish':'Ignite (one action)'} ${label} on one selected token`;
 button.setAttribute('aria-label',button.title);
 button.replaceChildren?.();
 const caption=document.createElement('span');caption.textContent=kind==='colors'?'Colors':kind==='extinguish'?'Extinguish':'Ignite';
 button.appendChild(caption);
 if(kind==='ignite'){
   const glyph=document.createElement('span');glyph.className='action-glyph';glyph.textContent='◆';button.appendChild(glyph);
 }
 button.addEventListener('click',listener);
 return button;
}
/** Resolve exact placed-token context. Do not infer a target from a World Actor alone. */
export async function invokeBladeFromUI(actor,weaponId){
 const item=actor?.items?.get(weaponId);
 if(!isLightingSource(item)||!allowed(actor))throw Error('Owned Kyber weapon required');
 let token;
 try{token=selectedToken({actorUuid:actor.uuid,weaponId});}
 catch{return openKyberActions({actorUuid:actor.uuid});}
 const currentItem=token.actor?.items?.get(weaponId);
 if(!isLightingSource(currentItem))throw Error('Selected token no longer owns that weapon');
 const on=readIgnition(token).weapons[weaponId]?.desiredState==='on';
 if(!on&&!isLightingEligible(currentItem)){
   openBladeColors({sceneId:token.parent.id,tokenId:token.id,actorUuid:token.actor.uuid,weaponId});
   throw Error('Blade colors can be selected, but the GM must enable lighting before Ignite');
 }
 const desiredState=!on,label=on?'Extinguish':'Ignite';
 const result=await useBlade({sceneId:token.parent.id,tokenId:token.id,weaponId,desiredState,confirmed:true});
 if(result.lightError)ui.notifications.warn(`${currentItem.name}: lighting could not be verified — ${result.lightError}`);
 else if(result.lightingVerified)ui.notifications.info(`${currentItem.name}: ${desiredState?'blade ignited':'blade extinguished'}`);
 // No routine player-facing reconciliation warning; this result never claims unverified light success.
 return result;
}
/** Native Strike auxiliary controls for the corresponding exact actor-owned weapon. */
export function injectKyberStrikeControls(actor,root){
 if(!allowed(actor)||!root?.querySelector)return 0;
 const tab=root.querySelector('.tab[data-tab="actions"],section[data-tab="actions"],[data-panel="actions"]');
 if(!tab)return 0;
 tab.querySelectorAll('.kyber-sheet-actions').forEach(node=>node.remove());
 let count=0;
 for(const item of values(actor.items).filter(isKyberWeapon)){
   const enabled=safeBladeAppearance(item);
   let hasBladeConfig=false;try{hasBladeConfig=effectiveAppearance(item)!==null;}catch{}
   if(!hasBladeConfig&&!game.user?.isGM)continue;
   const row=findStrikeRow(tab,item.id,{actions:actor.system?.actions??null});
   if(!row)continue;
   let on=false;
   try{const token=selectedToken({actorUuid:actor.uuid,weaponId:item.id});on=readIgnition(token).weapons[item.id]?.desiredState==='on';}
   catch{}
   const actions=[];
   if(enabled||on)actions.push(on?'extinguish':'ignite');
   if(hasBladeConfig||game.user?.isGM)actions.push('colors');
   for(const kind of actions){
     const button=makeKyberAuxiliaryButton(row,item.id,kind,item.name,event=>{
       event.preventDefault();event.stopPropagation();
       if(kind==='colors'){
         let token=null;try{token=selectedToken({actorUuid:actor.uuid,weaponId:item.id});}catch{}
         openBladeColors({actorUuid:token?.actor?.uuid??actor.uuid,sceneId:token?.parent?.id??null,
           tokenId:token?.id??null,weaponId:item.id});
         return;
       }
       void invokeBladeFromUI(actor,item.id).then(()=>injectKyberStrikeControls(actor,root))
         .catch(error=>ui.notifications.error(`Kyber UI: ${error?.message??String(error)}`));
     });
     if(mountStrikeAction(tab,item.id,button,{actions:actor.system?.actions??null}))count++;
   }
 }
 // Optional features add their own Actions tab regions.
 for(const mount of featureHooks('mountActionsTab'))mount(tab,actor,{openKyberActions});
 // Independent Force recovery: guaranteed access from Actions even when the
 // native Spellcasting entry's markup is missing in a PF2e sheet variant.
 let refocusRegion=tab.querySelector('.kyber-refocus-inline');
 const fp=getForceState(actor);
 const fpStatus=JSON.stringify({current:fp.current,max:fp.max,owner:allowed(actor)});
 if(!refocusRegion){
   refocusRegion=document.createElement('section');
   refocusRegion.className='kyber-refocus-inline';
   tab.appendChild(refocusRegion);
 }
 if(refocusRegion.dataset.kyberFpState!==fpStatus){
   refocusRegion.dataset.kyberFpState=fpStatus;
   refocusRegion.replaceChildren();
   const caption=document.createElement('span');
   caption.textContent=`Force Points ${fp.current}/${fp.max}`;
   refocusRegion.appendChild(caption);
   const refocus=document.createElement('button');refocus.type='button';
   refocus.textContent='Refocus +1 FP (10 min)';
   refocus.title='Restore 1 Force Point after 10 uninterrupted minutes of Refocus';
   refocus.disabled=!allowed(actor)||fp.current>=fp.max;
   refocus.addEventListener('click',event=>{
     event.preventDefault();event.stopPropagation();
     void executeRefocus(actor,refocus).then(()=>injectKyberStrikeControls(actor,root));
   });
   refocusRegion.appendChild(refocus);
 }
 return count;
}
export function registerKyberActionsUI(){
 game.settings.registerMenu(LIGHT_ID,'kyberPlayerActions',{name:'Kyber Actions',label:'Open Kyber Actions',
   hint:`Player access to ${listText(['Kyber blades',...featureHooks('actionsNounPlural')])}`,icon:'fas fa-bolt',type:KyberActionsPanel,restricted:false});
 Hooks.on('renderActorSheet',(app,html)=>{
   const actor=app.actor??app.document;
   if(actor?.type!=='character'||!allowed(actor))return;
   const pending=html instanceof HTMLElement?html:(html?.[0]??null);
   const mounted=app.element instanceof HTMLElement?app.element:(app.element?.[0]??null);
   sheetWatchers.get(app)?.disconnect();
   // The pending V14 markup may not yet be mounted when this hook fires.
   // Install there first and once more after Foundry replaces the sheet part.
   if(pending instanceof HTMLElement)injectKyberStrikeControls(actor,pending);
   if(mounted instanceof HTMLElement)injectKyberStrikeControls(actor,mounted);
   const attach=()=>{
     const root=app.element instanceof HTMLElement?app.element:(app.element?.[0]??null);
     if(!(root instanceof HTMLElement)||!root.isConnected)return;
     sheetWatchers.get(app)?.disconnect();
     const inject=()=>{if(root.isConnected)injectKyberStrikeControls(actor,root);};
     inject();
     const observer=new MutationObserver(inject);
     observer.observe(root,{childList:true,subtree:true});sheetWatchers.set(app,observer);
   };
   if(typeof requestAnimationFrame==='function')requestAnimationFrame(attach);
   else attach();
 });
 Hooks.on('closeActorSheet',app=>{sheetWatchers.get(app)?.disconnect();sheetWatchers.delete(app);});
}
