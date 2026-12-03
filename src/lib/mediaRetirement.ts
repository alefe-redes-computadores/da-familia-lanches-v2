import { managedMediaKey } from "@/lib/mediaReference";
export type RetirementCandidate={key:string;referenceType:"product"|"campaign";referenceId:string};
function canonical(key:string){return key.startsWith("banners/")?"campaign/"+key.slice(8):key}
function keyOf(value:unknown){if(typeof value!=="string")return null;const k=managedMediaKey(value);return k?canonical(k):null}
/** Retire only managed immutable references, never main/local images or a same-object alias. */
export function productRetirement(id:string,previous:unknown,next:unknown):RetirementCandidate[]{
 const old=keyOf(previous),current=keyOf(next);
 return old&&old!==current?[{key:old,referenceType:"product",referenceId:id}]:[];
}
export function campaignRetirement(previous:unknown,next:unknown):RetirementCandidate[]{
 if(!Array.isArray(previous)||!Array.isArray(next)||previous.length>100||next.length>100)return [];
 const read=(value:unknown)=>value&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:null;
 const active=new Map<string,Record<string,unknown>>();
 for(const item of next){const r=read(item);if(r&&typeof r.id==="string")active.set(r.id,r)}
 const out:RetirementCandidate[]=[];
 for(const item of previous){const r=read(item);if(!r||typeof r.id!=="string"||!/^[a-z0-9][a-z0-9_-]{2,69}$/.test(r.id))continue;
  const current=active.get(r.id);
  for(const field of ["bannerDesktop","bannerMobile"]){const old=keyOf(r[field]),now=keyOf(current?.[field]);if(old&&old!==now)out.push({key:old,referenceType:"campaign",referenceId:r.id+":"+field})}
 }
 return out;
}
