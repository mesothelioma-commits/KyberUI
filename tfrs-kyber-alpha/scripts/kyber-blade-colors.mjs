/** Player-controlled Kyber blade colors. GM lighting distance/enablement stays elsewhere. */
import {isLightingSource,effectiveAppearance,setBladeColors,mayEditBladeColors} from './kyber-lighting.mjs';
import {KyberApplication} from './kyber-app.mjs';
import {esc,entries,confirmDialog} from './kyber-ui-helpers.mjs';
const canSee=a=>a&&(game.user?.isGM===true||a.isOwner===true);

export class BladeColorsPanel extends KyberApplication {
  static DEFAULT_OPTIONS={id:'kyber-blade-colors',window:{title:'Blade Colors',icon:'fa-solid fa-palette'},position:{width:405}};
  constructor(...args){super(...args);this.actorUuid='';this.sceneId='';this.tokenId='';this.weaponId='';this.message='';this.error='';this.expected=null;}
  context(){
    const scene=this.sceneId?game.scenes?.get(this.sceneId):globalThis.canvas?.scene;
    const tokens=entries(scene?.tokens).filter(t=>t?.actor&&canSee(t.actor)&&
      (!this.actorUuid||t.actor.uuid===this.actorUuid||t.actor.id===this.actorUuid));
    const candidates=entries(game.actors).filter(canSee);
    const match=candidates.find(a=>a.uuid===this.actorUuid||a.id===this.actorUuid);
    const token=tokens.find(t=>t.id===this.tokenId)??null;
    const assigned=game.user?.character;
    const baseActor=this.actorUuid?match:candidates.find(a=>a.id===assigned?.id)??candidates[0];
    const actor=this.tokenId?token?.actor:baseActor;
    const weapons=entries(actor?.items).filter(item=>isLightingSource(item)&&mayEditBladeColors(actor,item));
    const weapon=this.weaponId?weapons.find(w=>w.id===this.weaponId):weapons[0];
    return {scene,tokens,token,actor,weapons,weapon};
  }
  html(){
    const {actor,token,weapon,weapons}=this.context();
    this.weaponId=weapon?.id??this.weaponId;
    this.displayedItem=weapon?.uuid??null;
    let appearance=null,blocked=null;
    try{appearance=weapon?effectiveAppearance(weapon):null;}
    catch(error){blocked=error.message;}
    this.expected=appearance;
    const colors=appearance?.emitters??[];
    return `<form class="tfrs-form kyber-blade-colors"><header class="tfrs-head"><h2>Blade Colors</h2>
      <p>Pick the light color for a blade or Conduit Handwraps. Light distances are set by the GM.</p></header>
      <section class="tfrs-section"><p><strong>Character:</strong> ${esc(actor?.name??'No character selected')}${token?` — token: ${esc(token.name)}`:''}</p>
      <label>Blade or Conduit Handwraps <select name="weapon">${weapons.map(w=>`<option value="${esc(w.id)}" ${w.id===this.weaponId?'selected':''}>${esc(w.name)}</option>`).join('')}</select></label>
      ${blocked?`<p role="alert">${esc(blocked)}. Ask your GM to review this weapon's lighting data.</p>`:''}
      ${!appearance?.enabled?'<p role="status">You can save colors now. Your GM still needs to turn on lighting for this weapon before it lights up a token.</p>':''}
      <label>Primary blade color <input type="color" name="primary" value="${esc(colors[0]?.color??'#FFFFFF')}"></label>
      <label><input type="checkbox" name="dual" ${colors.length===2?'checked':''}> Use two blade colors</label>
      <label>Secondary blade color <input type="color" name="secondary" value="${esc(colors[1]?.color??'#FFFFFF')}"></label>
      <button type="button" data-act="save-colors" ${!weapon||blocked?'disabled':''}>Save blade colors</button>
      <p>Igniting or extinguishing a blade is separate, and applies to one token at a time.</p></section>
      ${this.message?`<p role="status">${esc(this.message)}</p>`:''}${this.error?`<p role="alert">${esc(this.error)}</p>`:''}</form>`;
  }
  activateListeners(html){
    html.find('[name="weapon"]').on('change',event=>{this.weaponId=event.currentTarget.value;this.message='';this.error='';void this.render();});
    html.find('[data-act="save-colors"]').on('click',async()=>{
      this.message='';this.error='';
      try{
        const {actor,token,scene,weapon}=this.context();
        if(!actor||!weapon||weapon.uuid!==this.displayedItem)throw Error('Select one of your actor-owned Kyber weapons');
        const colors=[String(html.find('[name="primary"]').val())];
        if(html.find('[name="dual"]').is(':checked'))colors.push(String(html.find('[name="secondary"]').val()));
        const expected=this.expected;
        if(!await confirmDialog({title:'Save blade colors?',content:`<p>Change only the blade color${colors.length===2?'s':''} for ${esc(weapon.name)} on ${esc(actor.name)}?</p><p>GM light distances and ignition will not change.</p>`}))return;
        const result=await setBladeColors({actorUuid:actor.uuid,sceneId:token?scene.id:null,
          tokenId:token?.id??null,weaponId:weapon.id,colors,expected});
        this.message=result.status==='unchanged'?'Blade colors already current.':
          result.enabled?'Blade colors saved.':
          'Blade colors saved. Ask your GM to enable blade lighting for this weapon.';
      }catch(error){this.error=error?.message??String(error);}
      await this.render();
    });
  }
}
export function openBladeColors({actorUuid=null,sceneId=null,tokenId=null,weaponId=null}={}) {
  return BladeColorsPanel.show(panel=>Object.assign(panel,{actorUuid:actorUuid??'',sceneId:sceneId??'',tokenId:tokenId??'',weaponId:weaponId??'',message:'',error:''}));
}
/** RC53: Blade Colors opens from the KyberUI panel, the Strike row and Kyber Actions; it no longer has its own Game Settings menu. */
export function registerBladeColorsUI(){}
