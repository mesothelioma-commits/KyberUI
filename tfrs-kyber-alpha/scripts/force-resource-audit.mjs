// GM-only, client-local bounded operational log. Not a shared campaign chronicle.
const LIMIT=200;
const events=[];
export function recordForceResourceEvent(actor,kind,{before=null,after=null,status='observed',detail=null}={}){
 const row={at:new Date().toISOString(),actorId:actor?.id??null,kind,before,after,status,detail};
 events.push(row);if(events.length>LIMIT)events.shift();
 return row;
}
export function getForceResourceAudit(){return {format:'tfrs-force-resource-audit',schema:1,scope:'gm-client-only',events:events.map(x=>({...x}))};}
