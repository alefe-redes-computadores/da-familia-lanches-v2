import { managedMediaKey } from "@/lib/mediaReference";
export type RetirementCandidate={key:string;referenceType:"product"|"campaign";referenceId:string};
function canonical(key:string){return key.startsWith("banners/")?"campaign/"+key.slice(8):key}
function keyOf(value:unknown){if(typeof value!=="string")return null;const k=managedMediaKey(value);return k?canonical(k):null}
/** Retire only managed immutable references, never main/local images or a same-object alias. */
export function productRetirement(id:string,previous:unknown,next:unknown,previousThumb?:unknown,nextThumb?:unknown):RetirementCandidate[]{
 const old=keyOf(previous),current=keyOf(next),oldThumb=keyOf(previousThumb),currentThumb=keyOf(nextThumb);
 // A thumbnail still referenced as the main image (or vice versa) must never be retired.
 const live=new Set([current,currentThumb].filter(Boolean));
 const out:RetirementCandidate[]=[];
 for(const key of [old,oldThumb])if(key&&!live.has(key)&&!out.some(c=>c.key===key))out.push({key,referenceType:"product",referenceId:id});
 return out;
}
/** Collect current references without treating paused/draft variants as unused. */
export function campaignMediaReferences(raw:unknown):{references:string[];complete:boolean}{
 const references:string[]=[];
 if(!Array.isArray(raw)||raw.length>100)return{references,complete:false};
 let complete=true;
 const read=(v:unknown)=>v&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:null;
 for(const item of raw){
  const r=read(item);if(!r||typeof r.id!=="string"){complete=false;continue;}
  for(const field of ["bannerDesktop","bannerMobile"]){const value=r[field];if(typeof value==="string"&&value)references.push(value);else if(value!=null&&typeof value!=="string")complete=false;}
  if(r.showcaseVariants===undefined)continue;
  if(!Array.isArray(r.showcaseVariants)||r.showcaseVariants.length>12){complete=false;continue;}
  for(const variant of r.showcaseVariants){
   const v=read(variant);
   if(!v||!Array.isArray(v.images)||v.images.length>4){complete=false;continue;}
   for(const image of v.images){if(typeof image==="string"&&image)references.push(image);else complete=false;}
  }
 }
 return{references,complete};
}
export function campaignRetirement(previous:unknown,next:unknown):RetirementCandidate[]{
 const prior=campaignMediaReferences(previous),current=campaignMediaReferences(next);
 if(!prior.complete||!current.complete)return[];
 const nextKeys=new Set(current.references.map(keyOf).filter(Boolean));
 const out:RetirementCandidate[]=[];
 for(const item of previous as Record<string,unknown>[]){
  if(typeof item.id!=="string"||!/^[a-z0-9][a-z0-9_-]{2,69}$/.test(item.id))continue;
  const refs=campaignMediaReferences([item]);
  for(const ref of refs.references){const key=keyOf(ref);if(key&&!nextKeys.has(key))out.push({key,referenceType:"campaign",referenceId:item.id});}
 }
 return [...new Map(out.map(c=>[c.key,c])).values()];
}
