import { NextRequest, NextResponse } from "next/server";
import { adminDb } from "@/lib/integration/server/admin";
import { safeSecretEquals } from "@/lib/integration/server/signature";
import { platformReplyPolicy } from "@/lib/platformReplyPolicy";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(req:NextRequest){
 const headers={"cache-control":"no-store"};
 const secret=process.env.DFL_MESSAGING_WORKER_TOKEN?.trim();
 if(!secret||!safeSecretEquals(req.headers.get("x-dfl-messaging-worker-token"),secret))return NextResponse.json({ok:false},{status:401,headers});
 try{
  const snap=await adminDb.doc("settings/loja").get();
  if(!snap.exists||!snap.updateTime)return NextResponse.json({ok:false},{status:503,headers});
  return NextResponse.json({ok:true,...platformReplyPolicy(snap.data()||{},snap.updateTime.toMillis())},{headers});
 }catch{return NextResponse.json({ok:false},{status:503,headers});}
}
