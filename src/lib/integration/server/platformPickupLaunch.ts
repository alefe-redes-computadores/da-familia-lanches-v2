import "server-only";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/integration/server/admin";
import { decidePlatformLaunch, isPlatformLaunchWindow, PLATFORM_LAUNCH_MARKER } from "@/lib/platformPickupLaunchPolicy";

/** Called only after the existing worker authenticates. One transaction; no orders or messages touched. */
let resolved = false;
export async function applyOwnerAuthorizedPlatformLaunch(host:string){
 if(resolved||!isPlatformLaunchWindow(process.env.VERCEL_ENV,host,Date.now()))return;
 const ref=adminDb.doc("settings/loja");
 const result=await adminDb.runTransaction(async tx=>{
   const snap=await tx.get(ref);
   if(!snap.exists)return "missing_configuration";
   const decision=decidePlatformLaunch(snap.data()||{},snap.updateTime?.toMillis()??Number.NaN);
   if(decision==="activate"){
     tx.update(ref,{mode:"platforms_pickup_only",[PLATFORM_LAUNCH_MARKER]:true,updatedAt:FieldValue.serverTimestamp()});
     return "activated";
   }
   return decision;
 });
 resolved=true;
 console.log("[platform-pickup-launch]",result);
}
