import "server-only";
import { assertRelayRuntimeReady } from "./config";
import { integrationSignature } from "./signature";

export type RevisionFence={orderId:string;eventId:string;revision:number;baseCents:number;nextCents:number};
function fenceUrl(){
 const config=assertRelayRuntimeReady();
 const url=new URL(config.targetUrl!);
 const path=url.pathname.replace(/\/+$/,"");
 if(path&&path!=="/api/integration/events")throw Error("REVISION_UNAVAILABLE");
 url.pathname="/api/integration/commercial-revision-fence";
 return {config,url};
}

/** Sonda sem efeito: a rota só aceita POST, então 404 significa que este Entregas ainda não a tem. Dúvida (rede) não bloqueia. */
export async function revisionFenceSupported(){
 const {url}=fenceUrl();
 try{return (await fetch(url,{method:"GET",cache:"no-store",signal:AbortSignal.timeout(4000)})).status!==404;}
 catch{return true;}
}

export async function sendRevisionFence(fence:RevisionFence,action:"reserve"|"release"){
 const {config,url}=fenceUrl();
 const body=JSON.stringify({...fence,action}), timestamp=new Date().toISOString();
 const response=await fetch(url,{method:"POST",cache:"no-store",signal:AbortSignal.timeout(Math.min(config.requestTimeoutMs,10000)),
  headers:{"content-type":"application/json","x-dfl-event-id":fence.eventId,"x-dfl-timestamp":timestamp,"x-dfl-signature":"sha256="+integrationSignature(body,timestamp,config.signingSecret!)},body});
 const ack=await response.json().catch(()=>null);
 if(!response.ok){
  if(response.status===409&&/^REVISION_[A-Z_]+$/.test(String(ack?.error)))throw Error(ack.error);
  throw Error("REVISION_UNAVAILABLE");
 }
 if(ack?.ok!==true||response.headers.get("x-dfl-event-id")!==fence.eventId||ack.state!==(action==="reserve"?"reserved":"released"))throw Error("REVISION_UNAVAILABLE");
}
