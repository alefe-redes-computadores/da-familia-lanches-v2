import "server-only";
import {adminDb} from "@/lib/integration/server/admin";
import {normalizeSnapshot,type Snapshot} from "./liveHealth";
// Proposed private shared receipt; no probes, writes, or customer data.
let cached:{raw:unknown;at:number}|null=null;
let inFlight:Promise<unknown>|null=null;
export async function readLiveHealth():Promise<Snapshot>{
 if(process.env.DFL_LIVE_HEALTH_READ_ENABLED!=="true")return normalizeSnapshot(null);
 const now=Date.now();
 if(cached&&now-cached.at>=0&&now-cached.at<30_000)return normalizeSnapshot(cached.raw,now);
 if(!inFlight){
  const pending=Promise.resolve().then(()=>adminDb.doc("dfl_service_health_v1/current").get()).then(s=>{
   const raw=s.exists?s.data():null;cached={raw,at:Date.now()};return raw;
  }).catch(()=>null).finally(()=>{if(inFlight===pending)inFlight=null;});
  inFlight=pending;
 }
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{
  const raw=await Promise.race([inFlight,new Promise<null>(resolve=>{timer=setTimeout(()=>resolve(null),2500);})]);
  return normalizeSnapshot(raw,Date.now());
 }finally{if(timer!==undefined)clearTimeout(timer);}
}
