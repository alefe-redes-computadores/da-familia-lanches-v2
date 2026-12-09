import {NextRequest,NextResponse} from "next/server";
import {timingSafeEqual} from "node:crypto";
import {readLiveHealthDetails} from "@/lib/health/serverLiveHealth";
export const runtime="nodejs",dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow"}});
// Dedicated service identity. Never accept a publisher credential or an administrator session.
export async function GET(req:NextRequest){
 const secret=process.env.DFL_LIVE_HEALTH_ENTREGAS_READ_SECRET||"";
 const publisher=process.env.DFL_LIVE_HEALTH_PUBLISH_SECRET||"";
 if(process.env.DFL_LIVE_HEALTH_READ_ENABLED!=="true"||! /^[a-f0-9]{64}$/.test(secret)||secret===publisher.toLowerCase())return reply({ok:false,code:"OFF"},503);
 const supplied=req.headers.get("authorization")?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
 if(!supplied||!timingSafeEqual(Buffer.from(supplied,"hex"),Buffer.from(secret,"hex")))return reply({ok:false,code:"AUTH"},401);
 try{
  const {snapshot,history}=await readLiveHealthDetails();
  return reply({ok:true,contract:"dfl.live-health.read",version:1,source:"dfl-site-materialized",checkedAt:Date.now(),snapshot,history});
 }catch{return reply({ok:false,code:"UNAVAILABLE"},503);}
}
