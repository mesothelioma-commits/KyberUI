/**
 * Optional PF2e HUD 2.57.x Spells-sidebar Force Point display and Refocus.
 * No PF2e HUD imports, private API patches, native Focus edits, or required dependency.
 * This deliberately uses the existing Kyber refocus transaction.
 */
import {getForceState} from './force-state.mjs';

const HUD_ID = 'pf2e-hud';
const sessions = new Set();
const observers = new WeakMap();

function isActive() {
  return globalThis.game?.modules?.get?.(HUD_ID)?.active === true;
}

export function isPf2eHudSpells(app) {
  return !!(isActive() && app?.name === 'spells' && app?.parent?.actor?.type === 'character' &&
    (app.constructor?.name === 'SpellsSidebarPF2eHUD' ||
     app.element?.classList?.contains?.('pf2e-hud-element')));
}

function authorized(actor) {
  return !!(actor && (globalThis.game?.user?.isGM === true || actor.isOwner === true));
}

/** Target only the named PF2e HUD spells sidebar: never the actor sheet or native Focus slider. */
function spellsList(root) {
  if (!root?.querySelector) return null;
  const inner = root.matches?.('.inner[data-sidebar="spells"]')
    ? root : root.querySelector('.inner[data-sidebar="spells"]');
  if (inner) return inner.querySelector('.item-list');
  // Before ApplicationV2 has attached its wrapper, the pending fragment can be the list itself.
  if (root.matches?.('.item-list') && root.closest?.('[data-sidebar="spells"]')) return root;
  return null;
}

function renderState(row, actor) {
  const value = row.querySelector('[data-kyber-hud-fp-value]');
  const button = row.querySelector('[data-kyber-hud-refocus]');
  if (!value || !button) return false;
  const fp = getForceState(actor);
  const text = `${fp.current} / ${fp.max}`;
  if (value.textContent !== text) value.textContent = text;
  value.setAttribute('aria-label', `Kyber Force Points ${fp.current} of ${fp.max}`);
  value.title = `Kyber Force Points: ${fp.current} of ${fp.max}. Separate from PF2e class Focus Points.`;
  button.disabled = !authorized(actor) || fp.current >= fp.max;
  button.title = fp.current >= fp.max
    ? 'Force Points are full'
    : 'Refocus: restore 1 Force Point after 10 uninterrupted minutes; does not advance world time';
  return true;
}

/** Idempotent, read-only mount. Only click invokes the existing authorized Kyber transaction. */
export function injectKyberPf2eHudForce(app, root) {
  if (!isPf2eHudSpells(app)) return false;
  const actor = app.parent.actor;
  if (!authorized(actor)) return false;
  const list = spellsList(root);
  if (!list) return false;

  let row = list.querySelector('[data-kyber-hud-force]');
  if (row && row.dataset.kyberActorUuid !== actor.uuid) {
    row.remove();
    row = null;
  }
  if (!row) {
    row = document.createElement('header');
    row.className = 'kyber-pf2e-hud-force';
    row.dataset.kyberHudForce = '1';
    row.dataset.filterValue = 'force points fp refocus kyber';
    row.dataset.kyberActorUuid = actor.uuid;

    const label = document.createElement('div');
    label.className = 'name';
    label.textContent = 'Force Points';

    const controls = document.createElement('div');
    controls.className = 'controls kyber-hud-force-controls';

    const count = document.createElement('span');
    count.className = 'kyber-hud-fp-value';
    count.dataset.kyberHudFpValue = '1';
    count.setAttribute('role', 'status');
    count.setAttribute('aria-live', 'polite');

    const refocus = document.createElement('button');
    refocus.type = 'button';
    refocus.className = 'kyber-hud-refocus-button';
    refocus.dataset.kyberHudRefocus = '1';
    refocus.textContent = 'Refocus +1';
    refocus.setAttribute('aria-label', 'Refocus: restore 1 Kyber Force Point after 10 minutes');
    refocus.addEventListener('click', async event => {
      event.preventDefault();
      event.stopPropagation();
      if (refocus.disabled) return;
      // The HUD can be rebound to another token while a pending button exists.
      const current = app.parent?.actor;
      if (current?.uuid !== row.dataset.kyberActorUuid || !authorized(current)) {
        globalThis.ui?.notifications?.warn?.('The selected actor changed; reopen the Spells sidebar');
        return;
      }
      refocus.disabled = true;
      try {
        const {executeRefocus} = await import('./sheet-integration.mjs');
        await executeRefocus(current, refocus);
      } catch (error) {
        globalThis.ui?.notifications?.error?.(`Kyber Refocus: ${error?.message ?? String(error)}`);
      } finally {
        if (app.parent?.actor?.uuid === row.dataset.kyberActorUuid) renderState(row, current);
      }
    });

    controls.appendChild(count);
    controls.appendChild(refocus);
    row.appendChild(label);
    row.appendChild(controls);
    list.prepend(row);
  }
  return renderState(row, actor);
}

function mountedRoot(app) {
  const el = app?.element;
  return el && typeof el.querySelector === 'function' ? el : el?.[0] ?? null;
}

function refreshOpenSpells(app) {
  const root = mountedRoot(app);
  if (root?.isConnected) injectKyberPf2eHudForce(app, root);
}

/** Register once during Kyber UI init; entirely inert if PF2e HUD is absent/disabled. */
export function registerPf2eHudForceIntegration() {
  Hooks.on('renderApplicationV2', (app, html) => {
    if (!isPf2eHudSpells(app)) return;
    sessions.add(app);
    const pending = html?.querySelector ? html : html?.[0];
    if (pending?.querySelector) injectKyberPf2eHudForce(app, pending);

    const install = () => {
      observers.get(app)?.disconnect();
      const root = mountedRoot(app);
      if (!root?.isConnected) return;
      injectKyberPf2eHudForce(app, root);
      if (typeof MutationObserver === 'function') {
        const observer = new MutationObserver(() => {
          if (!root.isConnected) { observer.disconnect(); return; }
          injectKyberPf2eHudForce(app, root);
        });
        observer.observe(root, {childList: true, subtree: true});
        observers.set(app, observer);
      }
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(install);
    else install();
  });
  Hooks.on('updateActor', actor => {
    for (const app of sessions) {
      if (app.parent?.actor?.uuid === actor?.uuid) refreshOpenSpells(app);
    }
  });
  // Synthetic Actor state may arrive through the owning TokenDocument's ActorDelta.
  Hooks.on('updateToken', () => {
    for (const app of sessions) refreshOpenSpells(app);
  });
  Hooks.on('closeApplicationV2', app => {
    sessions.delete(app);
    observers.get(app)?.disconnect();
    observers.delete(app);
  });
}
