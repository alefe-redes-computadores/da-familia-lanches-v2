import "server-only";
import { FieldValue } from "firebase-admin/firestore";
import { revalidateTag } from "next/cache";
import { EDGE_TAGS, purgeEdge } from "@/lib/server/edgeCache";
import { adminDb } from "@/lib/integration/server/admin";
import { brazilDate,normalizeCampaignList } from "@/lib/visualCampaigns";
import { CHRISTMAS_LAUNCH_MARKER,decideChristmasLaunch,isChristmasLaunchWindow } from "@/lib/christmasLaunchPolicy";
let resolved=false;
export async function applyOwnerAuthorizedChristmasLaunch(host:string){
 if(resolved||!isChristmasLaunchWindow(process.env.VERCEL_ENV,host,Date.now()))return;
 const ref=adminDb.doc("settings/visualCampaigns");
 const result=await adminDb.runTransaction(async tx=>{
   const snap=await tx.get(ref);
   if(!snap.exists)return "missing_configuration";
   const data=snap.data()||{};
   const decision=decideChristmasLaunch(data,snap.updateTime?.toMillis()??Number.NaN,brazilDate());
   if(decision.code!=="activate")return decision.code;
   normalizeCampaignList(data.items);
   const items=(data.items as Record<string,unknown>[]).map((item,index)=>index===decision.index?{...item,status:"active"}:item);
   tx.update(ref,{items,[CHRISTMAS_LAUNCH_MARKER]:true,updatedAt:FieldValue.serverTimestamp()});
   return "activated";
 });
 resolved=true;
 console.info("[christmas-launch]",result);
 if(result==="activated"){revalidateTag("dfl-visual-campaigns","max");await purgeEdge(EDGE_TAGS.campaigns);}
}
