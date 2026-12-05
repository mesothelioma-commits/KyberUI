/* KyberUI: conservative, pure roll evaluator. Never infer applied damage from rolled damage.
 * Handles additive PF2e-labeled damage formulae (including double-damage criticals).
 * A numerical breakdown is published only if every term is parsed and its sum exactly
 * matches the reported total; unsupported forms return null, never a guess.
 */
const validType = /^[a-z][a-z-]*$/i;
function splitParts(formula) {
  const parts=[]; let depth=0,start=0;
  for(let i=0;i<formula.length;i++){
    const c=formula[i];if(c==='(')depth++;if(c===')')depth--;
    if(depth<0)return null;
    if(c==='+'&&depth===0){parts.push(formula.slice(start,i).trim());start=i+1;}
  }
  if(depth!==0)return null;
  parts.push(formula.slice(start).trim());return parts;
}
function calculate(expr,dice){
  const tokens=expr.match(/\d+d\d+|\d+(?:\.\d+)?|[()+*\/-]/g)??[];
  if(tokens.join('')!==expr.replace(/\s/g,''))return null;
  let cursor=0;
  function atom(){let t=tokens[cursor++];if(t==='('){const r=sum();if(tokens[cursor++]!==')')throw Error('parenthesis');return r;}
    if(t==='-')return -atom();
    if(!t)throw Error('missing');
    if(/^\d+d\d+$/.test(t)){
      const [n,faces]=t.split('d').map(Number);if(n<=0||n>100)return null;
      const pool=dice.find(p=>!p.used&&p.faces===faces&&p.values.length===n);
      if(!pool)throw Error('missing die results');pool.used=true;return pool.values.reduce((a,b)=>a+b,0);
    }
    if(!/^\d+(?:\.\d+)?$/.test(t))throw Error('number');return Number(t);
  }
  function product(){let a=atom();while(['*','/'].includes(tokens[cursor])){let op=tokens[cursor++],b=atom();a=op==='*'?a*b:a/b;}return a;}
  function sum(){let a=product();while(['+','-'].includes(tokens[cursor])){let op=tokens[cursor++],b=product();a=op==='+'?a+b:a-b;}return a;}
  try{const result=sum();return cursor===tokens.length&&Number.isFinite(result)?result:null;}catch{return null;}
}
export function numericalDamageComponents(roll){
  if(!roll||!Number.isFinite(Number(roll.total)))return null;
  const parts=splitParts(String(roll.formula??''));if(!parts?.length)return null;
  const dice=(roll.dice??[]).map(d=>({faces:Number(d.faces),values:(d.results??[]).filter(r=>r.active&&!r.discarded&&!r.rerolled).map(r=>Number(r.result)),used:false}));
  const results=[];
  for(const part of parts){
    const match=part.match(/^(.*?)\s+([a-z][a-z-]*)$/i);if(!match||!validType.test(match[2]))return null;
    const total=calculate(match[1].trim(),dice);if(total===null)return null;
    results.push({type:match[2].toLowerCase(),rolledAmount:total,expression:match[1].trim()});
  }
  if(dice.some(p=>!p.used)||Math.abs(results.reduce((s,r)=>s+r.rolledAmount,0)-Number(roll.total))>0.001)return null;
  return results;
}
