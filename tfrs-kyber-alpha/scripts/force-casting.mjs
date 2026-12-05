// Safe native PF2e spell catalog resolver and readiness report.
// READ-ONLY: does not create spells, spend FP, or initiate a cast.
import {FORCE_CATALOG,forceMaxSpellRank,allowedPower} from './force-rules.mjs';
const normalized=s=>String(s??'').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,'');
const spellRank=doc=>{
 if(doc?.system?.traits?.value?.includes('cantrip'))return 0;
 const r=doc?.system?.level?.value ?? doc?.system?.rank ?? doc?.system?.level;
 return Number.isInteger(Number(r))?Number(r):null;
};
export function spellMatches(power,doc){
 const name=normalized(doc?.name),slug=normalized(doc?.system?.slug??doc?.slug);
 return name===normalized(power.spell)||slug===normalized(power.spell);
}
export function castingPreflight(powerId,level,forceState,spell){
 const power=FORCE_CATALOG.find(x=>x.id===powerId);
 if(!power)throw Error('Unknown Force Power');
 const errors=[];
 if(!forceState?.known?.includes(powerId))errors.push('Power is not known');
 if(!allowedPower(powerId,level))errors.push('Power not available at this character level');
 if(!forceState?.attribute)errors.push('Force casting attribute not chosen');
 if(power.rank>0&&(!Number.isInteger(forceState?.current)||forceState.current<1))errors.push('Insufficient Force Points');
 if(!spell)errors.push('Matching PF2e spell not resolved');
 const resolvedRank=spell?spellRank(spell):null;
 if(spell&&resolvedRank!==null&&resolvedRank!==power.rank)errors.push(`PF2e base rank ${resolvedRank} conflicts with approved rank ${power.rank}`);
 if(spell&&resolvedRank===null)errors.push('PF2e base rank unavailable for verification');
 const rank=power.rank===0?forceMaxSpellRank(level):Math.max(power.rank,forceMaxSpellRank(level));
 return {id:power.id,name:power.name,spell:power.spell,baseRank:power.rank,resolvedRank,castRank:rank,fpCost:power.rank===0?0:1,ready:errors.length===0,errors,spellFound:!!spell};
}
export async function auditSpellCatalog(packs){
 const entries=FORCE_CATALOG.map(p=>({power:p.id,name:p.name,spell:p.spell,expectedRank:p.rank,found:false,pack:null,uuid:null,ambiguity:false,rankVerified:false,rankMismatch:false}));
 const indexed=[],skipped=[];
 for(const pack of packs){
  if(pack.metadata?.type!=='Item'||!(pack.metadata?.id??pack.collection??'').startsWith('pf2e.'))continue;
  try{
   const index=await pack.getIndex({fields:['system.slug','system.level.value','system.rank','system.traits.value','type']});
   for(const row of index){
    if(row.type!=='spell')continue;
    indexed.push({name:row.name,system:row.system,uuid:`Compendium.${pack.collection}.${row._id}`,pack:pack.collection});
   }
  }catch(e){skipped.push({pack:pack.collection,reason:String(e?.message??e)});}
 }
 for(const entry of entries){
  const matches=indexed.filter(d=>spellMatches({spell:entry.spell},d));
  // Prefer a rank match over a similarly named legacy or variant spell.
  matches.sort((a,b)=>Number(spellRank(b)===entry.expectedRank)-Number(spellRank(a)===entry.expectedRank));
  if(matches.length){
   const selected=matches[0],r=spellRank(selected);
   entry.found=true;entry.uuid=selected.uuid;entry.pack=selected.pack;
   entry.ambiguity=matches.length>1;entry.rankVerified=r!==null&&r===entry.expectedRank;
   entry.rankMismatch=r!==null&&r!==entry.expectedRank;entry.resolvedRank=r;
  }
 }
 return {entries,total:entries.length,found:entries.filter(x=>x.found).length,missing:entries.filter(x=>!x.found).map(x=>x.spell),ambiguous:entries.filter(x=>x.ambiguity).map(x=>x.spell),rankMismatches:entries.filter(x=>x.rankMismatch).map(x=>({spell:x.spell,expected:x.expectedRank,found:x.resolvedRank})),rankUnverified:entries.filter(x=>x.found&&!x.rankVerified&&!x.rankMismatch).map(x=>x.spell),skipped,note:'Read-only matching of indexed PF2e spell names/slugs and base ranks. Live casting, spell tradition, actions, targets, saves, heightening and FP payment remain unverified.'};
}
export function characterForceReadiness(actor,forceState,audit){
 const s=forceState;
 const report=[];
 for(const id of s?.known??[]){
  const match=audit?.entries?.find(e=>e.power===id);
  const p=FORCE_CATALOG.find(e=>e.id===id);
  if(!p)continue;
  const pre=castingPreflight(id,s.level,s,match?.found?{system:{level:{value:match.resolvedRank}}}:null);
  if(match?.ambiguity)pre.errors.push('Multiple compendium matches — GM must review');
  if(match?.rankMismatch)pre.errors.push('Compendium spell rank mismatch');
  pre.ready=pre.errors.length===0;
  report.push({...pre,uuid:match?.uuid??null});
 }
 return {actor:actor?.name??null,level:s?.level??null,forceAttribute:s?.attribute??null,currentFp:s?.current??null,maxFp:s?.max??null,powers:report,ready:report.filter(x=>x.ready).length,blocked:report.filter(x=>!x.ready).length,disclaimer:'Diagnostic only. No spell or resource is activated by this report.'};
}
