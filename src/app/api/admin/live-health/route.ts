import {NextRequest,NextResponse} from "next/server";
import { isAdminReader } from "@/lib/integration/server/adminReader";
import {adminAuth} from "@/lib/integration/server/adminAuth";
import {readLiveHealthDetails} from "@/lib/health/serverLiveHealth";
export const runtime="nodejs",dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow"}});
export async function GET(req:NextRequest){
 const token=req.headers.get("authorization")?.match(/^Bearer ([A-Za-z0-9_.-]{1,8192})$/i)?.[1];
 if(!token)return reply({ok:false},401);
 const decoded=await adminAuth.verifyIdToken(token,true).catch(()=>null);
 if(!decoded)return reply({ok:false},401);
 if(decoded.email_verified!==true||!(await isAdminReader(decoded)))return reply({ok:false},403);
 try{return reply({ok:true,...await readLiveHealthDetails()});}catch{return reply({ok:false},503);}
}
