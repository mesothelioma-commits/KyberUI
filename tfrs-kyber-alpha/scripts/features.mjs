// Optional KyberUI features. Each one is a separate entry in module.json's
// esmodules, so an edition can leave it out entirely. A feature registers
// itself here before Foundry's init hook; core code only asks this registry.
export const features={};
/** Register an optional feature. Later registrations with the same name replace earlier ones. */
export function registerFeature(name,impl){
 if(typeof name!=='string'||!name||!impl||typeof impl!=='object')throw Error('Invalid KyberUI feature');
 features[name]=impl;
 return impl;
}
/** Every registered feature, in registration order. */
export function featureList(){return Object.values(features);}
/** Collect one optional hook from every feature that provides it. */
export function featureHooks(key){return featureList().map(f=>f[key]).filter(Boolean);}
/** "a, b and c": joins core wording with any feature additions. */
export function listText(parts,conjunction='and'){
 const items=parts.filter(Boolean);
 return items.length<2?items.join(''):`${items.slice(0,-1).join(', ')} ${conjunction} ${items.at(-1)}`;
}
