/** Shared Foundry V14 ApplicationV2 base for every KyberUI window. */
import {query} from './kyber-ui-helpers.mjs';

const ApplicationV2 = globalThis.foundry?.applications?.api?.ApplicationV2 ?? class MissingApplicationV2 {
  constructor() { throw Error('KyberUI requires Foundry V14 ApplicationV2.'); }
};

/**
 * Subclasses implement html() (or an async renderBody()) returning trusted,
 * already-escaped markup, and optionally activateListeners(html) where html is
 * a query() view of the window content.
 */
export class KyberApplication extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    classes: ['tfrs-kyber-panel'],
    window: {resizable: true},
    position: {width: 560, height: 'auto'}
  };

  /** Return an existing open instance of this class, if any. */
  static existing() {
    const open = [...(globalThis.foundry?.applications?.instances?.values?.() ?? []), ...Object.values(globalThis.ui?.windows ?? {})];
    return open.find(app => app instanceof this) ?? null;
  }
  /** Open, or bring forward and refresh, the single window of this class. */
  static show(configure) {
    const app = this.existing() ?? new this();
    configure?.(app);
    if (app.rendered) { app.bringToTop?.(); void app.render(); }
    else void app.render({force: true});
    return app;
  }

  async renderBody() { return this.html(); }
  html() { return ''; }

  async _renderHTML(_context, _options) { return this.renderBody(); }

  _replaceHTML(result, content, _options) {
    // Keep the user's place when a preview or result re-renders the window.
    // Panel tabs are the scrolling element; standalone windows scroll their form.
    const scrollers = '.tfrs-form, .tfrs-tab';
    const forms = [...content.querySelectorAll(scrollers)].map(form => form.scrollTop);
    const outer = content.scrollTop;
    content.innerHTML = result;
    content.querySelectorAll(scrollers).forEach((form, index) => { form.scrollTop = forms[index] ?? 0; });
    content.scrollTop = outer;
  }

  _onFirstRender(context, options) {
    super._onFirstRender?.(context, options);
    // Older V1 form windows swallowed implicit submission. Without this, Enter in a
    // single-field form would navigate the page and reload Foundry.
    this.element?.addEventListener?.('submit', event => event.preventDefault());
    this._fitOnResize ??= () => this.fitTabs();
    globalThis.addEventListener?.('resize', this._fitOnResize);
  }

  _onClose(options) {
    super._onClose?.(options);
    if (this._fitOnResize) globalThis.removeEventListener?.('resize', this._fitOnResize);
  }

  /** Foundry calls this after the window moves or is resized. */
  _onPosition(position) {
    super._onPosition?.(position);
    this.fitTabs();
  }

  /**
   * RC55: keep the bottom of the open panel tab on screen. CSS caps the window
   * and the tab; this also accounts for where the window actually sits, so the
   * last section can always be scrolled into view.
   */
  fitTabs() {
    const root = this.element, view = Number(globalThis.innerHeight);
    if (!root?.querySelectorAll || !(view > 0)) return;
    const footer = root.querySelector('.kyber-panel > .tfrs-footer');
    const reserve = Math.ceil(footer?.getBoundingClientRect?.().height ?? 0) + 12;
    for (const tab of root.querySelectorAll('.kyber-panel > .tfrs-tab')) {
      if (tab.hidden) continue;
      tab.style.maxHeight = '';
      const room = Math.floor(view - tab.getBoundingClientRect().top - reserve);
      if (Number.isFinite(room)) tab.style.maxHeight = `${Math.max(160, room)}px`;
    }
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    const content = this.element?.querySelector?.('.window-content') ?? this.element;
    this.activateListeners(query(content));
    this.fitTabs();
  }

  activateListeners(_html) {}

  /** Run a UI action: report errors to the GM/player, then refresh. */
  async run(action) {
    try { await action(); }
    catch (error) {
      console.error('KyberUI', error);
      globalThis.ui?.notifications?.error(`KyberUI: ${error?.message ?? String(error)}`);
    }
    if (this.rendered) await this.render();
  }
}
