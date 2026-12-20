import "server-only";
import { createHash, createHmac } from "node:crypto";
import { adminDb, adminApp } from "./admin";

/** Development-only, receipt-backed projection. No ledger writes or production network. */
type Fact = {
  tenant:string; event_id:string; aggregate_id:string; sale_ref:string; schema_version:1;
  context:"dfl"; source:"dfl_site"; kind:"sale"|"payment"; currency:"BRL";
  amount_cents:number; revision:1; occurred_at:string; business_date:string;
};
const digest=(value:string)=>createHash("sha256").update(value).digest("hex");
const canonical=(fact:Fact)=>JSON.stringify(fact,Object.keys(fact).sort());
const id=(value:string)=>/^[A-Za-z0-9:_-]{1,100}$/.test(value);
const iso=(value:unknown)=>typeof value==="string"&&Number.isFinite(Date.parse(value))
  ? new Date(value).toISOString() : null;
const cents=(value:unknown)=>typeof value==="number"&&Number.isFinite(value)&&value>=0&&
  Number.isSafeInteger(Math.round(value*100))&&Math.abs(value*100-Math.round(value*100))<0.000001
  ? Math.round(value*100):null;
const businessDate=(at:string)=>{
  const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(at));
  const part=(name:string)=>parts.find(p=>p.type===name)?.value;
  return [part("year"),part("month"),part("day")].join("-");
};
function requireDemo() {
  if(process.env.DFL_FINANCE_PROJECTION_DEV!=="1"||
      !/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||"")||
      !/^demo-one-site-/.test(adminApp.options.projectId||""))throw Error("FINANCE_ISOLATED_DEMO_REQUIRED");
}
const collection="integration_finance_projection_dev_v1";
/** Only finalized Site sales with a processed physical completion receipt.
 * Payment is separate; only a committed, causally linked Pix confirmation can emit one.
 * Earlier order snapshots, copy-Pix, cancellations, manual sales and other payments emit nothing.
 */
export async function queueFinalizedFinanceDev(input:{tenant:string;orderId:string;completionEventId:string}):Promise<string[]> {
  requireDemo();
  if(!id(input.tenant)||!/^one-fixture-[A-Za-z0-9_-]{1,100}$/.test(input.orderId)||
      !/^[A-Za-z0-9_.:-]{1,512}$/.test(input.completionEventId))throw Error("FINANCE_DEMO_ID_INVALID");
  const receiptRef=adminDb.collection("integration_inbox").doc(encodeURIComponent(input.completionEventId));
  const orderRef=adminDb.collection("Pedidos").doc(input.orderId);
  return adminDb.runTransaction(async tx=>{
    const [orderSnap,receiptSnap]=await Promise.all([tx.get(orderRef),tx.get(receiptRef)]);
    const order=orderSnap.data(),receipt=receiptSnap.data();
    if(!order||!receipt||order.sourceSystem!=="dfl_site"||order.status!=="Finalizado"||
      order.deliveryOperationalCompleted!==true||receipt.status!=="processed"||
      receipt.event_id!==input.completionEventId||receipt.source_system!=="dfl_entregas"||
      receipt.event_type!=="delivery.completed"||receipt.local_entity_id!==input.orderId||
      receipt.entity_id!==order.deliveryId||receipt.commercial_status_after!=="Finalizado"||
      typeof receipt.event_fingerprint_v1!=="string")return [];
    const at=iso(order.deliveryOperationalCompletedAt),total=cents(order.total);
    if(!at||at!==iso(receipt.incoming_event_at)||total===null)return [];
    const ref="sale-"+digest(input.orderId);
    const make=(kind:Fact["kind"],amount:number,occurred_at:string):Fact=>{
      const key=kind+"-"+digest(input.orderId);
      return {tenant:input.tenant,event_id:key,aggregate_id:key,sale_ref:ref,schema_version:1,
        context:"dfl",source:"dfl_site",kind,currency:"BRL",amount_cents:amount,revision:1,
        occurred_at,business_date:businessDate(occurred_at)};
    };
    const facts=[make("sale",total,at)];
    const proofId=order.dflPixConfirmationEventId,paidAt=iso(order.dflPixConfirmationAt);
    if(typeof proofId==="string"&&/^pix-entregas-v1-[a-f0-9]{64}$/.test(proofId)&&paidAt&&
       order.metodoPagamento==="pix"&&order.isPaid===true&&order.paymentStatus==="paid"&&total>0){
      const [payment,mirror]=await Promise.all([
        tx.get(adminDb.collection("integration_inbox").doc(proofId)),
        tx.get(adminDb.collection("integration_outbox").doc(encodeURIComponent("pix-site-v1-"+digest(proofId))))
      ]);
      const p=payment.data(),m=mirror.data();
      if(p?.status==="processed"&&p.event_id===proofId&&p.event_type==="delivery.payment_confirmed"&&
        p.local_entity_id===input.orderId&&p.source_system==="dfl_entregas"&&p.entity_id===order.deliveryId&&
        typeof p.event_fingerprint_v1==="string"&&m?.source_system==="dfl_site"&&m.event_type==="order.payment_confirmed"&&
        m.causation_id===proofId&&m.entity_id===input.orderId&&m.payload?.paid===true&&m.payload.method==="pix"&&
        m.payload.amountCents===total&&iso(m.payload.confirmedAt)===paidAt)
        facts.push(make("payment",total,paidAt));
    }
    const refs=facts.map(f=>adminDb.collection(collection).doc(f.tenant+"__"+f.event_id));
    const prior=await Promise.all(refs.map(r=>tx.get(r)));
    for(let i=0;i<facts.length;i++){
      const fact=facts[i],existing=prior[i].data();
      if(existing){
        if(existing.digest!==digest(canonical(fact)))throw Error("FINANCE_DEMO_IMMUTABLE_CONFLICT");
      }else tx.create(refs[i],{fact,digest:digest(canonical(fact)),status:"pending"});
    }
    return refs.map(r=>r.id);
  });
}
/** Exact durable ACK; network failures leave the independent queue pending. */
export async function relayFinanceDev(recordId:string,config:{url:string;keyId:string;secret:Uint8Array}){
  requireDemo();
  const url=new URL(config.url);
  if(url.protocol!=="http:"||url.hostname!=="127.0.0.1"||!url.port||url.username||url.password||
    url.pathname!=="/projection"||url.search||url.hash||!id(config.keyId)||config.secret.byteLength<32)
    throw Error("FINANCE_DEMO_TARGET_INVALID");
  if(!/^[A-Za-z0-9:_-]{1,200}$/.test(recordId))throw Error("FINANCE_DEMO_ID_INVALID");
  const ref=adminDb.collection(collection).doc(recordId),record=(await ref.get()).data();
  if(!record||record.status!=="pending")return record?.status||"missing";
  const fact=record.fact as Fact,body=canonical(fact);
  if(record.digest!==digest(body))throw Error("FINANCE_DEMO_BODY_CONFLICT");
  const audience="dfl-finance:projection:v1",issuedAt=String(Math.floor(Date.now()/1000));
  const signature="sha256="+createHmac("sha256",config.secret).update(
    ["ONE-FINANCE-V1","POST",audience,fact.tenant,fact.source,config.keyId,issuedAt,""].join("\n")
  ).update(body).digest("hex");
  try{
    const response=await fetch(url,{method:"POST",body,redirect:"error",signal:AbortSignal.timeout(5000),headers:{
      "content-type":"application/json","x-one-tenant":fact.tenant,"x-one-source":fact.source,
      "x-one-key-id":config.keyId,"x-one-audience":audience,"x-one-issued-at":issuedAt,"x-one-signature":signature
    }});
    const ack=await response.json();
    if(!response.ok||!["accepted","replay","conflict"].includes(ack?.status)||ack.event_id!==fact.event_id||
      !iso(ack.received_at))return "pending";
    const status=ack.status==="conflict"?"review":"sent";
    await adminDb.runTransaction(async tx=>{
      const current=(await tx.get(ref)).data();
      if(current?.status==="pending"&&current.digest===record.digest)tx.update(ref,{status,received_at:ack.received_at});
    });
    return status;
  }catch{return "pending";}
}
