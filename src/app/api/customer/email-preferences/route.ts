import {NextRequest,NextResponse} from "next/server";
import {readBoundedJson} from "@/lib/server/readBoundedJson";
import {adminAuth} from "@/lib/integration/server/adminAuth";
import {getEmailPreference,setEmailPreference,unsubscribe} from "@/lib/customerEmail/server";
export const runtime="nodejs";export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"cache-control":"no-store"}});
async function user(req:NextRequest){const token=req.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];return token?adminAuth.verifyIdToken(token,true).catch(()=>null):null;}
export async function GET(req:NextRequest){const auth=await user(req);if(!auth)return reply({ok:false},401);try{return reply({ok:true,optIn:await getEmailPreference(auth.uid)});}catch{return reply({ok:false},503);}}
export async function POST(req:NextRequest){
 const input=await readBoundedJson(req,2048);if(!input.ok)return reply({ok:false},input.status);
 const body=input.value&&typeof input.value==="object"&&!Array.isArray(input.value)?input.value as {token?:unknown;optIn?:unknown}:null;
 try{
  if(typeof body?.token==="string")return reply({ok:await unsubscribe(body.token)});
  const auth=await user(req);if(!auth||typeof body?.optIn!=="boolean"||(body.optIn&&!auth.email_verified))return reply({ok:false},401);
  await setEmailPreference(auth.uid,auth.email,body.optIn);return reply({ok:true,optIn:body.optIn});
 }catch{return reply({ok:false},503);}
}
