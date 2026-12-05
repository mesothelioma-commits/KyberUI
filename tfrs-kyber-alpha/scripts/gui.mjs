import {NamesEditor,nativeSkillName,speciesNameOf,setSpeciesName} from './ancestry-names.mjs';
import {openKyberWorkshop} from './kyber-workshop-gui.mjs';
import {ForceSetupEditor} from './force-admin-gui.mjs';
import {ItemRenameEditor} from './item-renames.mjs';
import {AttunementEditor,AttunementWindow,apSummary,getCatalog} from './attunement.mjs';
import {KyberApplication} from './kyber-app.mjs';
import {esc,confirmDialog,choiceDialog,saveJson} from './kyber-ui-helpers.mjs';
import {FORCE_CATALOG,SKILL_ALIASES} from './force-rules.mjs';
import {featureList,featureHooks,listText} from './features.mjs';
import {isKyberEnabled} from './kyber-enable.mjs';
const ID='tfrs-kyber-alpha';
const TEMPLATE=`modules/${ID}/templates/panel.hbs`;
const api=()=>game.modules.get(ID)?.api;
const actors=()=>game.actors.contents.filter(a=>a.type==='character'&&(game.user.isGM||a.isOwner)).sort((a,b)=>a.name.localeCompare(b.name));
const label=r=>r==null?'Unknown (check system API)':(['Untrained','Trained','Expert','Master','Legendary'][r]??'Unknown');
const kyberWeapons=a=>a?.items.filter(i=>i.type==='weapon'&&(i.system?.traits?.value??[]).includes('kyber'))??[];
const PLAYER_TABS=[['character','Character'],['force','Force'],['weapons','Weapons & Lighting']];
// RC55: Global Kyber Settings live on the Weapons & Lighting tab; there is no World tab.
const GM_TABS=[['forceSetup','Force setup'],['attunement','Attunement'],['names','Names']];
// Optional features may add GM tabs after the core ones.
const gmTabs=()=>[...GM_TABS,...featureHooks('gmTab')];

function changeList(entries){
 const rows=entries.filter(e=>e.blocked||e.changes.length).map(e=>`<li><strong>${esc(e.actorName)}</strong>${e.blocked?` — blocked: ${esc(e.blocked)}`:`: ${e.changes.map(c=>esc(c.summary)).join('; ')}`}</li>`);
 return rows.length?`<ul>${rows.join('')}</ul>`:'<p>No character needs a change.</p>';
}

/** One KyberUI window for players and GMs. GM-only tabs are omitted for players. */
export class KyberControlPanel extends KyberApplication{
 static DEFAULT_OPTIONS={id:'tfrs-kyber-control',window:{title:'KyberUI',icon:'fa-solid fa-jedi'},position:{width:720,height:760}}; // RC55: fixed height, so every tab opens at one size and scrolls inside it
 constructor(...args){super(...args);this.selectedId=null;this.bulkPreview=null;this.bulkResult=null;this.advancedOpen=false;this.activeTab='character';this.names=null;this.forceSetup=null;this.itemNames=null;this.attunement=null;}
 static open(tab){return this.show(panel=>{if(tab)panel.activeTab=tab==='world'?'weapons':tab;});}
 tabs(){
  const list=game.user.isGM?[...PLAYER_TABS,...gmTabs()]:PLAYER_TABS;
  if(!list.some(([id])=>id===this.activeTab))this.activeTab='character';
  return list.map(([id,text])=>({id,label:text,active:id===this.activeTab}));
 }
 getData(){
  const list=actors(),a=list.find(x=>x.id===this.selectedId)??list[0]??null;this.selectedId=a?.id??null;
  const rank=a?api()?.proficiency(a):null;
  const lvl=Number(a?.system?.details?.level?.value??1),dice=api()?.diceAt(lvl)??[1,'d4'];
  const fs=a?api()?.getForceState(a):null;
  const tabs=this.tabs();
  return {
   moduleVersion:game.modules.get(ID)?.version??'unknown',
   tabs,tab:Object.fromEntries(tabs.map(t=>[t.id,t.active])),
   kyberEnabled:a?isKyberEnabled(a):false,speciesName:a?speciesNameOf(a):'',attune:a?(()=>{const s=apSummary(a.id);return {balance:s.balance,owned:s.purchases.map(p=>p.name).join(', '),offered:getCatalog().entries.length};})():null,forceVisible:!!(fs&&a&&isKyberEnabled(a)),
   spellAudit:this.spellAudit??null,forceReadiness:this.forceReadiness??null,
   force:fs?{...fs,proficiencyLabel:label(fs.rank),attributeDisplay:fs.attribute?.toUpperCase()??'Not selected',attackDisplay:fs.stat?.attack??'?',dcDisplay:fs.stat?.dc??'?',
    powers:FORCE_CATALOG.filter(p=>fs.known.includes(p.id)).map(p=>({...p,known:true})),
    choices:FORCE_CATALOG.filter(p=>p.discipline!=='starting'&&!fs.known.includes(p.id)&&p.minLevel<=fs.level&&p.rank<=fs.spellRank).map(p=>({...p}))}:null,
   forceAttributes:['int','wis','cha'].map(x=>({id:x,name:x.toUpperCase(),selected:fs?.attribute===x})),
   forceSaveLabel:featureHooks('forceConfigure')[0]?.saveLabel??'Save attribute',
   actionsHint:listText(['Ignite blades','Refocus',...featureHooks('actionsHint')]),
   skillAliases:Object.keys(SKILL_ALIASES).map(slug=>({slug,label:nativeSkillName(slug)})),
   gm:game.user.isGM,characters:list.map(x=>({id:x.id,name:x.name,selected:x.id===this.selectedId})),
   hasActor:!!a,actorName:a?.name,selectedActorId:a?.id,level:lvl,rank:label(rank),proficiency:rank===null?'?':rank*2,
   personal:Number(a?.getFlag(ID,'attackAdjustment')??0),global:Number(game.settings.get(ID,'globalAdjustment')),enabled:game.settings.get(ID,'enabled'),
   die:`${dice[0]}${dice[1]}`,weapons:kyberWeapons(a).map(w=>({name:w.name})),noWeapons:!kyberWeapons(a).length,
   bulkPreview:this.bulkPreview,bulkResult:this.bulkResult,advancedOpen:this.advancedOpen};
 }
 async renderBody(){
  const data=this.getData();
  if(game.user.isGM){
   this.names??=new NamesEditor();this.forceSetup??=new ForceSetupEditor();this.itemNames??=new ItemRenameEditor();this.attunement??=new AttunementEditor();
   data.attunementHtml=this.attunement.bodyHtml(game.actors.get(this.selectedId)??null);
   data.namesHtml=await this.names.bodyHtml();data.itemNamesHtml=this.itemNames.bodyHtml();data.forceSetupHtml=this.forceSetup.bodyHtml();
  }
  const render=globalThis.foundry?.applications?.handlebars?.renderTemplate??globalThis.renderTemplate;
  // Optional features render their own templates into the core panel.
  const a=game.actors.get(this.selectedId),fs=data.forceVisible?api()?.getForceState(a):null;
  data.forceFeatureHtml=fs?(await Promise.all(featureHooks('forceTab').map(async t=>render(t.template,{...data,view:t.data(a,fs)})))).join(''):'';
  data.featurePanelsHtml=game.user.isGM?(await Promise.all(featureHooks('gmPanel').map(p=>render(p.template,{...data,...p.data(this)})))).join(''):'';
  return render(TEMPLATE,data);
 }
 /** Switch tabs in place, so unsaved edits on other tabs survive. */
 showTab(html,tab){
  this.activeTab=tab;
  html.find('[data-tab-panel]').each((_i,el)=>{el.hidden=el.dataset.tabPanel!==tab;});
  html.find('[data-tab]').each((_i,el)=>{const on=el.dataset.tab===tab;el.classList?.toggle('active',on);el.setAttribute?.('aria-selected',String(on));});

  this.fitTabs?.();
 }
 activateListeners(html){
  const gmOnly=()=>{if(!game.user.isGM)throw Error('GM only');};
  const selected=()=>game.actors.get(this.selectedId);
  html.find('[data-tab]').on('click',e=>this.showTab(html,e.currentTarget.dataset.tab));
  html.find('.tfrs-advanced').on('toggle',e=>{this.advancedOpen=e.currentTarget.open});
  html.find('[name="actorId"]').on('change',e=>{this.selectedId=e.currentTarget.value;this.bulkPreview=null;this.forceReadiness=null;this.render()});
  html.find('[data-action="open-lighting"]').on('click',()=>{
   if(game.user.isGM){api().openBladeLighting();return;}
   const actor=actors().find(candidate=>candidate.id===this.selectedId);
   if(!actor){ui.notifications.warn('Select a character you own to edit blade colors.');return;}
   api().openBladeColors({actorUuid:actor.uuid});
  });
  html.find('[data-action="open-actions"]').on('click',()=>{const actor=actors().find(c=>c.id===this.selectedId);api().openKyberActions(actor?{actorUuid:actor.uuid}:{});});
  html.find('[data-action="kyber-open-workshop"]').on('click',()=>this.run(async()=>{gmOnly();openKyberWorkshop()}));
  html.find('[data-action="force-import-spells"]').on('click',()=>this.run(async()=>{const result=await api().installForceSpells(selected());ui.notifications.info(`Force: ${result.imported} PF2e spells added, ${result.invalid.length} not found. Check each spell's attack and DC before play.`)}));
  html.find('[data-action="force-cast"]').on('click',e=>{const id=e.currentTarget.dataset.powerId;void this.run(async()=>{const result=await api().castForce(selected(),id);ui.notifications.info(`${result.name} cast at rank ${result.rank}; ${result.cost} FP spent.`)});});
  html.find('[data-action="force-spend"]').on('click',()=>this.run(async()=>{await api().changeFp(selected(),-1)}));
  html.find('[data-action="force-recover"]').on('click',()=>this.run(async()=>{await api().changeFp(selected(),1);ui.notifications.info('Refocus: restored 1 FP.')}));
  html.find('[data-action="enable-force-kyber"]').on('click',e=>{const button=e.currentTarget;button.disabled=true;void this.run(async()=>{
   gmOnly();const a=selected();if(!a)throw Error('Select a character');
   const r=await api().enableForceAndKyber(a);
   const names={int:'INT',wis:'WIS',cha:'CHA'};
   const training=r.kyberTraining?'Kyber Combat Training on':r.trainingOn?'Kyber Combat Training could not be added':'Kyber Combat Training is off in Global Kyber Settings';
   const powers=r.force.created+r.force.retained;
   const msg=`${r.actor}: Force and Kyber options on. ${training}. Force casting attribute ${names[r.attribute]}${r.attributeChosen?' (highest mental, change it below if needed)':''}. Force Powers: ${powers} assigned${r.force.created?`, ${r.force.created} added`:''}.`;
   if(r.force.unresolved.length){ui.notifications.warn(`${msg} ${r.force.unresolved.length} need attention: ${r.force.unresolved.join('; ')}`,{permanent:true});}
   else ui.notifications.info(msg);
  });});
  html.find('[data-action="force-configure"]').on('click',()=>this.run(async()=>{gmOnly();const a=selected();const attribute=html.find('[name="forceAttribute"]').val();const state=api().getForceState(a);
   const extras=featureHooks('forceConfigure');const options=Object.assign({},...extras.map(x=>x.read(html,state)));
   await api().configureForce(a,{attribute,...options});ui.notifications.info(extras[0]?.savedMessage??'Force attribute saved.')}));
  html.find('[data-action="force-check-readiness"]').on('click',()=>this.run(async()=>{
   const a=selected();if(!a)throw Error('Select a character');
   const audit=await api().auditSpellCatalog();this.spellAudit=audit;
   this.forceReadiness=api().characterForceReadiness(a,api().getForceState(a),audit);
   ui.notifications.info(`${this.forceReadiness.ready} power(s) ready, ${this.forceReadiness.blocked} blocked. Nothing was cast.`);
  }));
  html.find('[data-action="force-learn"]').on('click',()=>this.run(async()=>{gmOnly();const power=html.find('[name="forcePowerChoice"]').val();if(!power)throw Error('Choose a Force Power');await api().setKnownPower(selected(),power,true)}));
  html.find('[data-action="import"]').on('click',()=>this.run(async()=>{
   gmOnly();
   if(!await confirmDialog({title:'Add starter Kyber weapons?',content:'<p>Create any missing starter Kyber weapons in World Items? Untagged copies you made yourself are not detected, and there is no automatic undo.</p>',yes:'Add weapons'}))return;
   const r=await api().createStarterWeapons();
   ui.notifications.info(`Created ${r.created.length}, skipped ${r.skipped}, missing ${r.missing.join(', ')||'none'}.`);
  }));
  for(const f of featureList()){f.activatePanel?.(this,html,{gmOnly,selected,api});f.gmPanel?.activate(this,html,{gmOnly,selected,api});}
  html.find('[data-action="review-world"]').on('click',()=>this.run(()=>this.reviewWorld(html)));
  html.find('[data-action="attune-open"]').on('click',()=>{const a=selected();if(!a)return ui.notifications.warn('Select a character');AttunementWindow.open(a);});
  html.find('[data-action="review-character"]').on('click',()=>this.run(()=>this.reviewCharacter(html)));
  html.find('[data-action="species-save"]').on('click',()=>this.run(async()=>{gmOnly();const a=selected();if(!a)throw Error('Select a character');const saved=await setSpeciesName(a,html.find('[name="speciesName"]').val());ui.notifications.info(saved?`${a.name}'s sheet now shows the species name ${saved}.`:`${a.name}'s sheet uses the ancestry name again.`);}));
  html.find('[data-action="review-sync"]').on('click',()=>this.run(async()=>{
   gmOnly();
   this.bulkPreview=api().previewAllSync();this.bulkResult=null;
   ui.notifications.info(`Checked ${this.bulkPreview.checked} characters: ${this.bulkPreview.changed} need changes, ${this.bulkPreview.blocked} blocked. Nothing was changed.`);
  }));
  html.find('[data-action="sync-apply"]').on('click',()=>this.run(async()=>{
   gmOnly();
   const p=this.bulkPreview;
   if(!p)throw Error('Check all characters before updating them');
   if(!await confirmDialog({title:'Update characters?',content:`<p>Update ${p.changed} of ${p.checked} characters exactly as listed? This changes their items and there is no automatic undo. Back up the world first.</p>`,yes:'Update characters'}))return;
   // A preview is used once, including after a partial or failed write.
   this.bulkPreview=null;
   this.bulkResult=await api().applyPreviewAllSync(p,{confirmed:true});
   this.notifyResult(this.bulkResult);
  }));
  if(game.user.isGM){
   const rerender=()=>void this.render();
   this.names?.activateListeners(html.find('[data-tab-panel="names"]'),rerender);
   this.itemNames?.activateListeners(html.find('[data-tab-panel="names"]'),rerender);
   this.attunement?.activateListeners(html.find('[data-tab-panel="attunement"]'),rerender,game.actors.get(this.selectedId)??null);
   this.forceSetup?.activateListeners(html.find('[data-tab-panel="forceSetup"]'),rerender);
  }
 }
 notifyResult(r){
  if(!r)return;
  if(r.failed.length)ui.notifications.warn(`${r.updated.length} updated; ${r.failed.length} failed or unverified. Check the results before retrying.`);
  else ui.notifications.info(`${r.updated.length} character(s) updated and verified; ${r.alreadyCurrent.length} already current.`);
 }
 /** World settings: one review of the settings and every affected character. */
 async reviewWorld(html){
  if(!game.user.isGM)throw Error('GM only');
  const enabled=html.find('[name="enabled"]').is(':checked');
  const globalAdjustment=Number(html.find('[name="global"]').val());
  const beforeEnabled=game.settings.get(ID,'enabled'),beforeAdjustment=Number(game.settings.get(ID,'globalAdjustment'));
  const review=api().previewWorldChange({enabled,globalAdjustment});
  const settingsChanged=beforeEnabled!==enabled||beforeAdjustment!==globalAdjustment;
  if(!settingsChanged&&!review.changed&&!review.blocked){ui.notifications.info('World settings and every character are already current.');return;}
  const onOff=v=>v?'on':'off';
  const content=`${settingsChanged?`<p>Kyber combat training: ${onOff(beforeEnabled)} → ${onOff(enabled)}<br>World attack adjustment: ${beforeAdjustment} → ${globalAdjustment}</p>`:'<p>World settings are unchanged.</p>'}
   <p>Characters: ${review.changed} would change, ${review.current} already current${review.blocked?`, ${review.blocked} blocked`:''}.</p>${changeList(review.entries)}
   ${review.blocked?'<p>Blocked characters have duplicate managed Kyber training feats. Remove the extra feat, then review again.</p>':''}
   <p>Character updates change their items, with no automatic undo. Back up the world first.</p>`;
  const buttons=[];
  if(review.changed&&!review.blocked)buttons.push({action:'apply',label:settingsChanged?`Save and update ${review.changed} character(s)`:`Update ${review.changed} character(s)`,default:true});
  if(settingsChanged)buttons.push({action:'save',label:'Save settings only',default:!buttons.length});
  buttons.push({action:'cancel',label:'Cancel'});
  const choice=await choiceDialog({title:'Review world Kyber settings',content,buttons});
  // Act only on a choice that was actually offered.
  if(!buttons.some(b=>b.action===choice))return;
  if(choice!=='apply'&&choice!=='save')return;
  const out=await api().applyWorldChange(review,{updateCharacters:choice==='apply'});
  this.bulkPreview=null;this.bulkResult=out.result;
  if(out.result)this.notifyResult(out.result);
  else ui.notifications.info(review.changed?'World settings saved. Characters were not updated; use Check all characters when you are ready.':'World settings saved.');
 }
 /** One character's adjustment: review exactly what changes, then save and update that character only. */
 async reviewCharacter(html){
  if(!game.user.isGM)throw Error('GM only');
  const actor=game.actors.get(this.selectedId);
  if(actor?.type!=='character')throw Error('Select a character');
  const review=api().previewCharacterAdjustment(actor,Number(html.find('[name="personal"]').val()));
  const entry=review.plan.entries[0];
  if(review.before===review.value&&!entry.changes.length){ui.notifications.info(`${actor.name} is already current.`);return;}
  if(entry.blocked)throw Error(`${actor.name}: ${entry.blocked}`);
  const content=`<p>${esc(actor.name)}: Kyber attack adjustment ${review.before} → ${review.value}</p>${changeList(review.plan.entries)}<p>Only this character changes.</p>`;
  if(!await confirmDialog({title:`Update ${actor.name}?`,content,yes:entry.changes.length?'Save and update':'Save'}))return;
  const result=await api().applyCharacterAdjustment(review);
  this.bulkPreview=null;
  if(result.failed.length)throw Error(result.failed.map(f=>`${f.name}: ${f.reason}`).join('; '));
  ui.notifications.info(`${actor.name} saved${result.updated.length?' and updated':''}.`);
 }
}
export function registerKyberGui(){game.settings.registerMenu(ID,'controlPanel',{name:'KyberUI',label:'Open KyberUI',hint:'Characters, Force, blade lighting and GM setup in one window.',icon:'fas fa-jedi',type:KyberControlPanel,restricted:false})}

// Foundry V14 Settings sidebar shortcut. This does not replace the existing
// registerMenu path; it adds a direct, user-visible button inside Game Settings.
// Render hooks repeat, so replace the existing shortcut rather than duplicating it.
export function registerSidebarShortcut(){
 Hooks.on('renderSettings',(app,html)=>{
  const root=app?.element instanceof HTMLElement?app.element:
     (html instanceof HTMLElement?html:html?.[0]);
  if(!root)return;
  root.querySelector('#tfrs-kyber-sidebar-shortcut')?.remove();
  const button=document.createElement('button');
  button.type='button';
  button.id='tfrs-kyber-sidebar-shortcut';
  button.className='tfrs-sidebar-shortcut';
  button.innerHTML='<i class="fa-solid fa-jedi" aria-hidden="true"></i> KyberUI';
  button.title='Open KyberUI';
  button.addEventListener('click',()=>KyberControlPanel.open());
  // Append to the existing Settings sidebar (V14), not the core settings dialog.
  // Avoid modifying core settings action buttons or relying on their labels.
  const host=root.querySelector('.settings-and-configuration')
      ??root.querySelector('.settings-sidebar')
      ??root.querySelector('.tab-content')
      ??root;
  host.append(button);
 });
}
