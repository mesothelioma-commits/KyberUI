import {CRYSTAL_SLUG} from './kyber-iwr-provenance.mjs';

const kyberTraitOption = 'item:trait:kyber';

// Existing RC44 training feats predate PF2e's hideIfDisabled setting in our rule.
// Apply the same presentation on the rendered dialog without updating the feat.
export function hideLegacyResonanceRow(dialog, html) {
  const context = dialog.context;
  const options = context?.options;
  const dice = dialog.formulaData?.dice;
  const root = html?.[0] ?? html;
  if (context?.type !== 'damage-roll' || !(options instanceof Set) || options.has(kyberTraitOption) ||
      !Array.isArray(dice) || !root?.querySelectorAll) return;

  const actor = context.self?.actor;
  for (const input of root.querySelectorAll('.modifier-container.dice input[data-dice-index]')) {
    const index = input.dataset.diceIndex;
    if (!/^\d+$/.test(index) || input.checked) continue;
    const die = dice[Number(index)];
    if (die?.slug !== CRYSTAL_SLUG || die.enabled !== false || die.hideIfDisabled ||
        die.selector !== 'strike-damage' || die.damageType !== 'force' ||
        die.predicate?.length !== 1 || die.predicate[0] !== kyberTraitOption ||
        typeof die.source !== 'string') continue;

    const source = actor?.items?.get(die.source.split('.').at(-1)) ??
      globalThis.foundry?.utils?.fromUuidSync?.(die.source);
    if (source?.uuid !== die.source || source.type !== 'feat' ||
        source.system?.slug !== 'tfrs-kyber-combat-training' ||
        source.getFlag?.('tfrs-kyber-alpha','managed') !== true) continue;
    input.closest('.dialog-row.off')?.classList.add('hidden');
  }
}
