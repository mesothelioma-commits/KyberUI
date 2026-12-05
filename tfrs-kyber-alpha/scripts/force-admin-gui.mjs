/** GM Force setup: FP progression, Force Power slots, attributes and reviewed assignment. */
import {defaultSlots,TYPES,getBlueprint,saveStages,saveSlots,getCompendiumChoices,
  previewForceAssignments,applyPreviewedForceAssignments} from './force-admin.mjs';
import {KyberApplication} from './kyber-app.mjs';
import {esc,confirmDialog,resultDialog,saveJson,moduleVersion} from './kyber-ui-helpers.mjs';

const ID = 'tfrs-kyber-alpha';
const typeLabel = t => t==='class'?'Class feat':t==='general'?'General feat':t==='skill'?'Skill feat':t==='ancestry'?'Ancestry feat':t==='other'?'Other feat':'Spell';

/** Searchable list of real PF2e compendium entries for one slot. */
export class CompendiumPicker extends KyberApplication {
  static DEFAULT_OPTIONS = {id:'kyber-force-picker', window:{title:'Choose a PF2e item', icon:'fa-solid fa-book'}, position:{width:460}};
  constructor({choices=[], heading='', onChoose=null}={}) { super(); this.choices = choices; this.heading = heading; this.onChoose = onChoose; }
  get title() { return this.heading || super.title; }
  html() {
    return `<form class="tfrs-form"><p>Pick a real PF2e compendium entry. It keeps its own PF2e rules.</p>
      <input type="search" class="tfrs-choice-filter" placeholder="Filter by name" aria-label="Filter by name">
      <select class="tfrs-choice-select" size="12">${this.choices.map((c,j)=>`<option value="${j}">${esc(c.name)} (${esc(c.pack)})</option>`).join('')}</select>
      <div class="tfrs-buttons"><button type="button" data-action="choose">Use this item</button><button type="button" data-action="cancel">Cancel</button></div></form>`;
  }
  activateListeners(html) {
    html.find('.tfrs-choice-filter').on('input', event => {
      const q = event.currentTarget.value.toLowerCase();
      html.find('option').each((_index, option) => { option.hidden = !option.textContent.toLowerCase().includes(q); });
    });
    html.find('[data-action="choose"]').on('click', () => {
      const j = Number(html.find('.tfrs-choice-select').val());
      if (!Number.isInteger(j) || !this.choices[j]) { ui.notifications.warn('Select an item first.'); return; }
      this.onChoose?.(this.choices[j]);
      void this.close();
    });
    html.find('[data-action="cancel"]').on('click', () => void this.close());
  }
}

function previewTable(preview) {
  const row = a => `<tr><td>${esc(a.name)}</td><td>${a.install.length}</td><td>${a.keep.length}</td><td>${a.remove}</td><td>${a.unresolved.length?a.unresolved.map(esc).join('<br>'):'—'}</td></tr>`;
  return `<div class="tfrs-scroll"><table class="tfrs-table"><thead><tr><th>Character</th><th>Add</th><th>Keep</th><th>Remove</th><th>Needs attention</th></tr></thead><tbody>${preview.actors.map(row).join('')}</tbody></table></div>`;
}

/**
 * Force setup as a reusable component: the KyberUI panel's Force setup tab and
 * the standalone window share it.
 */
export class ForceSetupEditor {
  constructor() { this.reload(); this.lastReport = null; this.review = null; }
  reload() { const {stages, slots} = getBlueprint(); this.stages = structuredClone(stages); this.slots = structuredClone(slots); }
  slotMarkup(s, i) {
    return `<div class="tfrs-slot-row" data-slot-row="${i}"><strong>${esc(s.label)}</strong><span>Level ${s.unlockLevel}</span>
      <select data-slot-type="${i}" aria-label="${esc(s.label)} type">${TYPES.map(t=>`<option value="${t}" ${t===s.type?'selected':''}>${typeLabel(t)}</option>`).join('')}</select>
      <button type="button" data-choose="${i}">Choose ${typeLabel(s.type)}</button>
      <label>FP cost <input type="number" min="0" max="20" value="${s.cost}" data-slot-cost="${i}"></label>
      <small>${esc(s.sourceName)} ${s.sourceUuid?'(chosen)':'(default)'}</small>
      <button type="button" data-reset-slot="${i}">Reset</button></div>`;
  }
  /** Standalone window markup: the editor body in its own form. */
  html() { return `<form class="tfrs-form tfrs-blueprint-editor">${this.bodyHtml()}</form>`; }
  /**
   * RC56: the editor sections only. The KyberUI panel puts them directly in its
   * Force setup tab form, the same structure as the other (scrolling) tabs.
   */
  bodyHtml() {
    if (!game.user?.isGM) return '<p>Only a GM can change Force setup.</p>';
    const review = this.review;
    return `
      <section class="tfrs-section"><h3>Force Point progression</h3><p>Maximum FP by character level.</p>
      <div class="tfrs-fp-stage-list">${this.stages.map((s,i)=>`<label>Level <input type="number" min="1" max="20" value="${s.level}" data-stage-level="${i}"> Max FP <input type="number" min="0" max="99" value="${s.fp}" data-stage-fp="${i}"> <button type="button" data-remove-stage="${i}">Remove</button></label>`).join('')}</div>
      <div class="tfrs-buttons"><button type="button" data-add-stage>Add level</button><button type="button" data-save-stages>Save FP progression</button></div></section>
      <section class="tfrs-section"><h3>Force Power slots</h3><p>Spells come from the PF2e compendiums. A feat keeps its own PF2e rules. Feats that need a per-character choice are skipped and listed for you.</p>
      <div class="tfrs-slot-list">${this.slots.map((s,i)=>this.slotMarkup(s,i)).join('')}</div>
      <button type="button" data-save-slots>Save slots</button></section>
      <section class="tfrs-section"><h3>Update enabled characters</h3><p>To give a character Force Powers, use <strong>Enable Force and Kyber Options</strong> on the Force tab. After changing the FP progression or slots here, review what each enabled character would gain, keep or lose. Nothing changes until you apply it.</p>
      <div class="tfrs-buttons"><button type="button" data-review-assign>Review enabled characters</button>${this.lastReport?'<button type="button" data-export-sync>Download last results</button>':''}</div>
      ${review?`<div class="tfrs-bulk-preview" role="status"><h4>Preview — nothing has changed yet</h4>${previewTable(review)}
        <button type="button" data-apply-assign>Apply to ${review.actors.length} character(s)</button></div>`:''}</section>`;
  }
  /** @param html query() view of the editor; @param rerender redraws the editor */
  activateListeners(html, rerender) {
    if (!game.user?.isGM) return;
    const root = html[0];
    const updateSlot = i => {
      const old = root.querySelector(`[data-slot-row="${i}"]`);
      if (!old) return;
      const template = root.ownerDocument.createElement('template');
      template.innerHTML = this.slotMarkup(this.slots[i], i);
      old.replaceWith(template.content.firstElementChild);
    };
    // Unsaved edits invalidate an earlier review; it is rebuilt from saved settings.
    const dirty = () => { this.review = null; root.querySelector('.tfrs-bulk-preview')?.remove(); };
    root.addEventListener('change', e => {
      const x = e.target; if (!x?.dataset) return;
      if (x.dataset.stageLevel !== undefined) { this.stages[Number(x.dataset.stageLevel)].level = Number(x.value); dirty(); }
      if (x.dataset.stageFp !== undefined) { this.stages[Number(x.dataset.stageFp)].fp = Number(x.value); dirty(); }
      if (x.dataset.slotCost !== undefined) { this.slots[Number(x.dataset.slotCost)].cost = Number(x.value); dirty(); }
      if (x.dataset.slotType !== undefined) {
        const i = Number(x.dataset.slotType), s = this.slots[i];
        s.type = x.value; s.sourceUuid = null; s.sourceName = 'Not selected'; s.cost = s.type === 'spell' ? 1 : 0;
        updateSlot(i); dirty();
      }
    });
    root.addEventListener('click', e => {
      const button = e.target.closest?.('button'); if (!button?.dataset) return;
      const d = button.dataset;
      const fail = err => ui.notifications.error(err?.message ?? String(err));
      if (d.removeStage !== undefined) { this.stages.splice(Number(d.removeStage), 1); dirty(); rerender(); }
      else if (d.addStage !== undefined) { this.stages.push({level:Math.min(20, Math.max(...this.stages.map(x=>x.level), 0) + 1), fp:this.stages.at(-1)?.fp ?? 3}); dirty(); rerender(); }
      else if (d.choose !== undefined) {
        const i = Number(d.choose);
        void getCompendiumChoices(this.slots[i].type).then(async choices => {
          if (!choices.length) { ui.notifications.warn('No PF2e entries of this type were found.'); return; }
          // One picker at a time: V2 windows with a fixed id cannot be open twice.
          await CompendiumPicker.existing()?.close();
          new CompendiumPicker({choices, heading:`Choose ${typeLabel(this.slots[i].type)} — ${this.slots[i].label}`,
            onChoose:choice => { this.slots[i].sourceUuid = choice.uuid; this.slots[i].sourceName = choice.name; dirty(); updateSlot(i); }}).render({force:true});
        }).catch(fail);
      }
      else if (d.resetSlot !== undefined) { const i = Number(d.resetSlot); this.slots[i] = defaultSlots()[i]; dirty(); updateSlot(i); }
      else if (d.saveStages !== undefined) void saveStages(this.stages).then(() => { ui.notifications.info('FP progression saved. Review character updates to apply it.'); this.reload(); rerender(); }).catch(fail);
      else if (d.saveSlots !== undefined) void saveSlots(this.slots).then(() => { ui.notifications.info('Force Power slots saved. Review character updates to apply them.'); this.reload(); rerender(); }).catch(fail);
      else if (d.exportSync !== undefined) {
        if (!this.lastReport) { ui.notifications.warn('Apply character updates first.'); return; }
        try { saveJson({format:'tfrs-force-sync-report', schema:1, version:moduleVersion(), at:new Date().toISOString(), actors:this.lastReport}, `KyberUI-Force-Assignment-${moduleVersion()}.json`); }
        catch (err) { fail(err); }
      }
      else if (d.reviewAssign !== undefined) {
        const saved = getBlueprint();
        if (JSON.stringify(saved.stages) !== JSON.stringify(this.stages) || JSON.stringify(saved.slots) !== JSON.stringify(this.slots)) {
          ui.notifications.warn('Save your FP progression and slot changes before reviewing character updates.'); return;
        }
        button.disabled = true;
        void previewForceAssignments().then(review => { this.review = review; rerender(); }).catch(fail).finally(() => { button.disabled = false; });
      }
      else if (d.applyAssign !== undefined) void this.apply(button, rerender).catch(fail);
    });
  }
  async apply(button, rerender) {
    const review = this.review;
    if (!review) throw Error('Review character updates first');
    if (!await confirmDialog({title:'Update characters?', content:`<p>Add, keep and remove managed Force items on ${review.actors.length} character(s) exactly as previewed. There is no automatic undo: back up the world first.</p>`, yes:'Apply updates'})) return;
    button.disabled = true;
    this.review = null; // A review is used once, even after a failure.
    try {
      const report = await applyPreviewedForceAssignments(review);
      this.lastReport = report;
      const issues = report.flatMap(r => r.unresolved.map(m => `${r.actor}: ${m}`));
      const summary = report.map(r => `<tr><td>${esc(r.actor)}</td><td>${r.startingAssigned??0}/${r.startingTotal??6}</td><td>${r.created}</td><td>${r.removed}</td><td>${r.unresolved.length}</td></tr>`).join('');
      const rows = report.flatMap(r => (r.rows??[]).map(item => `<tr><td>${esc(r.actor)}</td><td>${esc(item.slot)}</td><td>${esc(item.status)}</td><td>${esc(item.detail??'')}</td></tr>`)).join('');
      await resultDialog({title:'Force assignment results', content:`<table class="tfrs-table"><tr><th>Character</th><th>Starting</th><th>Added</th><th>Removed</th><th>Needs attention</th></tr>${summary}</table><details><summary>Every slot</summary><div class="tfrs-scroll"><table class="tfrs-table"><tr><th>Character</th><th>Slot</th><th>Status</th><th>Detail</th></tr>${rows}</table></div></details>`});
      ui.notifications[issues.length?'warn':'info'](`${report.length} character(s) checked; ${issues.length} slot(s) need attention.`);
    } finally { button.disabled = false; rerender(); }
  }
}

export class ForceSetupWindow extends KyberApplication {
  static DEFAULT_OPTIONS = {id:'kyber-force-setup', window:{title:'Force setup', icon:'fa-solid fa-hand-sparkles'}, position:{width:640, height:720}};
  constructor(...args) { super(...args); this.editor = new ForceSetupEditor(); }
  html() { return this.editor.html(); }
  activateListeners(html) { this.editor.activateListeners(html.find('.tfrs-blueprint-editor'), () => void this.render()); }
}
export async function openForceAdministration() {
  if (!game.user.isGM) throw Error('GM only');
  return ForceSetupWindow.show();
}
