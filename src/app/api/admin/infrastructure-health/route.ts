import {NextRequest,NextResponse} from "next/server";
import { isAdminReader } from "@/lib/integration/server/adminReader";
import {adminAuth} from "@/lib/integration/server/adminAuth";
import {readInfrastructureEvidence} from "@/lib/integration/server/infrastructureEvidence";
export const runtime="nodejs",dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store, max-age=0","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow"};
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers});
export async function GET(req:NextRequest){
 const token=req.headers.get("authorization")?.match(/^Bearer ([A-Za-z0-9_.-]{1,8192})$/i)?.[1];
 if(!token)return reply({ok:false},401);
 const auth=await adminAuth.verifyIdToken(token,true).catch(()=>null);
 if(!auth)return reply({ok:false},401);
 if(auth.email_verified!==true||!(await isAdminReader(auth)))return reply({ok:false},403);
 try{return reply(await readInfrastructureEvidence());}catch{return reply({ok:false},503);}
}
