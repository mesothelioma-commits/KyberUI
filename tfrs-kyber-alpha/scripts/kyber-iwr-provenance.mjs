/** RC25 research-only: consumes PF2e damage chat snapshots, no actor mutations.
 * Explicitly refuses to infer source-to-instance mapping from damage type alone. */
export const CRYSTAL_SLUG = 'tfrs-kyber-resonance';
export function assessChatDamageOrigin({ dice, modifiers, instances, contextType, originItemKyber } = {}) {
 const reject=(reason)=>({status:'BLOCKED',reason});
 if(contextType !== 'damage-roll' || originItemKyber !== true) return reject('not-proven-kyber-strike');
 if(!Array.isArray(dice) || !Array.isArray(modifiers) || !Array.isArray(instances)) return reject('incomplete-input');
 const active=dice.filter(x=>x && x.enabled===true && x.ignored!==true);
 const resonance=active.filter(x=>x.slug===CRYSTAL_SLUG);
 if(resonance.length!==1) return reject('resonance-not-unique');
 const crystal=resonance[0];
 if(crystal.damageType!=='force'||!Number.isInteger(crystal.diceNumber)||crystal.diceNumber<1|| !/^d(4|6)$/.test(crystal.dieSize||'')) return reject('invalid-resonance-configuration');
 if(active.some(x=>x!==crystal && x.damageType==='force')) return reject('additional-force-dice');
 if(modifiers.some(x=>x?.damageType==='force' && x?.enabled!==false && x?.ignored!==true)) return reject('additional-force-modifier');
 const force=instances.filter(x=>x?.type==='force');
 if(force.length!==1 || !Number.isFinite(force[0].total) || force[0].total<0) return reject('force-instance-not-unique');
 if(instances.some(x=>x?.type==='force' && (x.persistent || x.category==='splash'))) return reject('unhandled-force-category');
 // A unique source and instance are suggestive but do not prove completeness
 // or that other PF2e formula contributions are absent.
 return {status:'RESEARCH_ONLY',reason:'unique-candidate-without-construction-time-binding',forceInstanceTotal:force[0].total};
}
