import "server-only";
import {FieldValue} from "firebase-admin/firestore";
import {adminDb} from "@/lib/integration/server/admin";

const POLICY={
 active:true,title:"Fidelidade Da Família",description:"A cada 5 pedidos finalizados, ganhe 10% de desconto no próximo pedido elegível.",
 everyOrders:5,discountType:"percent",discountValue:10,minOrder:40,expiresDays:30,
} as const;
const marker="customer_loyalty_launch_v1/frequency-20261206";
const hosts=new Set(["dafamilialanches.com.br","dafamilialanches.vercel.app"]);
export function decideFrequencyLaunch(value:Record<string,unknown>|undefined,updated:number|undefined,cutoff:number){
 if(!value)return "activate";
 if(value.active===true)return "already_active";
 if(value.active!==false||!Number.isFinite(updated)||updated!>cutoff)return "preserve_existing";
 // Never overwrite a custom commercial policy, or an operator edit made after authorization.
 const defaults:Record<string,unknown>={active:false,title:"Fidelidade Da Família",description:"Benefício liberado por pedidos finalizados.",everyOrders:5,discountType:"fixed",discountValue:10,minOrder:0,expiresDays:30};
 const fields=Object.keys(defaults).filter(k=>k!=="active");
 const untouched=fields.every(k=>value[k]===undefined||value[k]===defaults[k]);
 const prepared=fields.every(k=>value[k]===POLICY[k as keyof typeof POLICY]);
 return untouched||prepared?"activate":"preserve_existing";
}
export function isFrequencyLaunchWindow(env:NodeJS.ProcessEnv,host:string,now:number){
 const cutoff=Date.parse(env.DFL_LOYALTY_FREQUENCY_APPROVED_AT||"");
 const until=Date.parse(env.DFL_LOYALTY_FREQUENCY_UNTIL||"");
 return env.VERCEL_ENV==="production"&&env.DFL_LOYALTY_FREQUENCY_LAUNCH==="20261206"&&hosts.has(host)&&Number.isFinite(cutoff)&&Number.isFinite(until)&&now>=cutoff&&now<until&&until-cutoff<=86400000;
}
let resolved=false;
export async function applyOwnerAuthorizedFrequencyLaunch(host:string){
 if(resolved||!isFrequencyLaunchWindow(process.env,host,Date.now()))return;
 const cutoff=Date.parse(process.env.DFL_LOYALTY_FREQUENCY_APPROVED_AT!);
 const ref=adminDb.doc("RecompensasConfig/loyalty"),receipt=adminDb.doc(marker);
 const result=await adminDb.runTransaction(async tx=>{
  const [snap,done]=await Promise.all([tx.get(ref),tx.get(receipt)]);
  if(done.exists)return "already_resolved";
  const decision=decideFrequencyLaunch(snap.exists?snap.data():undefined,snap.updateTime?.toMillis(),cutoff);
  if(decision==="activate")tx.set(ref,{...POLICY,updatedAt:FieldValue.serverTimestamp()},{merge:true});
  tx.create(receipt,{decision,version:"20261206",resolvedAt:FieldValue.serverTimestamp()});
  return decision;
 });
 resolved=true;
 console.info("[loyalty-frequency-launch]",result);
}
