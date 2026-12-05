import {propertyRuneOptions,selectedPropertyRunes} from './kyber-rune-picker.mjs';
import {listWeaponSources,getWeapon,kyberCandidate,summarizeWeapon,createWorldWeapon,assignWeapon,previewActorWeaponConversion,convertActorWeapon,previewLastWeaponUndo,previewPropertyRuneEdit,managePropertyRunes,undoLastWeaponEdit} from './kyber-workshop.mjs';
import {KyberApplication} from './kyber-app.mjs';
import {esc,opt} from './kyber-ui-helpers.mjs';
const opts=(xs,selected)=>xs.map(x=>opt(x.id,x.name,selected)).join('');
function operationText(result){
 if(!result||typeof result!=='object')return String(result??'');
 const labels={
  'converted-in-place':'Weapon converted to Kyber',
  'already-kyber':'Weapon is already converted',
  'edited':'Weapon property runes updated',
  'already-current':'No rune changes required',
  'undone':'Last Workshop edit undone',
  'created':'World Kyber weapon created',
  'assigned':'Kyber weapon assigned',
  'already-present':'An equivalent managed weapon already exists'
 };
 return `${labels[result.status]??'Workshop operation completed'}${result.name?` — ${result.name}`:''}${result.verified?' (readback verified)':''}${result.syncWarning?` — Warning: ${result.syncWarning}`:''}`;
}
export class Workshop extends KyberApplication{
 static DEFAULT_OPTIONS={id:'tfrs-kyber-workshop',window:{title:'Kyber Weapon Workshop',icon:'fa-solid fa-hammer'},position:{width:680,height:740}};
 constructor(...args){super(...args);this.results=[];this.choice='';this.preview=null;this.outcome=null;this.q='';this.actorId='';this.convertId='';this.runeNames='';this.runeSelectionTarget=null;this.runePreview=null;this.conversionPreview=null;this.undoPreview=null;this.errorMessage=null;}
 html(){const chars=game.actors.contents.filter(a=>a.type==='character').sort((a,b)=>a.name.localeCompare(b.name));const actor=game.actors.get(this.actorId)||chars[0];this.actorId=actor?.id??'';
 const current=actor?.items.filter(i=>i.type==='weapon').map(w=>({id:w.id,name:w.name}))??[];
 if(!current.some(item=>item.id===this.convertId))this.convertId=current[0]?.id??'';
 const selectedWeapon=actor?.items.get(this.convertId);
 const targetKey=`${actor?.id??''}:${this.convertId}`;
 if(this.runeSelectionTarget!==targetKey){
  this.runeNames=(selectedWeapon?.system?.runes?.property??[]).join(',');
  this.runeSelectionTarget=targetKey;
 }
 const runeValues=this.runeNames.split(',').map(s=>s.trim()).filter(Boolean);
 const native=globalThis.CONFIG?.PF2E?.runes?.weapon?.property;
 const choices=propertyRuneOptions(native, label=>globalThis.game?.i18n?.localize?.(label)??label);
 const catalogIds=new Set(choices.map(x=>x.id));
 for(const id of runeValues)if(!catalogIds.has(id))choices.push({id,label:`Unknown native rune: ${id} (review PF2e)`});
 const potency=Number(selectedWeapon?.system?.runes?.potency??0);
 const slotCount=Math.min(4,Math.max(Number.isInteger(potency)?potency:0,runeValues.length));
 const runeSelectors=Array.from({length:slotCount},(_,index)=>`<div class="form-group"><label>Property rune slot ${index+1}</label><select name="runeSlot" aria-label="Property rune slot ${index+1}"><option value="">No rune</option>${opts(choices,runeValues[index]??'')}</select></div>`).join('');
 return `<form class="tfrs-form"><header class="tfrs-head"><h2>Kyber Weapon Workshop</h2><p>Every change shows a preview first.</p></header>
 <section class="tfrs-section"><h3>1. Find a PF2e weapon</h3><div class="form-group"><label>Search name</label><input name="query" value="${esc(this.q)}" placeholder="rapier, sword, staff..."></div><button type="button" data-act="search">Search weapons</button>
 <div class="form-group"><label>Source weapon</label><select name="source"><option value="">Choose a result</option>${this.results.map(r=>`<option value="${esc(r.uuid)}" ${this.choice===r.uuid?'selected':''}>${esc(r.name)} — ${esc(r.where)}</option>`).join('')}</select></div>
 <div class="form-group"><label>Custom weapon name</label><input name="customName" value="${esc(this.customName??'')}"></div>
 <div class="form-group"><label>Inventory icon path (optional)</label><input name="iconPath" value="${esc(this.iconPath??'')}"></div><button type="button" data-act="preview">Preview proposed weapon</button>
 ${this.preview?`<h4>Change preview</h4><p>Source: ${esc(this.preview.before.name)} → Proposed: ${esc(this.preview.after.name)}</p><p>Traits: ${esc(this.preview.before.traits.join(', '))} → ${esc(this.preview.after.traits.join(', '))}</p><p>Base damage and runes are copied from the PF2e source; no bonus runes granted.</p>`:''}</section>
 <section class="tfrs-section"><h3>2. Create or assign</h3><div class="form-group"><label>Target character</label><select name="actor">${opts(chars.map(a=>({id:a.id,name:a.name})),this.actorId)}</select></div>
 <div class="tfrs-buttons"><button type="button" data-act="create" ${this.preview?'':'disabled'}>Create in World Items</button><button type="button" data-act="assign" ${this.preview?'':'disabled'}>Assign new copy to character</button></div>
 <h3>3. Convert existing character weapon in place</h3><p>Preserves item ID, original runes, name, and existing traits; adds Kyber and melee Finesse only.</p><select name="existing">${opts(current,this.convertId)}</select><button type="button" data-act="convert-preview">Preview weapon conversion</button>
 ${this.conversionPreview?`<div class="tfrs-section" role="status"><h4>Conversion preview — no changes made</h4>
 <p>Target: ${esc(actor?.name)} / ${esc(current.find(x=>x.id===this.convertId)?.name??'Unknown weapon')} (${esc(this.conversionPreview.target.id)}). Scope: selected actor-owned weapon only.</p>
 <p>Traits: ${esc(this.conversionPreview.before.traits.join(', ')||'none')} → ${esc(this.conversionPreview.after.traits.join(', '))}</p>
 <p>Managed conversion flag: ${this.conversionPreview.before.managedFlags.workshopConverted===true?'yes':'no'} → ${this.conversionPreview.after.managedFlags.workshopConverted===true?'yes':'no'}.</p>
 <p>Preserves name, icon, runes, existing traits and unrelated PF2e fields. A verified Workshop undo will be recorded if changes are required.</p>
 <button type="button" data-act="convert-confirm">Confirm conversion of selected weapon</button></div>`:''}
 <h3>4. Property runes and reversible edits</h3><p>Select existing PF2e property runes. Native potency determines available property-rune slots; all choices are validated before applying. Undo refuses conflicting edits. Fundamental runes and ARP settings are unchanged.</p>${runeSelectors||'<p>No property-rune slots are available for this weapon at its current potency.</p>'}<button type="button" data-act="rune-preview">Preview rune changes</button><button type="button" data-act="rune-apply" ${this.runePreview?'':'disabled'}>Apply previewed runes</button><button type="button" data-act="undo-preview">Preview last Workshop undo</button>
 ${this.undoPreview?`<div class="tfrs-section" role="status"><h4>Undo preview — no changes made</h4>
 <p>Target: ${esc(actor?.name)} / ${esc(current.find(x=>x.id===this.convertId)?.name??'Unknown weapon')}.</p>
 <p>Traits: ${esc(this.undoPreview.before.traits.join(', '))} → ${esc(this.undoPreview.after.traits.join(', '))}; property runes: ${esc(this.undoPreview.before.runes.property?.join(', ')??'none')} → ${esc(this.undoPreview.after.runes.property?.join(', ')??'none')}.</p>
 <p>Only the last verified Workshop edit will be reversed. Conflicting changes will block undo.</p>
 <button type="button" data-act="undo-confirm">Confirm undo</button></div>`:''}
 ${this.runePreview?`<p>Before: ${esc(this.runePreview.before.runes?.property?.join(', ')??'none')} → After: ${esc(this.runePreview.after.runes?.property?.join(', ')??'none')}. Confirm allowed capacity and rune availability.</p>`:''}
 ${this.outcome?`<p role="status"><strong>Last operation:</strong> ${esc(operationText(this.outcome))}</p>`:''}${this.errorMessage?`<p role="alert"><strong>Operation stopped:</strong> ${esc(this.errorMessage)}. Review the weapon state and preview again before retrying.</p>`:''}</section>
 <section class="tfrs-section"><h3>What the Workshop does not change</h3><p>Kyber proficiency and Resonance come from character updates on the World tab. Crystal-only bypass of resistances and immunities is not automated: apply it by hand.</p></section></form>`;
 }
 activateListeners(html){const get=n=>String(html.find(`[name="${n}"]`).val()??'');const syncFields=()=>{this.q=get('query');this.choice=get('source');this.customName=get('customName');this.iconPath=get('iconPath');this.actorId=get('actor');this.convertId=get('existing');this.runeNames=selectedPropertyRunes(html.find('[name="runeSlot"]').map((_,el)=>el.value).get()).join(',')};
 html.find('[name="source"],[name="customName"],[name="iconPath"]').on('change',()=>{this.preview=null});
 html.find('[name="runeSlot"]').on('change',()=>{this.runePreview=null;html.find('[data-act="rune-apply"]').prop('disabled',true)});
 html.find('[data-act]').on('click',async e=>{
  const act=e.currentTarget.dataset.act;
  syncFields();
  this.errorMessage=null;
  try{
   if(act==='search'){
    this.results=await listWeaponSources(this.q);this.choice='';this.preview=null;
   }else if(act==='preview'){
    const source=await getWeapon(this.choice);
    const config={name:this.customName.trim()||source.name,img:this.iconPath.trim()||null};
    this.preview={before:summarizeWeapon(source),after:summarizeWeapon(kyberCandidate(source,config)),uuid:this.choice,config};
   }else if(act==='rune-preview'){
    const actor=game.actors.get(this.actorId),item=actor?.items.get(this.convertId);
    this.runePreview=previewPropertyRuneEdit(this.actorId,this.convertId,this.runeNames.split(',').map(s=>s.trim()).filter(Boolean));
   }else if(act==='rune-apply'){
    if(!this.runePreview)throw Error('Preview rune changes first');
    const names=this.runeNames.split(',').map(s=>s.trim()).filter(Boolean);
    if(JSON.stringify(names)!==JSON.stringify(this.runePreview.after.runes.property))throw Error('Rune selection changed: preview again');
    this.outcome=await managePropertyRunes(this.actorId,this.convertId,names,this.runePreview);
    this.runePreview=null;this.undoPreview=null;this.conversionPreview=null;
   }else if(act==='convert-preview'){
    this.conversionPreview=previewActorWeaponConversion(this.actorId,this.convertId);
    this.undoPreview=null;
   }else if(act==='convert-confirm'){
    if(!this.conversionPreview||this.conversionPreview.target.id!==this.convertId||
       this.conversionPreview.target.parentUuid!==game.actors.get(this.actorId)?.uuid){
      throw Error('Conversion target changed; preview again');
    }
    this.outcome=await convertActorWeapon(this.actorId,this.convertId,this.conversionPreview,{confirmed:true});
    this.conversionPreview=null;this.undoPreview=null;this.runePreview=null;this.preview=null;
   }else if(act==='undo-preview'){
    this.undoPreview=previewLastWeaponUndo(this.actorId,this.convertId);
    this.conversionPreview=null;
   }else if(act==='undo-confirm'){
    if(!this.undoPreview||this.undoPreview.target.id!==this.convertId||
       this.undoPreview.target.parentUuid!==game.actors.get(this.actorId)?.uuid){
      throw Error('Undo target changed; preview again');
    }
    this.outcome=await undoLastWeaponEdit(this.actorId,this.convertId,this.undoPreview);
    this.undoPreview=null;this.conversionPreview=null;this.runePreview=null;
   }else if(act==='create'||act==='assign'){
    if(!this.preview||this.preview.uuid!==this.choice)throw Error('Preview selected source weapon before applying');
    this.outcome=act==='create'?await createWorldWeapon(this.choice,this.preview.config):await assignWeapon(this.choice,this.actorId,this.preview.config);
    this.preview=null;
   }else throw Error('Unknown Workshop action');
   await this.render();
  }catch(error){
   console.error('Kyber Workshop',error);
   // Discard potentially stale previews after any failed mutation.
   if(['rune-apply','convert-confirm','undo-confirm'].includes(act)){
     this.runePreview=null;this.conversionPreview=null;this.undoPreview=null;
   }
   this.errorMessage=error?.message??String(error);
   ui.notifications.error(`Kyber Workshop: ${this.errorMessage}`);
   await this.render();
  }
 });
 html.find('[name="actor"],[name="existing"]').on('change',()=>{
  syncFields();this.preview=null;this.runePreview=null;this.conversionPreview=null;this.undoPreview=null;this.runeSelectionTarget=null;this.render();
 });
 }
}
export function openKyberWorkshop(){if(!game.user.isGM)throw Error('GM only');return Workshop.show();}
