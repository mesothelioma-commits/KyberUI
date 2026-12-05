/**
 * Kyber weapon control placement beside PF2e Strike auxiliary actions.
 * PF2e v14's native Strike template uses <li data-strike data-action-index>,
 * NOT a weapon data-item-id. The index refers to actor.system.actions and its
 * actual action.item.id; never identify a weapon by its displayed name.
 */
const auxiliarySelectors = [
  '.auxiliary-actions', '.auxiliary-action-buttons', '.strike-auxiliary-actions',
  '.strike-auxiliary', '.item-auxiliary-actions', '[data-strike-auxiliary]'
];
const legacyRowSelectors = '.strike, .strike-row, .strike-entry, .item[data-item-id], li[data-item-id]';

/** Resolve a native Strike only through its actual owned Item identity. */
export function strikeIndexForWeapon(actions, itemId) {
  if (!Array.isArray(actions) || typeof itemId !== 'string' || !itemId) return null;
  const matches = [];
  for (let i = 0; i < actions.length; i++) {
    const action = actions[i];
    if (action?.item?.id === itemId && action?.type === 'strike') matches.push(i);
  }
  return matches.length === 1 ? matches[0] : null;
}

/** Supports PF2e V14 index-based rows, with an explicit legacy Item-ID fallback. */
export function findStrikeRow(actionsTab, itemId, {actions = null} = {}) {
  if (!actionsTab?.querySelectorAll || typeof itemId !== 'string' || !itemId) return null;
  const index = strikeIndexForWeapon(actions, itemId);
  if (index !== null) {
    const rows = [...actionsTab.querySelectorAll('[data-strikes] [data-strike][data-action-index], [data-strike][data-action-index]')];
    const matches = rows.filter(row => row.dataset?.actionIndex === String(index));
    if (matches.length === 1) return matches[0];
    // Never substitute a different row by visible weapon name.
    if (matches.length > 1) return null;
  }
  const matches = [...actionsTab.querySelectorAll('[data-item-id]')]
    .filter(element => element.dataset?.itemId === itemId)
    .map(element => element.closest?.(legacyRowSelectors) ?? element)
    .filter(row => !!row);
  return matches.length === 1 ? matches[0] : null;
}

export function findStrikeAuxiliarySlot(row) {
  if (!row?.querySelector) return null;
  // Native PF2e V14: <li data-strike>...<section><div class="auxiliary-actions">...
  for (const selector of auxiliarySelectors) {
    const slot = row.querySelector(selector);
    if (slot) return slot;
  }
  for (const selector of ['[data-action="auxiliary-action"]',
    '[data-action="draw-item"]', '[data-action="change-carry-type"]']) {
    const action = row.querySelector(selector);
    if (action?.parentElement) return action.parentElement;
  }
  // The native auxiliary section may be absent when a weapon has no free hands;
  // keep the control inside the confirmed Strike's section, never at tab level.
  return row.querySelector(':scope > section') ?? row;
}

export function mountStrikeAction(actionsTab, itemId, button,
  {actions = null, createElement = name => document.createElement(name)} = {}) {
  const row = findStrikeRow(actionsTab, itemId, {actions});
  if (!row) return false;
  const group = node => node?.dataset?.kyberStrikeActionId??
    (['ignite','extinguish'].includes(node?.dataset?.kyberStrikeKind)?'blade':node?.dataset?.kyberStrikeKind);
  const existing = [...(row.querySelectorAll?.('[data-kyber-strike-item]') ?? [])]
    .find(node => node.dataset?.kyberStrikeItem === itemId && group(node)===group(button));
  if (existing) {
    if (existing.dataset?.kyberStrikeKind === button.dataset?.kyberStrikeKind &&
        existing.title === button.title && existing.textContent === button.textContent) return true;
    existing.replaceWith(button);
    return true;
  }
  const slot = findStrikeAuxiliarySlot(row);
  if (!slot?.appendChild) return false;
  // Place in the native action rail, or create a narrowly scoped rail within
  // the confirmed Strike. Never append to the generic Actions-tab header.
  if (slot === row || slot.matches?.(':scope > section')) {
    const wrapper = createElement('div');
    wrapper.className = 'auxiliary-actions kyber-native-auxiliary-actions';
    wrapper.appendChild(button);slot.appendChild(wrapper);
  } else slot.appendChild(button);
  return true;
}
