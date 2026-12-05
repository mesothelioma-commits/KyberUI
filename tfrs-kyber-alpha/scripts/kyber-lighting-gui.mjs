import {openKyberActions,useBlade} from './kyber-actions.mjs';
import {featureHooks,listText} from './features.mjs';
/** Explicit token/weapon blade control. Lighting is cosmetic, never a PF2e buff. */
import {LIGHT_ID,isInherentBlade,effectiveAppearance,isKyberWeapon,isLightingSource,isLightingEligible,readIgnition,setTokenIgnition,
  setWeaponLighting,validateRadius,validateSaturation,defaultsFromGame,setWorldLightingDefaults,lightingStatus,
  reconcileTokenLights,recoverExtinguishedLights,cleanupManagedLights,sweepOrphanBladeLights,automationEnabled,isAutomationGM} from './kyber-lighting.mjs';
import {KyberApplication} from './kyber-app.mjs';
import {esc,opt,entries as items,confirmDialog} from './kyber-ui-helpers.mjs';
function numberInput(value,label){
  if(value==null||String(value).trim()===''||!Number.isFinite(Number(value)))throw Error(`Enter a number for ${label}.`);
  return Number(value);
}
function saturationSlider(name,percent){
  return `<label>Blade color saturation <input type="range" name="${name}" min="0" max="100" step="1" value="${percent}"><output data-for="${name}">${percent}%</output></label>`;
}
export class BladeLightingPanel extends KyberApplication {
  static DEFAULT_OPTIONS={id:'kyber-blade-lighting',window:{title:'Blade Lighting',icon:'fa-solid fa-lightbulb'},position:{width:570}};
  constructor(...args){super(...args);this.sceneId=globalThis.canvas?.scene?.id??'';this.tokenId=globalThis.canvas?.tokens?.controlled?.[0]?.document?.id??'';
    this.itemId='';this.actorUuid=null;this.message='';this.error='';this.appearanceAtRender=null;this.defaultsAtRender=null;}
  html(){
    if(!game.user?.isGM)return '<form><p>GM lighting administration only.</p></form>';
    const scene=game.scenes?.get(this.sceneId)??globalThis.canvas?.scene;
    this.sceneId=scene?.id??'';
    let tokens=items(scene?.tokens).filter(t=>!!t.actor&&(game.user.isGM||(t.actor.isOwner&&t.canUserModify?.(game.user,'update'))));
    if(this.actorUuid)tokens=tokens.filter(t=>t.actor?.uuid===this.actorUuid||t.actor?.id===this.actorUuid);
    const token=tokens.find(t=>t.id===this.tokenId)??tokens[0]??null;
    this.tokenId=token?.id??'';
    const weapons=items(token?.actor?.items).filter(isLightingSource);
    const weapon=weapons.find(w=>w.id===this.itemId)??weapons[0]??null;
    this.itemId=weapon?.id??'';
    let appearance=null,configError='';
    try {appearance=weapon?effectiveAppearance(weapon):null;}
    catch(error){configError=error?.message??String(error);}
    this.appearanceAtRender=appearance;
    this.targetAtRender={scene:scene?.uuid,token:token?.uuid,actor:token?.actor?.uuid,item:weapon?.uuid};
    const d=defaultsFromGame();this.defaultsAtRender=d;
    let active=false,ignitionError='';
    try{active=Boolean(token&&weapon&&readIgnition(token).weapons[weapon.id]?.desiredState==='on');}
    catch(error){ignitionError=error?.message??String(error);}
    const status=token&&weapon?lightingStatus(scene,token,weapon.id):{lightingVerified:false,status:'off'};
    const primary=appearance?.emitters[0]?.color??'#FFFFFF',secondary=appearance?.emitters[1]?.color??'#FFFFFF';
    const configured=!!appearance?.enabled;
    const blocked=Boolean(configError||ignitionError);
    const qa=automationEnabled();
    return `<form class="tfrs-form"><header class="tfrs-head"><h2>Blade Lighting</h2>
      <p>Blade light is ordinary Scene lighting: it works with vision, darkness and walls, and never adds a bonus or condition.</p></header>
      <section class="tfrs-section"><h3>Token and weapon</h3>
      <label>Scene <select name="scene">${items(game.scenes).filter(s=>game.user.isGM||s.id===globalThis.canvas?.scene?.id).map(s=>opt(s.id,s.name,this.sceneId)).join('')}</select></label>
      <label>Placed token <select name="token">${tokens.map(t=>opt(t.id,t.name,this.tokenId)).join('')}</select></label>
      <label>Blade or Conduit Handwraps <select name="item">${weapons.map(w=>opt(w.id,w.name,this.itemId)).join('')}</select></label>
      <p role="status">Blade: <strong>${ignitionError?'UNKNOWN':active?'ON':'OFF'}</strong>. Scene light: <strong>${esc(status.status??'off')}</strong>.
      ${status.reason?esc(status.reason):''}</p>
      ${status.status==='stranded'?'<button type="button" data-action="recover-weapon">Review stranded lights for this weapon</button>':''}
      ${blocked?`<p role="alert">This blade's lighting data needs review: ${esc(configError||ignitionError)}. Nothing was changed.</p>`:''}
      ${!configured?'<p>Lighting is off for this weapon. Save its colors below to turn it on.</p>':''}
      <button type="button" data-action="ignite" ${weapon&&(active||configured)&&!blocked?'':'disabled'}>${active?'Extinguish':'Ignite'} this weapon on this token</button>
      </section>
      ${game.user.isGM&&weapon?`<section class="tfrs-section"><h3>Weapon lighting overrides</h3>
      ${isInherentBlade(weapon)?'<p>This melee Kyber weapon has blade lighting.</p>':`<label><input type="checkbox" name="enabled" ${configured?'checked':''}> Enable blade illumination for this weapon</label>`}
      <label>Primary color <input type="color" name="color1" value="${esc(primary)}"></label>
      <label><input type="checkbox" name="dual" ${appearance?.emitters.length===2?'checked':''}> Use a second blade color</label>
      <label>Secondary color <input type="color" name="color2" value="${esc(secondary)}"></label>
      <label><input type="checkbox" name="override" ${appearance?.radiusOverride?'checked':''}> Override world radii</label>
      <label>Bright radius (feet) <input type="number" name="bright" min="0" max="1000" step="0.5" value="${appearance?.radiusOverride?.bright??d.bright}"></label>
      <label>Outer dim radius (feet) <input type="number" name="dim" min="0" max="1000" step="0.5" value="${appearance?.radiusOverride?.dim??d.dim}"></label>
      <label><input type="checkbox" name="overrideSaturation" ${appearance?.saturationOverride!=null?'checked':''}> Override world saturation</label>
      ${saturationSlider('weaponSaturation',appearance?.saturationOverride??d.saturation)}
      <button type="button" data-action="weapon-save" ${blocked?'disabled':''}>Review and save weapon lighting</button></section>`:''}
      ${game.user.isGM?`<section class="tfrs-section"><h3>World lighting defaults</h3>
      <label>Bright (feet) <input type="number" name="worldBright" min="0" max="1000" step="0.5" value="${d.bright}"></label>
      <label>Outer dim (feet) <input type="number" name="worldDim" min="0" max="1000" step="0.5" value="${d.dim}"></label>
      ${saturationSlider('worldSaturation',d.saturation)}
      <button type="button" data-action="defaults-save">Review and save defaults</button>
      <h3>Follow blade movement</h3>
      ${!isAutomationGM()?'<p role="alert">Another GM is connected. KyberUI changes Scene lights only while exactly one GM is logged in.</p>':''}<p role="status"><strong>Blade lights follow tokens: ${qa?'ON':'OFF — lights stay where they were last placed'}</strong>.</p><p>Pause this before maintenance or cleanup.</p>
      <button type="button" data-action="qa-switch">${qa?'Pause blade light tracking':'Turn on blade light tracking'}</button>
      <h3>Maintenance</h3>
      <button type="button" data-action="reconcile" ${token?'':'disabled'}>Check and fix this token's lights</button>
      <button type="button" data-action="orphan-preview">Review lights left by removed tokens</button>
      <button type="button" data-action="cleanup-preview">Review removal of all blade lights in this Scene</button>
      <p>Before disabling KyberUI, pause tracking and remove blade lights here. Disabling the module does not delete them.</p></section>`:''}
      ${this.message?`<p role="status">${esc(this.message)}</p>`:''}${this.error?`<p role="alert">${esc(this.error)}</p>`:''}</form>`;
  }
  activateListeners(html){const value=n=>html.find(`[name="${n}"]`).val();
    if(!game.user?.isGM)return;
    html.find('[name="bright"],[name="dim"]').on('input change',()=>html.find('[name="override"]').prop('checked',true));
    html.find('input[type="range"]').on('input change',event=>{
      const {name,value}=event.currentTarget;
      html.find(`output[data-for="${name}"]`).text(`${value}%`);
      if(name==='weaponSaturation')html.find('[name="overrideSaturation"]').prop('checked',true);
    });
    html.find('[name="scene"],[name="token"],[name="item"]').on('change',e=>{
      const name=e.currentTarget.name;
      if(name==='scene'){this.sceneId=value('scene');this.tokenId='';this.itemId='';this.actorUuid=null;}
      if(name==='token'){this.tokenId=value('token');this.itemId='';this.actorUuid=null;}
      if(name==='item')this.itemId=value('item');this.message='';this.error='';void this.render();
    });
    html.find('[data-action]').on('click',async e=>{
      const action=e.currentTarget.dataset.action,scene=game.scenes.get(this.sceneId),token=scene?.tokens?.get(this.tokenId),item=token?.actor?.items?.get(this.itemId);
      this.error='';this.message='';
      try{
        if(!game.user?.isGM)throw Error('GM lighting administration only');
        if(action==='ignite'){
          if(!scene||!token||!item)throw Error('Select a token and its Kyber weapon');
          const active=readIgnition(token).weapons[item.id]?.desiredState==='on';
          const desired=!active;
          const result=await useBlade({sceneId:scene.id,tokenId:token.id,weaponId:item.id,
            desiredState:desired,confirmed:true});
          this.message=result.lightError?`Lighting could not be verified: ${result.lightError}`:
            result.lightingVerified?`${item.name}: ${desired?'ignited':'extinguished'}; lighting verified.`:
            (desired?'Ignition saved.':'Extinguishing saved.');
        }else if(action==='weapon-save'){
          if(!game.user.isGM||!item||!token)throw Error('Select a GM-owned weapon');
          const target=this.targetAtRender;
          if(!target||item.uuid!==target.item||token.uuid!==target.token||token.actor.uuid!==target.actor||scene.uuid!==target.scene)throw Error('Lighting target changed. Reopen the panel.');
          const expected=this.appearanceAtRender;
          const world=this.defaultsAtRender;
          const emitters=[{id:'primary',color:String(value('color1'))}];
          if(html.find('[name="dual"]').is(':checked'))emitters.push({id:'secondary',color:String(value('color2'))});
          const radiusOverride=html.find('[name="override"]').is(':checked')?
            validateRadius({bright:numberInput(value('bright'),'bright radius'),dim:numberInput(value('dim'),'outer dim radius')}):null;
          const saturationOverride=html.find('[name="overrideSaturation"]').is(':checked')?
            validateSaturation(numberInput(value('weaponSaturation'),'weapon saturation')):null;
          const effective=radiusOverride??world;
          const config={saturationOverride,enabled:isInherentBlade(item)||html.find('[name="enabled"]').is(':checked'),emitters,radiusOverride};
          const confirmed=await confirmDialog({title:'Save this weapon\'s lighting?',
            content:`<p>Item: ${esc(item.name)} (${esc(token.actor.name)}). Current: ${esc((expected?.radiusOverride??world).bright)} / ${esc((expected?.radiusOverride??world).dim)} ft, ${expected?.saturationOverride??world.saturation}%. Proposed: <strong>${effective.bright} ft bright / ${effective.dim} ft outer dim</strong> (${radiusOverride?'weapon override':'world default'}), <strong>${saturationOverride??world.saturation}%</strong> (${saturationOverride===null?'world saturation':'weapon saturation'}). Enabled: ${expected?.enabled?'on':'off'} → ${config.enabled?'on':'off'}. Colors: ${esc(expected?.emitters.map(e=>e.color).join(', ')||'unset')} → ${esc(emitters.map(e=>e.color).join(', '))}.</p><p>Linked tokens share these settings; each token is still ignited separately.</p>`});
          if(!confirmed)return;
          const result=await setWeaponLighting(token.actor.id,item.id,config,{expected,sceneId:scene.id,tokenId:token.id,expectedItemUuid:target.item,expectedActorUuid:target.actor,expectedDefaults:world});
          this.message=result.status==='unchanged'?'Weapon lighting already current.':'Weapon lighting saved. Lit tokens update while blade light tracking is on.';
        }else if(action==='defaults-save'){
          const expected=this.defaultsAtRender;
          const radius=validateRadius({bright:numberInput(value('worldBright'),'world bright radius'),dim:numberInput(value('worldDim'),'world outer dim radius')});
          const d={...radius,saturation:validateSaturation(numberInput(value('worldSaturation'),'world saturation'))};
          if(!await confirmDialog({title:'Change world lighting defaults?',content:`<p>Bright / outer dim: ${expected.bright} / ${expected.dim} → ${d.bright} / ${d.dim} feet. Saturation: ${expected.saturation}% → ${d.saturation}%. Each change applies to weapons inheriting that setting.</p>`}))return;
          await setWorldLightingDefaults(d,{expected});this.message='World lighting defaults saved.';
        }else if(action==='qa-switch'){
          if(!game.user.isGM)throw Error('GM only');
          const next=!automationEnabled();
          if(next){if(!isAutomationGM())throw Error('Exactly one GM must be logged in to turn on blade light tracking');
            if(!await confirmDialog({title:'Turn on blade light tracking?',content:'<p>Blade lights will follow their tokens. Keep one GM browser tab open while it runs: KyberUI cannot yet coordinate two GM tabs or a GM handover.</p>'}))return;
          }
          if(!game.user?.isGM||(next&&!isAutomationGM()))throw Error('GM lighting authority changed; reopen the panel');
          if(automationEnabled()===next)throw Error('Tracking setting changed; review its current state');
          await game.settings.set(LIGHT_ID,'bladeLightingQaAutomation',next);
          if(automationEnabled()!==next)throw Error('The blade light tracking setting did not save');
          this.message=next?'Blade light tracking is on.':'Blade light tracking paused. Existing blade lights stay where they are.';
        }else if(action==='reconcile'){
          if(!scene||!token)throw Error('Select a token');
          const preview=await reconcileTokenLights(scene,token,{dryRun:true});
          if(!await confirmDialog({title:'Fix this token\'s blade lights?',content:`<p>Create ${preview.plan.create.length}, update ${preview.plan.update.length}, remove ${preview.plan.remove.length} blade light(s) for ${esc(token.name)}?</p>`}))return;
          const result=await reconcileTokenLights(scene,token,{manual:true,expectedPlan:preview.plan});
          this.message=`Blade lights checked: ${result.emitters??0} in place.`;
        }else if(action==='recover-weapon'){
          if(!token||!item)throw Error('Select the affected token and weapon');
          const preview=await recoverExtinguishedLights(scene,token,item.id);
          if(!preview.entries.length){this.message='No stranded lights were found.';}
          else {
            const rows=preview.entries.map(e=>{
              const changed=Object.entries({...e.actual,...e.actual.config}).filter(([k,v])=>k!=='config'&&v!==(e.prior.config?.[k]??e.prior[k]))
                .map(([k,v])=>`${esc(k)} ${esc(e.prior.config?.[k]??e.prior[k])} → ${esc(v)}`).join(', ');
              return `<li>${esc(e.emitter)} · ${esc(e.id)} at (${e.actual.x}, ${e.actual.y}), ${esc(e.actual.config.color)}. ${changed||'Matches saved values.'}</li>`;
            }).join('');
            const agreed=await confirmDialog({title:'Remove these stranded blade lights?',content:
              `<p>${esc(scene.name)} / ${esc(token.name)} / ${esc(item.name)} is extinguished. Remove these ${preview.entries.length} lights?</p><ul>${rows}</ul><p>Pause blade light tracking before confirming.</p>`});
            if(agreed){
              const result=await recoverExtinguishedLights(scene,token,item.id,{expected:preview});
              this.message=`Removed ${result.removed} stranded light(s) from this weapon.`;
            }
          }
        }else if(action==='orphan-preview'){
          if(!scene)throw Error('Select a scene');
          const preview=await sweepOrphanBladeLights(scene);
          const skipped=preview.blocked.map(x=>`${x.id} (${x.reason})`).join(', ');
          this.message=skipped?`Left for individual review: ${skipped}.`:'';
          if(!preview.lights.length){this.message=`No verified lights from removed tokens to delete. ${this.message}`.trim();}
          else {
            const rows=preview.lights.map(({id,marker,state})=>
              `<li>${esc(id)} · ${esc(marker.tokenUuid)} · ${esc(marker.emitterId)} · ${esc(state.config.color)} at (${state.x}, ${state.y})</li>`).join('');
            if(await confirmDialog({title:'Remove lights from missing tokens?',content:
              `<p>Remove these ${preview.ids.length} Kyber light(s) from ${esc(scene.name)}?</p><ul>${rows}</ul>`+
              (skipped?`<p>Left for individual review: ${esc(skipped)}</p>`:'')+
              '<p>Pause blade light tracking before confirming.</p>'})){
              const result=await sweepOrphanBladeLights(scene,{dryRun:false,expected:preview.lights});
              this.message=`Removed ${result.removed} verified light(s). ${this.message}`.trim();
            }
          }
        }else if(action==='cleanup-preview'){
          if(!scene||!game.user.isGM)throw Error('Select a Scene as GM');
          const preview=await cleanupManagedLights(scene,{dryRun:true});
          if(!preview.lights.length){this.message='There are no blade lights to remove in this Scene.';}
          else if(await confirmDialog({title:'Remove all blade lights from this Scene?',
            content:`<p>Remove ${preview.lights.length} KyberUI blade light(s) from ${esc(scene.name)}? Pause blade light tracking first. Other lights and each token\'s on/off state are not changed.</p>`})){
            const result=await cleanupManagedLights(scene,{dryRun:false,expected:preview.lights});
            this.message=`Removed ${result.removed} blade light(s).`;
          }
        }
      }catch(error){this.error=error?.message??String(error);console.warn('Kyber blade lighting:',error);}
      await this.render();
    });
  }
}
export function openBladeLighting({sceneId=null,tokenId=null,actorUuid=null,weaponId=null}={}){
  if(!game.user?.isGM)throw Error('GM lighting administration only');
  return BladeLightingPanel.show(panel=>{
    panel.sceneId=sceneId??globalThis.canvas?.scene?.id??'';
    panel.tokenId=tokenId??globalThis.canvas?.tokens?.controlled?.[0]?.document?.id??'';
    panel.itemId=weaponId??'';
    panel.actorUuid=actorUuid;
    panel.error='';panel.message='';
  });
}
/**
 * V14 TokenHUD may expose its target as a TokenDocument or as a canvas Token.
 * Use both the pending render HTML and a post-render readback insertion; never
 * fall back to mutating the actor or another token if identity is unclear.
 */
/** V14 TokenHUD can supply a placeable in .object, a document in
 * .document, or only a selected token while the HUD is being constructed.
 * Do not invent a target from arbitrary Actor names.
 */
export function bladeHudDocument(hud){
 const candidates=[hud?.object?.document,hud?.document,hud?.object,
   hud?.token?.document,hud?.token,globalThis.canvas?.hud?.token?.object?.document,
   globalThis.canvas?.hud?.token?.object];
 for(const candidate of candidates){
   const doc=candidate?.document?.actor?candidate.document:candidate;
   if(doc?.actor&&doc?.id&&doc?.parent&&
      (doc.documentName==='Token'||doc.parent?.documentName==='Scene'||doc.parent?.tokens))return doc;
 }
 // Some V14 HUD render callbacks run before .object is populated. Exactly one
 // controlled token is a safe fallback only for the actual active TokenHUD.
 if(hud!==globalThis.canvas?.hud?.token)return null;
 const selected=globalThis.canvas?.tokens?.controlled??[];
 return selected.length===1?selected[0]?.document??null:null;
}
export function isTokenHudApplication(app){
 const Type=globalThis.foundry?.applications?.hud?.TokenHUD;
 const name=app?.constructor?.name??'';
 return (typeof Type==='function'&&app instanceof Type)||
    app===globalThis.canvas?.hud?.token||app===globalThis.ui?.hud?.token||
    /^TokenHUD(?:V2)?$/.test(name);
}
export function injectBladeHud(hud,pendingElement=null){
 if(!isTokenHudApplication(hud))return false;
 const doc=bladeHudDocument(hud);
 const candidates=[pendingElement?.[0],pendingElement,hud?.element?.[0],hud?.element];
 // An unmounted pending fragment may be replaced by V14 after render. Prefer
 // the real connected application element if one exists, otherwise pending HTML.
 const root=candidates.find(x=>x?.isConnected&&typeof x.querySelector==='function'&&typeof x.appendChild==='function')??
   candidates.find(x=>x&&typeof x.querySelector==='function'&&typeof x.appendChild==='function');
 if(!root||!doc?.actor||!items(doc.actor.items).some(isKyberWeapon))return false;
 if(!game.user?.isGM&&!doc.actor.isOwner)return false;
 // Prefer the pending element over the stale mounted element. Bounded
 // post-render followups install again if Foundry replaces the HTML part.
 if(root.querySelector('[data-kyber-hud-actions]'))return true;
 {
   const button=document.createElement('button');button.type='button';
   button.className='control-icon kyber-hud-action';button.dataset.kyberHudActions='1';
   button.title=`Kyber Actions — ${listText(['lightsaber ignition',...featureHooks('actionsNoun')])}`;
   button.setAttribute('aria-label','Open Kyber Actions for selected token');
   const icon=document.createElement('i');icon.className='fa-solid fa-bolt';icon.setAttribute('aria-hidden','true');
   button.appendChild(icon);
   button.addEventListener('click',event=>{
     event.preventDefault();event.stopPropagation();
     // Re-resolve the current selected token. A stale HUD button cannot open a
     // different actor after a token switch.
     const current=bladeHudDocument(hud);
     if(!current||current.uuid!==doc.uuid){
       ui.notifications?.warn('Token selection changed; reopen Kyber Actions');return;
     }
     openKyberActions({sceneId:current.parent?.id,tokenId:current.id});
   });
   const column=root.querySelector('.col.right, .column.right, [data-side="right"], .right-column, .hud-controls')??
     root.querySelector('.col.left, .column.left, .left-column')??
     root.querySelector('.control-icon')?.parentElement;
   if(column?.appendChild)column.appendChild(button);
   else {
     const rail=document.createElement('div');rail.className='col right kyber-hud-rail';
     rail.appendChild(button);root.appendChild(rail);
   }
 }
 return true;
}
/** Render can replace a HUD part after hooks run: perform bounded followups. */
function injectHudAfterRender(app){
 if(typeof requestAnimationFrame!=='function')return;
 requestAnimationFrame(()=>{
   if(!isTokenHudApplication(app))return;
   injectBladeHud(app,app.element);
   requestAnimationFrame(()=>{if(isTokenHudApplication(app))injectBladeHud(app,app.element);});
 });
}
/** The original Token HUD injection is intentionally retired (RC36).
 * PF2e HUD's optional Actions sidebar uses a separate supported adapter.
 * RC53: GM lighting opens from the KyberUI panel (Weapons & Lighting tab) and
 * Kyber Actions. It no longer has its own Game Settings menu.
 */
export function registerBladeLightingUI(){}
