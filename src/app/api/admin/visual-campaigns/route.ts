import { NextRequest, NextResponse } from "next/server";
import { isAdminReader } from "@/lib/integration/server/adminReader";
import { createHash } from "node:crypto";
import { CAMPAIGN_HISTORY_DOC,campaignRevisionPlan } from "@/lib/campaignRevision";
import { unavailableCampaignMedia } from "@/lib/campaignMediaCheck";
import { revalidateTag } from "next/cache";
import { EDGE_TAGS, purgeEdge } from "@/lib/server/edgeCache";
import { FieldValue } from "firebase-admin/firestore";
import { adminAuth } from "@/lib/integration/server/adminAuth";
import { adminDb } from "@/lib/integration/server/admin";
import { isAdminEmail } from "@/lib/adminAuthorization";
import { DEFAULT_VISUAL_CAMPAIGNS, normalizeCampaignList } from "@/lib/visualCampaigns";
import { campaignRetirement } from "@/lib/mediaRetirement";
import { queueMediaRetirement } from "@/lib/integration/server/mediaRetirementQueue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const revision=(items:unknown,generation:unknown)=>createHash("sha256").update(JSON.stringify([typeof generation==="string"?generation:"",items])).digest("hex");
const noStore={"Cache-Control":"no-store, private"};
async function authenticate(request:NextRequest, readOnly = false) {
  const bearer=request.headers.get("authorization")?.replace(/^Bearer\s+/i,"").trim() || "";
  if(!bearer)return null;
  const claims=await adminAuth.verifyIdToken(bearer,true);
  return isAdminEmail(claims.email) || (readOnly && await isAdminReader(claims)) ? claims : null;
}

export async function GET(request:NextRequest) {
  try {
    if(!await authenticate(request, true))return NextResponse.json({ok:false,error:"AUTH_REQUIRED"},{status:401,headers:noStore});
    const [snap,history]=await adminDb.runTransaction(async tx=>Promise.all([tx.get(adminDb.doc("settings/visualCampaigns")),tx.get(adminDb.doc(CAMPAIGN_HISTORY_DOC))]));
    const items=normalizeCampaignList(snap.exists?snap.data()?.items:DEFAULT_VISUAL_CAMPAIGNS);
    const previous=history.exists?normalizeCampaignList(history.data()?.items):null;
    return NextResponse.json({ok:true,items,revision:revision(items,snap.data()?.revision),previous,configured:snap.exists},{headers:noStore});
  }catch(error){console.error("[admin/visual-campaigns] read",error instanceof Error?error.name:"UNKNOWN");return NextResponse.json({ok:false,error:"CAMPAIGN_READ_FAILED"},{status:500,headers:noStore});}
}
export async function POST(request:NextRequest) {
  try {
    const user=await authenticate(request);
    if(!user)return NextResponse.json({ok:false,error:"AUTH_REQUIRED"},{status:401,headers:noStore});
    const length=Number(request.headers.get("content-length")||0);
    if(length>85000)return NextResponse.json({ok:false,error:"CAMPAIGN_PAYLOAD_TOO_LARGE"},{status:413,headers:noStore});
    const body=await request.text();
    if(Buffer.byteLength(body,"utf8")>85000)return NextResponse.json({ok:false,error:"CAMPAIGN_PAYLOAD_TOO_LARGE"},{status:413,headers:noStore});
    const data=JSON.parse(body) as {items?:unknown;expectedRevision?:unknown};
    const items=normalizeCampaignList(data?.items);
    const ref=adminDb.doc("settings/visualCampaigns"),historyRef=adminDb.doc(CAMPAIGN_HISTORY_DOC);
    // Só o que vai (ou passa a ir) ao ar é conferido: campanha histórica não trava o salvamento.
    const saved=(await ref.get()).data()?.items;
    const broken=await unavailableCampaignMedia(items,normalizeCampaignList(saved??DEFAULT_VISUAL_CAMPAIGNS),request.nextUrl?.origin ?? "");
    if(broken)throw Error(broken);
    const result=await adminDb.runTransaction(async tx=>{
      const previous=await tx.get(ref);
      const prior=normalizeCampaignList(previous.exists?previous.data()?.items:DEFAULT_VISUAL_CAMPAIGNS);
      const actual=revision(prior,previous.data()?.revision),generation=revision(items,actual),next=revision(items,generation);
      const decision=campaignRevisionPlan(prior,items,actual,data?.expectedRevision,typeof previous.data()?.revision==="string");
      if(decision==="invalid")throw Error("CAMPAIGN_REVISION_INVALID");
      if(decision==="conflict")return {conflict:true as const,revision:actual};
      if(decision==="unchanged"){
        const history=await tx.get(historyRef);
        return {conflict:false as const,revision:actual,previous:history.exists?normalizeCampaignList(history.data()?.items):null};
      }
      // The retained prior revision is still in use. Queue only media leaving both snapshots.
      const retiredHistory=process.env.DFL_MEDIA_RETIREMENT_ENABLED==="true"?await tx.get(historyRef):null;
      tx.set(historyRef,{items:prior,revision:actual,updatedAt:FieldValue.serverTimestamp()});
      tx.set(ref,{schemaVersion:1,items,revision:generation,updatedBy:user.uid,updatedAt:FieldValue.serverTimestamp()},{merge:true});
      if(retiredHistory?.exists)queueMediaRetirement(adminDb,tx,campaignRetirement(retiredHistory.data()?.items,[...prior,...items]));
      return {conflict:false as const,revision:next,previous:prior};
    });
    if(result.conflict)return NextResponse.json({ok:false,error:"CAMPAIGN_REVISION_CONFLICT",revision:result.revision},{status:409,headers:noStore});
    // A cache invalidation failure after commit is not a failed save.
    let cacheInvalidated=true;
    try{revalidateTag("dfl-visual-campaigns",{expire:0})}catch{cacheInvalidated=false;}
    if(!await purgeEdge(EDGE_TAGS.campaigns))cacheInvalidated=false;
    return NextResponse.json({ok:true,count:items.length,revision:result.revision,items,previous:result.previous,cacheInvalidated},{headers:noStore});
  }catch(error){
    const message=error instanceof Error?error.message:"";
    if(error instanceof SyntaxError||message.startsWith("CAMPAIGN_"))return NextResponse.json({ok:false,error:message.startsWith("CAMPAIGN_")?message:"CAMPAIGN_PAYLOAD_INVALID"},{status:400,headers:noStore});
    console.error("[admin/visual-campaigns] save",error instanceof Error?error.name:"UNKNOWN");
    return NextResponse.json({ok:false,error:"CAMPAIGN_SAVE_FAILED"},{status:500,headers:noStore});
  }
}
