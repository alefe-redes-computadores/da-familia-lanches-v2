import {NextRequest,NextResponse} from "next/server";
import {createHmac,createHash,timingSafeEqual} from "node:crypto";
import {adminDb} from "@/lib/integration/server/admin";
import {applyPublication,parsePublication} from "@/lib/health/healthPublication";
import {normalizeSnapshot} from "@/lib/health/liveHealth";
export const runtime="nodejs",dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"}});
async function bounded(req:NextRequest):Promise<Buffer|null>{
 const length=req.headers.get("content-length");
 if(length!==null&&(!/^\d{1,6}$/.test(length)||Number(length)>4096))return null;
 if(!req.body)return null;
 const reader=req.body.getReader(),parts:Buffer[]=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>4096)return null;parts.push(Buffer.from(value));}return size?Buffer.concat(parts,size):null;}
 catch{return null;}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
}
export async function POST(req:NextRequest){
 const secret=process.env.DFL_LIVE_HEALTH_PUBLISH_SECRET||"";
 if(process.env.DFL_LIVE_HEALTH_PUBLISH_ENABLED!=="true"||! /^[a-f0-9]{64}$/i.test(secret))return reply({ok:false,code:"OFF"},503);
 const signature=req.headers.get("x-dfl-health-signature")?.match(/^v1=([a-f0-9]{64})$/)?.[1];
 if(!signature)return reply({ok:false,code:"AUTH"},401);
 if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get("content-type")||""))return reply({ok:false,code:"CONTENT"},415);
 const raw=await bounded(req);if(!raw)return reply({ok:false,code:"SIZE"},413);
 const expected=createHmac("sha256",Buffer.from(secret,"hex")).update("DFL-LIVE-HEALTH-V1\n").update(raw).digest();
 if(!timingSafeEqual(expected,Buffer.from(signature,"hex")))return reply({ok:false,code:"AUTH"},401);
 let input:unknown;try{input=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(raw));}catch{return reply({ok:false,code:"BODY"},422);}
 const parsed=parsePublication(input,Date.now());if(!parsed)return reply({ok:false,code:"CONTRACT"},422);
 const digest=createHash("sha256").update(raw).digest("hex");
 try{
  const ref=adminDb.doc("dfl_service_health_v1/current");
  const result=await adminDb.runTransaction(async tx=>{
   const snap=await tx.get(ref);
   const applied=applyPublication(snap.exists?snap.data():null,parsed,digest);
   if(applied.kind==="applied")tx.set(ref,applied.record);
   const state=normalizeSnapshot(applied.kind==="applied"?applied.record:snap.data(),Date.now()).services.whatsapp.state;
   const recheckWhatsApp=parsed.observations.some(o=>o.scope==="whatsapp")&&(state==="checking"||state==="recovering");
   return {kind:applied.kind,recheckWhatsApp};
  });
  if(result.kind==="replay"||result.kind==="incompatible")return reply({ok:false,code:"CONFLICT"},409);
  if(result.kind==="rate")return reply({ok:false,code:"RATE"},429);
  return reply({ok:true,result:result.kind,recheckWhatsApp:result.recheckWhatsApp});
 }catch{return reply({ok:false,code:"UNAVAILABLE"},503);}
}
