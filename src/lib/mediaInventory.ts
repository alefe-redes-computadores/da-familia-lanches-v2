import { managedMediaKey } from "@/lib/mediaReference";
import { legacyMediaBackup } from "@/lib/legacyMediaReference";
type Provider = {keys:string[];complete:boolean}|null;
const canonical=(key:string)=>key.startsWith("banners/")?"campaign/"+key.slice(8):key;
export function mediaInventory(r2:Provider,github:Provider,references:string[],referenceComplete:boolean,retiredKeys:string[]=[],retirementComplete=false){
  const raw="https://raw.githubusercontent.com/alefe-redes-computadores/da-familia-lanches-v2/dfl-media-storage-v1/public/img/";
  const retired=new Set(retiredKeys.filter(k=>managedMediaKey(raw+k)!==null).map(canonical));
  const used=new Map<string,number>();
  for(const value of references){
    const key=managedMediaKey(legacyMediaBackup(value));
    if(key){const k=canonical(key);used.set(k,(used.get(k)||0)+1)}
  }
  const rows=new Map<string,{key:string;r2Keys:string[];github:boolean;references:number}>();
  const get=(k:string)=>{const key=canonical(k);let row=rows.get(key);if(!row){row={key,r2Keys:[],github:false,references:used.get(key)||0};rows.set(key,row)}return row};
  for(const key of r2?.keys||[])get(key).r2Keys.push(key);
  for(const key of github?.keys||[])get(key).github=true;
  for(const key of used.keys())get(key);
  for(const key of retired)get(key);
  const complete=!!(r2?.complete&&github?.complete&&referenceComplete);
  return {complete,r2Available:!!r2,githubAvailable:!!github,referenceComplete,retirementComplete,items:[...rows.values()].sort((a,b)=>a.key.localeCompare(b.key)).map(row=>({...row,retirementQueued:retired.has(row.key),review:complete&&row.references===0?"unreferenced-current":"retain"}))};
}
