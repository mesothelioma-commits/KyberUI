// KyberUI approved Force definitions, 2026-10-14 rule reconciliation.
// Pure module: no world writes or Foundry globals on import.
export const FORCE_CATALOG = Object.freeze([
  ['force-telekinesis','Force Telekinesis','Telekinetic Hand',0,1,'starting'],
  ['force-throw','Force Throw','Telekinetic Projectile',0,1,'starting'],
  ['force-sense','Force Sense','Detect Magic',0,1,'starting'],
  ['force-jump','Force Jump','Jump',1,1,'starting'],
  ['force-speed','Force Speed','Fleet Step',1,1,'starting'],
  ['mind-trick','Mind Trick','Command',1,1,'starting'],
  ['battle-focus','Battle Focus','Bless',1,3,'Battle Meditation'],
  ['battle-suppression','Battle Suppression','Bane',1,3,'Battle Meditation'],
  ['force-clarity','Force Clarity','Clear Mind',2,3,'Battle Meditation'],
  ['combat-precognition','Combat Precognition','Sure Strike',1,3,'Battle Meditation'],
  ['force-push','Force Push','Hydraulic Push',1,3,'Telekinesis'],
  ['force-pull','Force Pull','Gravitational Pull',1,3,'Telekinesis'],
  ['force-grip','Force Grip','Telekinetic Maneuver',2,3,'Telekinesis'],
  ['force-lift','Force Lift','Telekinetic Haul',5,9,'Telekinesis'],
  ['force-fear','Force Fear','Fear',1,3,'Telepathy'],
  ['force-persuasion','Force Persuasion','Charm',1,3,'Telepathy'],
  ['force-weakening','Force Weakening','Enfeeble',1,3,'Telepathy'],
  ['read-thoughts','Read Thoughts','Mind Reading',3,5,'Telepathy'],
  ['force-premonition','Force Premonition','Augury',2,3,'Force Sense'],
  ['force-sight','Force Sight','See the Unseen',2,3,'Force Sense'],
  ['force-hearing','Force Hearing','Clairaudience',3,5,'Force Sense'],
  ['force-vision','Force Vision','Clairvoyance',4,7,'Force Sense']
].map(([id,name,spell,rank,minLevel,discipline])=>Object.freeze({id,name,spell,rank,minLevel,discipline})));
export const STARTING_POWERS=Object.freeze(FORCE_CATALOG.filter(p=>p.discipline==='starting').map(p=>p.id));
export const SKILL_ALIASES=Object.freeze({religion:'Force Traditions',occultism:'Esoteric Force Lore',arcana:'Force Theory'});
export function fpMaximum(level){if(!Number.isInteger(level)||level<1||level>20)throw Error('PC level must be 1–20');return level>=11?7:level>=5?5:3}
export function forceRank(level){if(!Number.isInteger(level)||level<1||level>20)throw Error('PC level must be 1–20');return level>=17?3:level>=9?2:1}
export function forceMaxSpellRank(level){if(!Number.isInteger(level)||level<1||level>20)throw Error('PC level must be 1–20');return Math.min(10,Math.ceil(level/2))}
export function extraPowerSlots(level){if(!Number.isInteger(level)||level<1||level>20)throw Error('PC level must be 1–20');return Math.max(0,Math.min(9,Math.floor((level-1)/2)))}
export function forceStatistic(level,attributeModifier){const rank=forceRank(level);return {rank,attack:level+2*rank+attributeModifier,dc:10+level+2*rank+attributeModifier}}
export function allowedPower(powerId,level){const p=FORCE_CATALOG.find(p=>p.id===powerId);return !!p&&level>=p.minLevel&&p.rank<=forceMaxSpellRank(level)}
