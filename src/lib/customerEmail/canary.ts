import "server-only";
import {createHash} from "node:crypto";
import {adminDb} from "@/lib/integration/server/admin";
import {EMAIL_SENDER,EMAIL_REPLY_TO} from "./policy";
export async function runResendCanary(){
 const id=process.env.DFL_RESEND_CANARY_ID||"",until=Date.parse(process.env.DFL_RESEND_CANARY_UNTIL||"");
 if(process.env.VERCEL_ENV!=="production"||!process.env.DFL_RESEND_API_KEY||!/^[a-zA-Z0-9_-]{8,64}$/.test(id)||!Number.isFinite(until)||Date.now()>=until||until-Date.now()>24*3600000)return;
 const key=createHash("sha256").update("dfl-resend-canary:"+id).digest("hex");
 const ref=adminDb.doc("customer_email_canary_v1/"+key);
 const claimed=await adminDb.runTransaction(async tx=>{if((await tx.get(ref)).exists)return false;tx.create(ref,{state:"claimed",createdAt:Date.now()});return true;});
 if(!claimed)return;
 let state="uncertain",providerId:string|undefined,httpStatus:number|undefined;
 try{
  const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+process.env.DFL_RESEND_API_KEY,"Content-Type":"application/json","Idempotency-Key":key},body:JSON.stringify({from:"Da Família Lanches <"+EMAIL_SENDER+">",to:[EMAIL_REPLY_TO],reply_to:EMAIL_REPLY_TO,subject:"DFL — teste de recebimento Resend",text:"Este é um teste técnico da Da Família Lanches. Nenhum pedido foi criado e nenhum cliente recebeu mensagem. Confirme o recebimento na caixa institucional.",tags:[{name:"category",value:"dfl-canary"}]}),redirect:"error",signal:AbortSignal.timeout(9000)});
  httpStatus=response.status;const body=await response.json().catch(()=>null);
  if(response.ok&&typeof body?.id==="string"&&body.id){state="accepted";providerId=body.id;}
 }catch{/* No retry after an uncertain provider outcome. */}
 await ref.update({state,finishedAt:Date.now(),...(providerId?{providerId}:{}),...(httpStatus?{httpStatus}:{})});
 console.info("[dfl-resend-canary]",{state,httpStatus});
}
