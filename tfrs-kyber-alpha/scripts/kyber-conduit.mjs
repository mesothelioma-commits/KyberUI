import {diceAt} from './kyber-resonance.mjs';
import {snapshotsEqual} from './mutation-safety.mjs';

export const ID = 'tfrs-kyber-alpha';
export const SETTING = 'conduitBindings';
export const FLAG = 'unarmedConduit';
export const KEY = ID + '.ConduitDamage';
export const SLUG = 'tfrs-kyber-conduit';
export const managedRule = Object.freeze({
  key: KEY, slug: SLUG, label: 'Kyber Conduit Resonance', selector: Object.freeze(['strike-damage']),
  damageType: 'force', diceNumber: 1, dieSize: 'd4', requiresEquipped: true, requiresInvestment: true
});
const owns = (actor, item) => Boolean(item && item.parent === actor && actor.items.get(item.id) === item);
export function isHandwrap(item) {
  return item?.type === 'weapon' && item.system?.category === 'unarmed' &&
    item.system.traits?.otherTags?.includes('handwraps-of-mighty-blows') === true;
}
export function resolveConduitDocument(uuid) {
  const resolve = globalThis.foundry?.utils?.fromUuidSync ?? globalThis.fromUuidSync;
  return typeof resolve === 'function' ? resolve(uuid) : null;
}
export function bindingFor(actor) {
  return game.settings.get(ID, SETTING)?.[actor.uuid] ?? null;
}
function validCarrier(actor, item, binding) {
  if (!binding || binding.schema !== 1 || typeof binding.nonce !== 'string' || !binding.nonce ||
      actor?.type !== 'character' || !owns(actor, item) || binding.itemUuid !== item.uuid ||
      !isHandwrap(item) || item.isEquipped !== true || item.isInvested !== true ||
      !snapshotsEqual(item.flags?.[ID]?.[FLAG] ?? null, binding)) return false;
  const active = actor.items.filter(i => isHandwrap(i) && i.isEquipped && i.isInvested);
  if (active.length !== 1 || active[0] !== item) return false;
  // Count managed and experimental producers across all Items, including inactive ones.
  const storedRules = i => i._source?.system?.rules ?? i.system?.rules ?? [];
  const rules = [...actor.items].flatMap(storedRules);
  const candidates = rules.filter(r => r.key === KEY || r.slug === SLUG ||
    r.key === 'tfrs-kyber-u01t-test.KyberConduitProbe' || r.slug === 'tfrs-kyber-u01t-conduit-only');
  return candidates.length === 1 && storedRules(item).includes(candidates[0]) &&
    snapshotsEqual(candidates[0], managedRule);
}

export function worldCharacter(actor) {
  return actor?.type === 'character' && !actor.isToken && /^Actor\.[a-zA-Z0-9_-]+$/.test(actor.uuid);
}
/** Lighting uses only an exact already-approved conduit witness; it deliberately
 * does not depend on equipped/invested/ignition (combat qualification remains
 * separately enforced by validCarrier). Never let a legacy `kyber` handwrap tag
 * become an alternative conduit grant or a general Kyber weapon.
 */
export function isConduitLightingCarrier(item) {
  const actor = item?.parent;
  if (!worldCharacter(actor) || !isHandwrap(item) || !owns(actor,item)) return false;
  let binding;
  try { binding = bindingFor(actor); } catch { return false; }
  if (binding?.schema !== 1 || typeof binding.nonce !== 'string' || !binding.nonce ||
      binding.itemUuid !== item.uuid ||
      !snapshotsEqual(item.flags?.[ID]?.[FLAG] ?? null,binding)) return false;
  const rules = item._source?.system?.rules ?? item.system?.rules ?? [];
  return Array.isArray(rules) && rules.filter(r => r?.key===KEY || r?.slug===SLUG).length===1 &&
    rules.some(r => snapshotsEqual(r,managedRule));
}
/** Strict read-only HUD witness: describe a currently qualified native Fist,
 * without creating a replacement strike or modifying PF2e's formula. */
export function conduitHudContext(actor) {
  if (!registryOwned() || !worldCharacter(actor)) return null;
  const level = actor.system?.details?.level?.value;
  const item = actor.items?.find?.(isConduitLightingCarrier);
  const actions = actor.system?.actions?.filter(a => a.item?.id==='xxxxxxFISTxxxxxx') ?? [];
  if (!item || actions.length!==1 || !qualifies(actor,item,actions[0].item,{test:new Set()},level)) return null;
  const [diceNumber,dieSize]=diceAt(level);
  return {itemId:item.id,weaponId:actions[0].item.id, diceNumber,dieSize,
    label:`+${diceNumber}${dieSize} Force`};
}

function ordinaryOptions(options) {
  const valid = value => typeof value === 'string' && value !== 'item:trait:kyber';
  if (Array.isArray(options)) {
    for (let i = 0; i < options.length; i++) {
      if (!Object.hasOwn(options, i) || !valid(options[i])) return false;
    }
    return true;
  }
  if (!(options instanceof Set)) return false;
  for (const value of Set.prototype.values.call(options)) if (!valid(value)) return false;
  return true;
}

function storedGrant(generator) {
  return generator.item._source?.system?.rules?.[generator.sourceIndex];
}

const TIGER_STANCE = 'Compendium.pf2e.feat-effects.Item.pf9yvKNg6jZLrE30';

function powerfulFistGrant(actor) {
  const feats = actor.items.filter(i => i.type === 'feat' && i.system?.slug === 'powerful-fist');
  if (feats.length !== 1 || !owns(actor, feats[0])) return null;
  const feat = feats[0];
  const isFist = r => r?.key === 'Strike' && r.fist === true;
  const grants = feat.system.rules?.filter(isFist);
  const active = feat.rules?.filter(r => isFist(r) && r.ignored !== true);
  if (grants?.length !== 1 || active?.length !== 1) return null;
  const rule = active[0];
  return rule.item === feat && Number.isInteger(rule.sourceIndex) &&
    feat.system.rules[rule.sourceIndex] === grants[0] && isFist(storedGrant(rule)) ? rule : null;
}

function activeTigerStance(item) {
  return item?.type === 'effect' && item.isExpired === false &&
    (item.sourceId === TIGER_STANCE || item._stats?.compendiumSource === TIGER_STANCE);
}

function nativeConduitStrike(actor, weapon) {
  if (weapon?.parent !== actor || weapon.type !== 'weapon' || weapon.system?.category !== 'unarmed' ||
      !Array.isArray(weapon.system.traits?.value) || weapon.system.traits.value.includes('kyber')) return false;
  const rule = weapon.rule;
  if (rule?.key !== 'Strike' || rule.ignored === true) return false;
  const actions = actor.system.actions?.filter(a => a.item?.id === weapon.id);
  if (actions?.length !== 1 || actions[0].item !== weapon) return false;
  const fist = powerfulFistGrant(actor);
  if (!fist) return false;
  if (weapon.system.slug === 'fist')
    return rule === fist && weapon.id === 'xxxxxxFISTxxxxxx' && weapon.system.baseItem === 'fist';
  // PF2e uses the owning effect's ID for stance weapons. The prepared weapon
  // and effect have the same UUID. Verify the rule that produced the weapon.
  const effect = rule.item;
  if (weapon.system.slug !== 'tiger-claw' || rule.slug !== 'tiger-claw' || rule.fist === true ||
      !activeTigerStance(effect) || !owns(actor,effect) || weapon.id !== effect.id ||
      !effect.rules?.includes(rule) || !Number.isInteger(rule.sourceIndex) ||
      actor.items.filter(activeTigerStance).length !== 1) return false;
  const isClaw = r => r?.key === 'Strike' && r.category === 'unarmed' && r.slug === 'tiger-claw';
  const grants = effect.system.rules?.filter(isClaw);
  return grants?.length === 1 && grants[0] === effect.system.rules[rule.sourceIndex] && isClaw(storedGrant(rule));
}

export function qualifies(actor, item, weapon, context, level) {
  if (!actor || !item || !weapon || game.modules.get('tfrs-kyber-u01t-test')?.active ||
      actor.system?.details?.level?.value !== level || !worldCharacter(actor) || !ordinaryOptions(context?.test) ||
      !nativeConduitStrike(actor, weapon)) return false;
  const binding = bindingFor(actor);
  if (!validCarrier(actor, item, binding)) return false;
  // A synthetic UUID must resolve to its synthetic Actor, never the base actor ID.
  const live = resolveConduitDocument(actor.uuid);
  if (!worldCharacter(live) || live.uuid !== actor.uuid || live.system?.details?.level?.value !== level) return false;
  if (live === actor) return true;
  // A coherent prepared clone still needs a matching, currently valid source chain.
  const liveItem = live.items.get(item.id);
  if (liveItem?.uuid !== item.uuid || !validCarrier(live, liveItem, binding)) return false;
  const matches = live.system.actions?.filter(a => a.item?.id === weapon.id) ?? [];
  return matches.length === 1 && nativeConduitStrike(live, matches[0].item) &&
    matches[0].item.rule.sourceIndex === weapon.rule.sourceIndex &&
    snapshotsEqual(storedGrant(matches[0].item.rule), storedGrant(weapon.rule)) &&
    snapshotsEqual(matches[0].item.rule.item.system.rules[weapon.rule.sourceIndex],
      weapon.rule.item.system.rules[weapon.rule.sourceIndex]) &&
    matches[0].item.rule.item.uuid === weapon.rule.item.uuid &&
    matches[0].item.uuid === weapon.uuid;
}

let ownedClass;
export function registryOwned() {
  return !!ownedClass && game.pf2e?.RuleElements?.custom?.[KEY] === ownedClass;
}
export function registerRule() {
  const registry = game.pf2e?.RuleElements;
  const Native = registry?.builtin?.DamageDice;
  if (typeof Native !== 'function' || !registry.custom || KEY in registry.custom || KEY in registry.builtin) return false;
  // One guarded native callback per preparation pool, even on repeated preparation calls.
  const pools = new WeakSet();
  class ConduitDamage extends Native {
    beforePrepareData() {
      const actor = this.actor, item = this.item;
      const level = actor?.system?.details?.level?.value;
      const nonce = item?.flags?.[ID]?.[FLAG]?.nonce;
      if (!nonce || this.ignored || !isHandwrap(item) || !Number.isInteger(level) || level < 1 ||
          !(this.selector === 'strike-damage' || (Array.isArray(this.selector) &&
            this.selector.length === 1 && this.selector[0] === 'strike-damage')) || !actor.synthetics?.damageDice) return;
      const dice = actor.synthetics.damageDice;
      const pool = dice['strike-damage'] ??= [];
      if (!Array.isArray(pool) || pools.has(pool)) return;
      const prior = pool.slice();
      [this.diceNumber, this.dieSize] = diceAt(level);
      try {
        super.beforePrepareData();
        const delegate = pool[prior.length];
        if (dice['strike-damage'] !== pool || pool.length !== prior.length + 1 ||
            !prior.every((fn, i) => pool[i] === fn) || typeof delegate !== 'function') return;
        pool[prior.length] = context => {
          try {
            if (!registryOwned() || item.flags?.[ID]?.[FLAG]?.nonce !== nonce ||
                !qualifies(actor, item, context?.resolvables?.weapon, context, level)) return null;
          } catch { return null; }
          return delegate(context);
        };
        pools.add(pool);
      } finally {
        // Never leave an unguarded native delegate after an unsupported synchronous registration.
        if (!pools.has(pool)) {
          pool.splice(0, pool.length, ...prior);
          dice['strike-damage'] = pool;
        }
      }
    }
  }
  registry.custom[KEY] = ConduitDamage;
  ownedClass = ConduitDamage;
  return registryOwned();
}
