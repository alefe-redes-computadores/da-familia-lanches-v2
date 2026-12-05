import {NextRequest,NextResponse} from "next/server";
import {adminAuth} from "@/lib/integration/server/adminAuth";
import {getEmailPreference,setEmailPreference,unsubscribe} from "@/lib/customerEmail/server";
export const runtime="nodejs";export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"cache-control":"no-store"}});
async function user(req:NextRequest){const token=req.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];return token?adminAuth.verifyIdToken(token,true).catch(()=>null):null;}
export async function GET(req:NextRequest){const auth=await user(req);if(!auth)return reply({ok:false},401);try{return reply({ok:true,optIn:await getEmailPreference(auth.uid)});}catch{return reply({ok:false},503);}}
export async function POST(req:NextRequest){
 let body;try{const raw=await req.text();if(raw.length>2048)return reply({ok:false},413);body=JSON.parse(raw);}catch{return reply({ok:false},400);}
 try{
  if(typeof body?.token==="string")return reply({ok:await unsubscribe(body.token)});
  const auth=await user(req);if(!auth||typeof body?.optIn!=="boolean"||(body.optIn&&!auth.email_verified))return reply({ok:false},401);
  await setEmailPreference(auth.uid,auth.email,body.optIn);return reply({ok:true,optIn:body.optIn});
 }catch{return reply({ok:false},503);}
}
