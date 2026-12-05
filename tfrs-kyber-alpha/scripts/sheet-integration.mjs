// Compact, non-invasive character sheet access to Force resources.
// Avoid inserting content into PF2e's managed .sheet-body/.tab layout.
import {getForceState,changeFp} from './force-state.mjs';
import {featureHooks} from './features.mjs';
import {recordForceResourceEvent} from './force-resource-audit.mjs';
const ID='tfrs-kyber-alpha';
const headerObservers=new WeakMap();
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Player-facing header is a read-only resource counter. Spellcasting and
// native actions live in the character sheet. All setup stays GM-only.
/** Only the tiny read-only FP counter occupies the native sheet header.
 * Refocus and ignition commands stay in their own contextual areas.
 */
export function mountForceHeaderCounter(actor,root){
 if(actor?.type!=='character'||!root?.querySelector)return false;
 const header=root.querySelector('.window-header');if(!header)return false;
 // Remove any leftover pre-RC32 buttons without disturbing native controls.
 root.querySelectorAll('.tfrs-sheet-launcher,.tfrs-header-refocus').forEach(el=>el.remove());
 for(const clean of featureHooks('cleanSheetHeader'))clean(root);
 const s=getForceState(actor);
 let counter=header.querySelector(`[data-tfrs-force-actor="${actor.id}"].kyber-compact-force-counter`);
 if(!counter){
   counter=document.createElement('span');
   counter.className='tfrs-force-counter kyber-compact-force-counter';
   counter.dataset.tfrsForceActor=actor.id;
   const close=header.querySelector('[data-action="close"], .close, [aria-label="Close"]');
   if(close)header.insertBefore(counter,close);else header.appendChild(counter);
 }
 counter.textContent=`FP ${s.current}/${s.max}`;
 counter.title=`Force Points: ${s.current} of ${s.max}`;
 counter.setAttribute('aria-label',counter.title);
 counter.setAttribute('role','status');
 return true;
}
export function registerCharacterSheetIntegration(){
 Hooks.on('renderActorSheet',(app,html)=>{
   const actor=app.actor??app.document;if(actor?.type!=='character')return;
   const pending=html instanceof HTMLElement?html:(html?.[0]??null);
   const mounted=app.element instanceof HTMLElement?app.element:(app.element?.[0]??null);
   if(pending instanceof HTMLElement)mountForceHeaderCounter(actor,pending);
   if(mounted instanceof HTMLElement)mountForceHeaderCounter(actor,mounted);
   if(typeof requestAnimationFrame==='function')requestAnimationFrame(()=>{
     const latest=app.element instanceof HTMLElement?app.element:(app.element?.[0]??null);
     if(latest instanceof HTMLElement)mountForceHeaderCounter(actor,latest);
   });
 });
 Hooks.on('updateActor',(actor,change)=>{
  if(actor.type!=='character')return;
  const flags=change?.flags?.[ID];
  if(!flags&&!foundry.utils.hasProperty(change,`flags.${ID}.forceState`))return;
  refreshForceDisplays(actor);
 });
 Hooks.on('updateWorldTime',()=>{
  for(const actor of game.actors.contents.filter(a=>a.type==='character'))refreshForceDisplays(actor);
 });
}

// PF2e V14 can keep sheet windows outside actor.apps. Refresh the visible
// resource nodes by actor ID as well as any document-managed windows.
// RC24: Actor flags can change without PF2e rerendering its header. Reconcile
// missing, stale and removed controls on every relevant update; never duplicate.
export function refreshForceDisplays(actor){
 if(actor?.type!=='character')return;
 const s=getForceState(actor);
 // Header counters and Refocus buttons may live in independent app windows.
 for(const node of document.querySelectorAll(`[data-tfrs-force-actor="${actor.id}"]`)){
  if(node.matches('.tfrs-force-counter')){
   node.textContent=node.classList?.contains('kyber-compact-force-counter')?`FP ${s.current}/${s.max}`:`Force ${s.current}/${s.max}`;
   node.title=`Force Points: ${s.current} of ${s.max}`;
   node.setAttribute('aria-label',node.title);
  }
  if(node.matches('[data-tfrs-refocus]'))node.disabled=(!actor.isOwner&&!game.user?.isGM)||s.current>=s.max;
 }
 for(const refresh of featureHooks('refreshForceDisplays'))refresh(actor);
 // The GM panel's actor marker is ON the form, not nested in the form.
 // Query directly; do not rerender the form (which would reset the GM's work).
 for(const form of document.querySelectorAll(`[data-tfrs-panel-actor="${actor.id}"]`)){
  const value=form.querySelector('[data-tfrs-force-value]');
  if(value)value.textContent=`${s.current} / ${s.max}`;
 }
}

// GM approval of meditation is external to the button: pressing Refocus is
// the player's normal PF2e action, not a second approval prompt. This function
// does NOT advance world time. It never touches class slots or Focus Points.
export async function refocusFromSheet(actor){
 if(!actor||actor.type!=='character'||(!actor.isOwner&&!game.user?.isGM)){
  recordForceResourceEvent(actor,'refocus',{status:'denied',detail:'actor-ownership'});
  throw Error('You do not own this character');
 }
 const state=getForceState(actor);
 if(state.current>=state.max){
  recordForceResourceEvent(actor,'refocus',{before:state.current,after:state.current,status:'at-maximum'});
  return {status:'full',state};
 }
 // changeFp only updates the namespaced actor flag; class Focus Points,
 // prepared spell slots and world time are deliberately never mutated.
 const after=await changeFp(actor,1);
 recordForceResourceEvent(actor,'refocus',{before:state.current,after:after.current,status:'restored'});
 return {status:'restored',state:after};
}

// PF2e sheet tabs may be lazily rendered or replaced after the initial
// renderActorSheet hook. Observe each open sheet and inject only into the
// managed Force Powers entry. Never write to .sheet-body or a different entry.
const watchers=new WeakMap();
// Look only in the native PF2e Spellcasting panel. PF2e 8.x uses several
// different entry DOM shapes across sheet renders; a known entry title is the
// safest fallback when item ids are placed on sibling nodes.
export function findForceEntryHeader(root,entryId){
 const tab=root.querySelector('[data-tab="spellcasting"], [data-panel="spellcasting"], .spellcasting-tab, .tab.spellcasting');
 if(!tab)return null;
 const selectors=`[data-item-id="${entryId}"], [data-entry-id="${entryId}"], [data-spellcasting-entry-id="${entryId}"], [data-document-id="${entryId}"]`;
 const anchors=[...tab.querySelectorAll(selectors)];
 const headerSelectors='header,.spellcasting-entry-header,.spellcasting-header,.item-header,.spellcasting-entry .header,.item-name,h2,h3,h4';
 // Prefer the actual entry container, never the entire tab or a different
 // class-spellcasting entry. Header can be a sibling of the id-bearing row.
 for(const anchor of anchors){
  let parent=anchor;
  for(let d=0;d<4&&parent&&parent!==tab;d++,parent=parent.parentElement){
   const headers=[...(parent.matches?.(headerSelectors)?[parent]:[]),...parent.querySelectorAll(headerSelectors)];
   const match=headers.find(h=>/(^|\s)Force Powers(\s|$)/i.test(h.textContent??''));
   if(match)return match;
  }
 }
 // Scoped title fallback: the managed entry is named exactly Force Powers.
 // This is safe even if PF2e omits the id on the HTML entry wrapper.
 const names=[...tab.querySelectorAll('h2,h3,h4,.spellcasting-entry-header,.spellcasting-header,.item-name,.name,.header')];
 for(const node of names){
  if(node.closest('[data-tfrs-refocus]'))continue;
  const text=(node.textContent??'').replace(/\s+/g,' ').trim();
  if(text==='Force Powers' || /^Force Powers\s*(?:\(|$)/.test(text))return node;
 }
 return null;
}

// Shared transaction for native-position and always-visible fallback buttons.
// A local lock prevents rapid double clicks before the actor update arrives.
const recoveryPending=new Set();
export async function executeRefocus(actor,button){
 if(recoveryPending.has(actor.id))return {status:'pending'};
 recoveryPending.add(actor.id);
 if(button)button.disabled=true;
 try{
  const result=await refocusFromSheet(actor);
  if(result.status==='restored')ui.notifications.info('Refocus: restored 1 Force Point');
  else if(result.status==='full')ui.notifications.warn('Force Points are already full');
  refreshForceDisplays(actor);
  return result;
 }catch(error){ui.notifications.error(`KyberUI Refocus: ${error.message}`);return {status:'error',message:error.message}}
 finally{recoveryPending.delete(actor.id);refreshForceDisplays(actor)}
}
export function attachForceRefocus(root,actor){
 if(!(root instanceof HTMLElement)||actor?.type!=='character')return false;
 const entry=actor.items.find(i=>i.type==='spellcastingEntry'&&i.getFlag(ID,'runtimeKey')==='universal-force-entry');
 if(!entry)return false;
 const header=findForceEntryHeader(root,entry.id);
 if(!header)return false;
 let button=root.querySelector(`[data-tfrs-native-refocus][data-tfrs-force-actor="${actor.id}"]`);
 if(!button){
  button=document.createElement('button');button.type='button';
  button.className='tfrs-force-refocus tfrs-native-refocus';
  button.dataset.tfrsNativeRefocus='1';button.dataset.tfrsRefocus='1';
  button.dataset.tfrsForceActor=actor.id;
  button.textContent='Refocus (+1 FP)';
  button.title='Restore 1 Force Point after 10 uninterrupted minutes of Refocus';
  button.addEventListener('click',event=>{
   event.preventDefault();event.stopPropagation();void executeRefocus(actor,button);
  });
  header.insertAdjacentElement('afterend',button);
 }
 button.disabled=(!actor.isOwner&&!game.user?.isGM)||getForceState(actor).current>=getForceState(actor).max;
 return true;
}

export function registerForceRefocusInSpellcasting(){
 Hooks.on('renderActorSheet',(app,html)=>{
  const actor=app.actor??app.document;if(actor?.type!=='character')return;
  const root=app.element instanceof HTMLElement?app.element:(html?.[0]??html);
  if(!(root instanceof HTMLElement))return;
  const previous=watchers.get(app);
  if(previous)previous.disconnect();
  attachForceRefocus(root,actor);
  // A child-list observer does not react to unrelated UI typing and enables
  // insertion after PF2e asynchronously renders/replaces spellcasting tabs.
  const observer=new MutationObserver(()=>{
   if(!root.isConnected){observer.disconnect();return;}
   attachForceRefocus(root,actor);
  });
  observer.observe(root,{childList:true,subtree:true});
  watchers.set(app,observer);
 });
 Hooks.on('closeActorSheet',app=>{watchers.get(app)?.disconnect();watchers.delete(app)});
}

// PF2e Spellcasting tab has no native feat item container. Display managed feat
// references below its native content without altering class spell entries.
Hooks.on('renderActorSheet',(app,html)=>{
 const actor=app.actor??app.document;if(actor?.type!=='character')return;
 const root=app.element instanceof HTMLElement?app.element:(html?.[0]??html);
 if(!(root instanceof HTMLElement))return;
 root.querySelectorAll('.tfrs-spellcasting-feats').forEach(x=>x.remove());
 const featItems=actor.items.filter(i=>i.type==='feat'&&i.getFlag(ID,'managedSlot'));
 if(!featItems.length)return;
 // Only insert within a confirmed Spellcasting tab. Never target sheet-body directly.
 const tab=root.querySelector('.tab[data-tab="spellcasting"], section[data-tab="spellcasting"]');
 if(!tab)return;
 const section=document.createElement('section');section.className='tfrs-spellcasting-feats';
 section.innerHTML=`<h3>Force Abilities</h3><p>GM-assigned feats retain their normal PF2e rules and appear on Actions/Feats as applicable.</p><ul>${featItems.map(i=>`<li><a href="#" data-tfrs-item="${esc(i.id)}">${esc(i.name)}</a> <small>(${esc(i.system?.category??'feat')})</small></li>`).join('')}</ul>`;
 section.querySelectorAll('[data-tfrs-item]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();actor.items.get(a.dataset.tfrsItem)?.sheet?.render(true)}));
 tab.appendChild(section);
});
