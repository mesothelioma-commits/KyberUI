/** KyberUI Conduit controls for PF2e V14 Item sheets.
 * Render one compact action in the native window header. Never prepend toolbar
 * buttons to .window-content or any PF2e tab, grid, or weapon-rune form.
 * Only explicit user interaction runs world/Item/Scene writes.
 */
import {ID, SETTING, FLAG, isHandwrap, isConduitLightingCarrier, registerRule, bindingFor, resolveConduitDocument} from './kyber-conduit.mjs';
import {inspectConduit, describePlan, previewConduit, commitConduit, previewOrphan, forgetOrphan} from './kyber-conduit-config.mjs';
import {readIgnition} from './kyber-lighting.mjs';

async function confirmPlan(plan) {
  const dialog=globalThis.foundry?.applications?.api?.DialogV2;
  if (!dialog?.confirm) throw Error('Exact preview unavailable. Configuration stopped.');
  const preview=document.createElement('pre');
  preview.textContent=JSON.stringify(await describePlan(plan),null,2);
  return (await dialog.confirm({
    window:{title:'KyberUI — Kyber Conduit Handwraps'},
    content:'<p>Confirm this change only for a linked, nonsecret player character: every client can read binding identities. Keep a single GM session open while saving, with no one else editing this character.</p>'+
      '<div style="max-height:50vh;overflow:auto">'+preview.outerHTML+'</div>',
    yes:{label:'Approve this exact change'},defaultYes:false
  }))===true;
}

function exactToken(item) {
  const selected=globalThis.canvas?.tokens?.controlled??[];
  const matches=[...selected].map(t=>t.document??t).filter(t=>
    t?.actor?.uuid===item.parent?.uuid && t.actor.items?.get(item.id)?.uuid===item.uuid &&
    (game.user?.isGM || t.actor.isOwner));
  return matches.length===1?matches[0]:null;
}

/** This may be called on the pending or mounted V14 markup. No Item field is touched. */
export function mountConduitHeaderAction(app,html) {
  const item=app.document??app.item;
  const root=html?.[0]??html;
  if (!root?.querySelector) return false;
  // RC41's content insertion is invalid on tab-aware PF2e sheets. If an older
  // app reuses markup, remove only our previous toolbar, never native content.
  root.querySelectorAll?.('.kyber-conduit-tools').forEach(node=>node.remove());
  const gm=game.user?.isGM===true;
  let binding=null;
  try {if(item?.documentName==='Item'&&item.parent?.type==='character')binding=bindingFor(item.parent);}catch{}
  const orphan=gm&&item?.documentName==='Actor'&&item.type==='character'&&
    bindingFor(item)&&!resolveConduitDocument(bindingFor(item).itemUuid);
  const carrier=!orphan&&item?.documentName==='Item'&&item.parent?.type==='character'&&
    (isHandwrap(item)||!!item.flags?.[ID]?.[FLAG]||binding?.itemUuid===item.uuid);
  if(!orphan&&!carrier)return false;
  const active=carrier&&isConduitLightingCarrier(item);
  const canLight=active&&(gm||item.parent?.isOwner===true);
  if(!gm&&!canLight)return false;
  const header=root.matches?.('.window-header')?root:root.querySelector('.window-header');
  if(!header)return false;
  // Exact UUID anchor prevents another Item sheet or unrelated window from
  // inheriting this action. A single header action remains available on all tabs.
  const identity=item.uuid;
  for(const old of header.querySelectorAll?.('[data-kyber-conduit-header]')??[]){
    if(old.dataset.kyberConduitHeader!==identity)old.remove();
  }
  if(header.querySelector?.('[data-kyber-conduit-header]'))return true;
  const trigger=document.createElement('button');
  trigger.type='button';
  trigger.className='kyber-conduit-header-action';
  trigger.dataset.kyberConduitHeader=identity;
  trigger.textContent='Kyber';
  trigger.title='KyberUI Conduit: ignition, colors, lighting and setup';
  trigger.setAttribute('aria-label','Open KyberUI Conduit controls');
  // Built-in PF2e layout can override ordinary stylesheet rules. This button
  // has constrained inline sizing, never full-width block-button semantics.
  const style=trigger.style;
  for(const [key,value] of Object.entries({display:'inline-flex','align-items':'center',
      'justify-content':'center',flex:'0 0 auto',width:'auto','min-width':'0',
      height:'1.5rem',margin:'0 .2rem',padding:'0 .35rem','font-size':'.7rem',
      'line-height':'1','white-space':'nowrap'}))style?.setProperty?.(key,value,'important');
  let busy=false;
  trigger.addEventListener('click',async event=>{
    event.preventDefault();event.stopPropagation();
    if(busy)return;
    busy=true;trigger.disabled=true;
    try {await showConduitMenu(app,item,{gm,orphan,carrier,canLight});}
    catch(error){ui.notifications.error(error?.message??String(error));}
    finally{busy=false;trigger.disabled=false;}
  });
  const close=header.querySelector('[data-action="close"],.close,[aria-label="Close"]');
  if(close)header.insertBefore(trigger,close);else header.appendChild(trigger);
  return true;
}

async function showConduitMenu(app,item,{gm,orphan,carrier,canLight}) {
  // No authorization is cached across the dialog. Re-read the stored Item,
  // active binding and exact selected Token before each operation.
  if(item?.documentName==='Item' && item.parent?.items?.get(item.id)!==item)
    throw Error('Conduit Item changed; reopen its sheet');
  const active=carrier&&isConduitLightingCarrier(item);
  const liveCanLight=active&&(game.user?.isGM||item.parent?.isOwner===true);
  const token=liveCanLight?exactToken(item):null;
  let lit=false;
  try{lit=!!token&&readIgnition(token).weapons[item.id]?.desiredState==='on';}catch{}
  const hasState=carrier&&(!!item.flags?.[ID]?.[FLAG]||bindingFor(item.parent)?.itemUuid===item.uuid);
  const options=[];
  if(liveCanLight) {
    if(token)options.push({action:'ignition',label:lit?'Extinguish':'Ignite'});
    options.push({action:'colors',label:'Blade colors'});
    if(game.user?.isGM)options.push({action:'lighting',label:'Lighting settings'});
  }
  if(game.user?.isGM)options.push({action:'configure',label:orphan?'Review missing conduit':hasState?'Remove conduit':'Enable conduit'});
  if(!options.length)throw Error('No available Conduit action for this Item');
  const dialog=globalThis.foundry?.applications?.api?.DialogV2;
  if(!dialog?.wait)throw Error('KyberUI controls are unavailable in this Foundry version');
  const selection=await dialog.wait({
    window:{title:'KyberUI — Conduit controls'},
    content:'<p>Actions apply to the exact handwrap Item; ignition applies only to the selected owned token. Conduit Resonance is independent of ignition.</p>',
    buttons:[...options.map(({action,label})=>({action,label,callback:()=>action})),
      {action:'close',label:'Close',default:true,callback:()=>null}],rejectClose:false
  });
  if(!options.some(option=>option.action===selection))return;
  if(selection==='configure'){
    if(!game.user?.isGM)throw Error('GM only');
    const plan=orphan?previewOrphan(item.uuid):previewConduit(item.uuid,!hasState);
    if(!await confirmPlan(plan))return;
    if(orphan){await forgetOrphan(plan,true);ui.notifications.info('Missing conduit binding removed and verified.');}
    else{const result=await commitConduit(plan,true);ui.notifications.info(plan.action+' — '+result);}
    app.render(false);
  } else if(selection==='ignition') {
    if(!exactToken(item))throw Error('Select exactly one owned token carrying these handwraps');
    const {invokeBladeFromUI}=await import('./kyber-actions.mjs');
    await invokeBladeFromUI(item.parent,item.id);
  } else if(selection==='colors') {
    const selected=exactToken(item);
    const {openBladeColors}=await import('./kyber-blade-colors.mjs');
    openBladeColors({actorUuid:item.parent.uuid,sceneId:selected?.parent?.id??null,
      tokenId:selected?.id??null,weaponId:item.id});
  } else if(selection==='lighting') {
    if(!game.user?.isGM)throw Error('GM only');
    const selected=exactToken(item);
    const {openBladeLighting}=await import('./kyber-lighting-gui.mjs');
    openBladeLighting({actorUuid:item.parent.uuid,sceneId:selected?.parent?.id??null,
      tokenId:selected?.id??null,weaponId:item.id});
  }
}

export function registerConduitUI() {
  Hooks.once('init',()=>{
    game.settings.register(ID,SETTING,{scope:'world',config:false,type:Object,default:{},name:'GM conduit bindings'});
    if(!registerRule())console.warn('KyberUI: native conduit rule unavailable or key occupied.');
  });
  const render=(app,html)=>{
    // Immediately mount for already-visible header, then re-evaluate the actual
    // V14 mounted app after PF2e replaces its tab content during a rune change.
    mountConduitHeaderAction(app,html);
    if(typeof requestAnimationFrame==='function')requestAnimationFrame(()=>{
      const mounted=app.element instanceof HTMLElement?app.element:(app.element?.[0]??null);
      if(mounted)mountConduitHeaderAction(app,mounted);
    });
  };
  Hooks.on('renderItemSheet',render);
  Hooks.on('renderActorSheet',render);
  Hooks.on('renderApplicationV2',render);
}
