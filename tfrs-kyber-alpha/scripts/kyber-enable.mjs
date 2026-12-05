/**
 * RC55: Force and Kyber options are opt-in per character.
 *
 * A character is enabled when the GM turned it on with "Enable Force and Kyber
 * Options", or when it already carries KyberUI-managed Kyber training or a
 * managed Force Powers entry from an earlier build. Existing characters
 * therefore keep everything they already have.
 */
const ID = 'tfrs-kyber-alpha';
export const KYBER_TRAINING_SLUG = 'tfrs-kyber-combat-training';
export const FORCE_ENTRY_KEY = 'universal-force-entry';
export const ENABLED_FLAG = 'kyberEnabled';
const ORDER = ['cha','wis','int']; // tie-break: CHA, then WIS, then INT

export function hasManagedKyberTraining(actor) {
  return !!actor?.items?.find?.(i => i.type === 'feat' && (i.system?.slug === KYBER_TRAINING_SLUG || i.getFlag?.(ID,'managed') === true));
}
export function hasManagedForceEntry(actor) {
  return !!actor?.items?.find?.(i => i.getFlag?.(ID,'runtimeKey') === FORCE_ENTRY_KEY);
}
export function isKyberEnabled(actor) {
  if (actor?.type !== 'character') return false;
  return actor.getFlag?.(ID,ENABLED_FLAG) === true || hasManagedKyberTraining(actor) || hasManagedForceEntry(actor);
}
/** Characters that Force and Kyber world-wide updates may touch. */
export function enabledCharacters(actors = globalThis.game?.actors?.contents ?? []) {
  return [...actors].filter(isKyberEnabled);
}
/** Highest of INT, WIS and CHA modifiers; ties go to CHA, then WIS. */
export function highestMentalAttribute(actor) {
  const mod = key => {
    const n = Number(actor?.system?.abilities?.[key]?.mod);
    return Number.isFinite(n) ? n : -Infinity;
  };
  return ORDER.reduce((best, key) => (mod(key) > mod(best) ? key : best), ORDER[0]);
}
