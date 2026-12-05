/** Optional PF2e HUD actions-sidebar integration. No imports/patches to PF2e HUD. */
import {isKyberWeapon,isLightingEligible,effectiveAppearance,readIgnition} from './kyber-lighting.mjs';
import {conduitHudContext} from './kyber-conduit.mjs';
import {openBladeLighting} from './kyber-lighting-gui.mjs';
import {invokeBladeFromUI,selectedToken} from './kyber-actions.mjs';
import {openBladeColors} from './kyber-blade-colors.mjs';
const values=c=>[...(c?.contents??c?.values?.()??c??[])];
const active=()=>game.modules?.get('pf2e-hud')?.active===true;
// The HUD preserves its own DOM between token flag writes. MutationObserver
// only notices DOM changes, not persisted ignition or token selection changes.
const openHudApps=new Set();
let refreshQueued=false;
function refreshOpenHudBlades(){
 for(const app of [...openHudApps]){
   if(!isPf2eHudActions(app))continue;
   const root=app.element instanceof HTMLElement?app.element:(app.element?.[0]??null);
   if(root?.isConnected)injectKyberPf2eHudActions(app,root);
 }
}
/** Coalesce Foundry document events; always re-read current token ignition. */
export function requestPf2eHudBladeRefresh(){
 if(refreshQueued)return;
 refreshQueued=true;
 const run=()=>{refreshQueued=false;refreshOpenHudBlades();};
 if(typeof queueMicrotask==='function')queueMicrotask(run);
 else Promise.resolve().then(run);
}
/** Exact identity: this is PF2e HUD's "actions" sidebar, not the native token HUD. */
export function isPf2eHudActions(app){
  const actor=app?.actor??app?.parent?.actor;
  return !!(active()&&app?.name==='actions'&&actor?.type==='character'&&
    (app.constructor?.name==='ActionsSidebarPF2eHUD'||app.element?.classList?.contains?.('pf2e-hud-element')));
}
function hudActor(app){return app?.actor??app?.parent?.actor??null;}
function currentIgnition(actor,item){
 try{const token=selectedToken({actorUuid:actor.uuid,weaponId:item.id});
   return readIgnition(token).weapons[item.id]?.desiredState==='on';}
 catch{return false;}
}
/** PF2e HUD 2.57.0 builds its strike rows from actor.system.actions and uses
 * strike.damage({getFormula:true}). We do not patch those native calculations.
 * Only annotate the exact Powerful Fist row; Basic Unarmed must stay unmodified.
 */
export function injectConduitHudFist(app,root) {
  if(!isPf2eHudActions(app)||!root?.querySelectorAll)return 0;
  const actor=hudActor(app);
  const rows=[...root.querySelectorAll('.item.attack[data-item-id][data-index]')];
  const previous=rows.flatMap(row=>[...(row.querySelectorAll?.('[data-kyber-hud-conduit]')??[])]);
  let context=null;
  if(game.user?.isGM||actor?.isOwner)try {context=conduitHudContext(actor);}catch{}
  const matches=context?rows.filter(row=>row.dataset?.itemId===context.weaponId):[];
  const slot=matches.length===1?matches[0].querySelector?.('.variants.controls'):null;
  if(!slot || !context){for(const old of previous)old.remove();return 0;}
  const item=actor.items?.get(context.itemId);
  // Combat eligibility and damage stay native; players do not need a duplicate Force-die badge.
  const desired=[];
  let token=null;
  try {token=selectedToken({actorUuid:actor.uuid,weaponId:item?.id});}catch{}
  if(item){
    if(token&&isLightingEligible(item)){
      let on=false;try{on=readIgnition(token).weapons[item.id]?.desiredState==='on';}catch{}
      desired.push({kind:'ignition',label:on?'Extinguish':'Ignite',
        callback:()=>invokeBladeFromUI(actor,item.id)});
    }
    desired.push({kind:'colors',label:'Colors',callback:()=>openBladeColors({actorUuid:actor.uuid,
      sceneId:token?.parent?.id??null,tokenId:token?.id??null,weaponId:item.id})});
    if(game.user?.isGM)desired.push({kind:'settings',label:'Lighting',callback:()=>openBladeLighting({
      actorUuid:actor.uuid,sceneId:token?.parent?.id??null,tokenId:token?.id??null,weaponId:item.id})});
  }
  const valid=new Map(desired.map(x=>[x.kind,x]));
  for(const prior of previous){
    const entry=valid.get(prior.dataset?.kyberHudConduitKind);
    if(prior.parentElement!==slot || prior.dataset?.kyberHudConduitItem!==context.itemId || !entry ||
        prior.textContent!==entry.label)prior.remove();
  }
  const retained=[...(slot.querySelectorAll?.('[data-kyber-hud-conduit]')??[])];
  for(const entry of desired){
    if(retained.some(node=>node.dataset?.kyberHudConduitKind===entry.kind &&
      node.dataset?.kyberHudConduitItem===context.itemId && node.textContent===entry.label))continue;
    const button=document.createElement('div');
    button.className='variant auxiliary kyber-pf2e-hud-conduit';
    button.dataset.kyberHudConduit='true';
    button.dataset.kyberHudConduitKind=entry.kind;
    button.dataset.kyberHudConduitItem=context.itemId;
    button.textContent=entry.label;
    button.setAttribute('aria-label',entry.label);
    button.setAttribute('role','button');button.setAttribute('tabindex','0');
    // PF2e HUD themes may override .variant cursor rules, so set the interactive
    // cursor on the actual hit target as well as in our scoped stylesheet.
    button.style.cursor='pointer';
    const activate=event=>{
        event.preventDefault();event.stopPropagation();event.stopImmediatePropagation?.();
        if(hudActor(app)?.uuid!==actor.uuid)return;
        try {const now=conduitHudContext(hudActor(app));
          if(!now||now.itemId!==context.itemId||now.weaponId!==context.weaponId)throw Error('Conduit changed; reopen HUD');
          Promise.resolve(entry.callback()).catch(error=>ui.notifications.error(`KyberUI: ${error?.message??String(error)}`));
        } catch(error){ui.notifications.error(`KyberUI: ${error?.message??String(error)}`);}
      };
      button.addEventListener('click',activate);
      button.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();activate(e);}});
    slot.appendChild(button);
  }
  return 1;
}

export function injectKyberPf2eHudActions(app,root){
 if(!isPf2eHudActions(app)||!root?.querySelectorAll)return 0;
 const actor=hudActor(app);
 if(!actor||( !game.user?.isGM&&!actor.isOwner))return 0;
 const rows=[...root.querySelectorAll('.item.attack[data-item-id][data-index]')];
 let installed=0;
 const seen=new Set();
 for(const row of rows){
   const id=row.dataset?.itemId;
   if(!id||seen.has(id))continue;
   const item=actor.items?.get(id);
   if(!isKyberWeapon(item))continue;
   seen.add(id);
   const slot=row.querySelector?.('.variants.controls');
   if(!slot)continue;
   const on=currentIgnition(actor,item);
   let configured=false,hasBladeConfig=false;
   try{configured=isLightingEligible(item);hasBladeConfig=effectiveAppearance(item)!==null;}catch{}
   if(!hasBladeConfig&&!game.user?.isGM)continue;
   const actions=[...(configured||on?[on?'extinguish':'ignite']:[]),
     ...(hasBladeConfig||game.user?.isGM?['colors']:[])];
   // On a reused HUD root, discard previous module buttons only for this exact row.
   const existing=[...(row.querySelectorAll?.('[data-kyber-hud-blade]')??[])];
   for(const el of existing)if(!actions.includes(el.dataset.kyberHudBlade))el.remove();
   for(const kind of actions){
     const already=existing.find(x=>x.dataset.kyberHudBlade===kind);
     if(already)continue;
     // PF2e HUD's native auxiliary is div.variant.auxiliary; clone its shape,
     // never its data-action or the plugin's private click handlers.
     const original=slot.querySelector?.('.variant.auxiliary');
     const button=original?.cloneNode?.(false)??document.createElement('div');
     button.className='variant auxiliary kyber-pf2e-hud-blade';
     button.removeAttribute?.('data-action');
     button.removeAttribute?.('data-auxiliary-action-index');
     button.dataset.kyberHudBlade=kind;
     button.dataset.kyberHudBladeItem=id;
     button.setAttribute('role','button');button.setAttribute('tabindex','0');
     button.setAttribute('aria-label',`${kind==='colors'?'Choose colors for':kind==='ignite'?'Ignite':'Extinguish'} ${item.name}`);
     const span=document.createElement('span');span.textContent=kind==='colors'?'Colors':kind==='ignite'?'Ignite':'Extinguish';
     button.appendChild(span);
     if(kind==='ignite'){
       const glyph=document.createElement('span');glyph.className='action-glyph';glyph.textContent='◆';button.appendChild(glyph);
     }
     const activate=event=>{
       event.preventDefault();event.stopPropagation();event.stopImmediatePropagation?.();
       const live=app.parent?.actor?.items?.get(id);
       if(!isKyberWeapon(live))return ui.notifications.error('Kyber weapon is no longer available');
       if(kind==='colors'){
         let token=null;try{token=selectedToken({actorUuid:actor.uuid,weaponId:id});}catch{}
         openBladeColors({actorUuid:token?.actor?.uuid??actor.uuid,sceneId:token?.parent?.id??null,
           tokenId:token?.id??null,weaponId:id});
       }else{
         void invokeBladeFromUI(actor,id)
           .catch(error=>ui.notifications.error(`Kyber UI: ${error?.message??String(error)}`))
           .finally(requestPf2eHudBladeRefresh);
       }
     };
     button.addEventListener('click',activate);
     button.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();activate(event);}});
     // Keep the same native auxiliary order after a state transition: the
     // Ignite/Extinguish control precedes Colors, without disturbing the
     // unmodified PF2e controls or moving existing nodes on every render.
     const colorButton=slot.querySelector?.('[data-kyber-hud-blade="colors"]');
     if(kind!=='colors'&&colorButton)slot.insertBefore(button,colorButton);
     else slot.appendChild(button);
     installed++;
   }
 }
 installed+=injectConduitHudFist(app,root);
 return installed;
}
export function registerPf2eHudBladeIntegration(){
 const observers=new WeakMap();
 Hooks.on('renderApplicationV2',(app,html)=>{
   if(!isPf2eHudActions(app))return;
   openHudApps.add(app);
   const pending=html instanceof HTMLElement?html:(html?.[0]??null);
   if(pending)injectKyberPf2eHudActions(app,pending);
   const install=()=>{
     const root=app.element instanceof HTMLElement?app.element:(app.element?.[0]??null);
     if(!root?.isConnected)return;
     observers.get(app)?.disconnect();
     injectKyberPf2eHudActions(app,root);
     if(typeof MutationObserver==='function'){
       const observer=new MutationObserver(()=>injectKyberPf2eHudActions(app,root));
       observer.observe(root,{childList:true,subtree:true});observers.set(app,observer);
     }
   };
   if(typeof requestAnimationFrame==='function')requestAnimationFrame(install);
   else install();
 });
 // These are document/selection events, not DOM events; the HUD otherwise
 // keeps stale Ignite/Extinguish labels after macros, sheet actions or a click.
 Hooks.on('updateToken',requestPf2eHudBladeRefresh);
 Hooks.on('controlToken',requestPf2eHudBladeRefresh);
 Hooks.on('updateItem',requestPf2eHudBladeRefresh);
 Hooks.on('createItem',requestPf2eHudBladeRefresh);
 Hooks.on('deleteItem',requestPf2eHudBladeRefresh);
 Hooks.on('canvasReady',requestPf2eHudBladeRefresh);
 Hooks.on('closeApplicationV2',app=>{
   observers.get(app)?.disconnect();observers.delete(app);openHudApps.delete(app);
 });
}

