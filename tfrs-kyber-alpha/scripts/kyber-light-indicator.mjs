/** Local-only cosmetic token glyph, only when native light documents verify.
 * Not a TokenDocument effect, condition, gameplay bonus, or saved state.
 */
import {isKyberWeapon,readIgnition,effectiveAppearance,lightingStatus} from './kyber-lighting.mjs';
const MARK='__kyberBladeMarker';
export function indicatorWeapons(token) {
  if(!token?.actor||token.hidden||!token.parent)return [];
  const state=readIgnition(token);
  return Object.entries(state.weapons).filter(([id,b])=>b.desiredState==='on'&&isKyberWeapon(token.actor.items?.get(id))&&
    lightingStatus(token.parent,token,id).lightingVerified).map(([id])=>({id,colors:effectiveAppearance(token.actor.items.get(id))?.emitters?.map(e=>e.color)??[]}));
}
export function clearBladeIndicator(token) {
  const old=token?.[MARK];
  if(old){old.parent?.removeChild?.(old);old.destroy?.({children:true});token[MARK]=null;}
}
export function refreshBladeIndicator(token) {
  if(!token?.document)return;
  clearBladeIndicator(token);
  let weapons;
  try{weapons=indicatorWeapons(token.document);}catch(err){console.warn('Kyber indicator read-only state check blocked',err);return;}
  if(!weapons.length||typeof PIXI==='undefined'||!PIXI.Graphics||typeof token.addChild!=='function')return;
  try{
    const graphics=new PIXI.Graphics(),size=Math.max(12,Math.min(25,Number(token.w??60)/5));
    const y=Math.max(7,Number(token.h??60)-size/2-3);
    for(let i=0;i<Math.min(weapons.length,5);i++){
      const x=8+size/2+i*(size+3),colors=weapons[i].colors;
      graphics.circle(x,y,size/2).fill({color:colors[0]});
      graphics.circle(x,y,size/2).stroke({color:0x101010,width:2});
      if(colors.length===2)graphics.circle(x+size/5,y,size/4).fill({color:colors[1]});
    }
    graphics.eventMode='none';graphics.zIndex=9999;
    token.addChild(graphics);token[MARK]=graphics;
  }catch(err){console.warn('Kyber indicator rendering requires V14 QA',err);clearBladeIndicator(token);}
}
export function registerBladeIndicator() {
  const update=doc=>{const token=doc?.object??canvas?.tokens?.get?.(doc?.id);if(token)refreshBladeIndicator(token);};
  Hooks.on('drawToken',refreshBladeIndicator);
  Hooks.on('refreshToken',refreshBladeIndicator);
  Hooks.on('updateToken',update);
  Hooks.on('deleteToken',doc=>clearBladeIndicator(doc?.object));
  Hooks.on('createAmbientLight',()=>{for(const token of canvas?.tokens?.placeables??[])refreshBladeIndicator(token);});
  Hooks.on('updateAmbientLight',()=>{for(const token of canvas?.tokens?.placeables??[])refreshBladeIndicator(token);});
  Hooks.on('deleteAmbientLight',()=>{for(const token of canvas?.tokens?.placeables??[])refreshBladeIndicator(token);});
  Hooks.on('updateItem',()=>{for(const token of canvas?.tokens?.placeables??[])refreshBladeIndicator(token);});
  Hooks.on('canvasReady',()=>{for(const token of canvas?.tokens?.placeables??[])refreshBladeIndicator(token);});
}
