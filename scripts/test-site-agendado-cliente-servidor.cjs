"use strict";
// Cancelar e reagendar o próprio agendamento: a regra do banco recusa a gravação pelo cliente, então o servidor faz. Executa a rota com um banco em memória.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),ts=require("typescript");
const docs=new Map(),stamp=(ms)=>({toMillis:()=>ms,toDate:()=>new Date(ms)});
const ref=(p)=>({path:p});
const adminDb={collection:(c)=>({doc:(id)=>ref(`${c}/${id}`)}),doc:(p)=>ref(p),runTransaction:async(fn)=>fn({
  get:async(r)=>({exists:docs.has(r.path),data:()=>docs.get(r.path)}),
  update:(r,v)=>docs.set(r.path,{...docs.get(r.path),...v}),create:(r,v)=>docs.set(r.path,v),set:(r,v)=>docs.set(r.path,{...docs.get(r.path),...v})})};
let uid="cliente1";
const mocks={
  "next/server":{after:()=>{},NextRequest:class{},NextResponse:{json:(body,init)=>({status:init.status,body})}},
  "firebase-admin/firestore":{Timestamp:{fromMillis:stamp},FieldValue:{serverTimestamp:()=>"ts"}},
  "@/lib/integration/server/adminAuth":{adminAuth:{verifyIdToken:async()=>({uid})}},
  "@/lib/integration/server/admin":{adminDb},
  "@/lib/integration/server/relay":{drainIntegrationOutboxEvent:async()=>null},
  "@/lib/integration/orderEvents":{buildOrderUpdatedEvent:(i)=>({event_id:i.occurrenceId,status:i.status})},
  "@/lib/integration/contracts":{buildOutboxRecord:(e)=>e},
  "@/lib/orderSchedulePolicy":{isScheduledValueAllowed:(v)=>!v.includes("T03:")},
  "@/lib/schedulingConfig":{normalizeSchedulingConfig:(c)=>c,capacityForTime:()=>2,scheduleSlotId:(v)=>v.replace(/\D/g,"").slice(0,12)},
  "@/lib/storeSchedule":{normalizeStoreSettings:(s)=>s},
};
const cache=new Map();
function load(file){
  const abs=path.resolve(file);if(cache.has(abs))return cache.get(abs).exports;
  const out=ts.transpileModule(fs.readFileSync(abs,"utf8"),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
  const mod={exports:{}};cache.set(abs,mod);
  new Function("module","exports","require",out)(mod,mod.exports,(spec)=>{
    if(mocks[spec])return mocks[spec];
    if(!spec.startsWith("@/")&&!spec.startsWith("."))return require(spec);
    const base=spec.startsWith("@/")?path.join("src",spec.slice(2)):path.resolve(path.dirname(abs),spec);
    return load([base,base+".ts",base+".tsx",base+"/index.ts"].find((c)=>fs.existsSync(c)&&fs.statSync(c).isFile()));
  });
  return mod.exports;
}
const {POST}=load("src/app/api/customer/orders/schedule/route.ts");
const call=(body)=>POST({headers:{get:()=>"Bearer t"},json:async()=>body});
const A="2030-01-10T19:00:00-03:00",B="2030-01-10T20:00:00-03:00";
const slot=(v)=>docs.get(`schedule_slots/${v.replace(/\D/g,"").slice(0,12)}`)?.reserved;
const events=()=>[...docs.keys()].filter((k)=>k.startsWith("integration_outbox/")).length;

(async()=>{
  docs.set("Pedidos/agendado01",{userId:"cliente1",status:"Agendado",scheduledFor:A});
  docs.set("schedule_slots/203001101900",{reserved:1});
  uid="outro";
  let r=await call({action:"cancel",orderId:"agendado01"});
  assert.equal(r.status,404,"pedido de outra pessoa não é alterado nem revelado");assert.equal(docs.get("Pedidos/agendado01").status,"Agendado");
  uid="cliente1";
  r=await call({action:"reschedule",orderId:"agendado01",scheduledFor:"2030-01-10T03:00:00-03:00"});assert.equal(r.body.error,"SCHEDULE_SLOT_DISABLED");
  docs.set("schedule_slots/203001102000",{reserved:2});
  r=await call({action:"reschedule",orderId:"agendado01",scheduledFor:B});assert.equal(r.body.error,"SCHEDULE_SLOT_FULL");assert.equal(slot(A),1,"nada foi liberado");
  docs.set("schedule_slots/203001102000",{reserved:0});
  r=await call({action:"reschedule",orderId:"agendado01",scheduledFor:B,scheduledLabel:"10/01 às 20:00"});
  assert.equal(r.status,200);assert.equal(docs.get("Pedidos/agendado01").scheduledFor,B);assert.equal(slot(A),0);assert.equal(slot(B),1);assert.equal(events(),1);
  r=await call({action:"reschedule",orderId:"agendado01",scheduledFor:B});assert.equal(r.body.changed,false,"repetir o toque não duplica");assert.equal(slot(B),1);
  r=await call({action:"cancel",orderId:"agendado01"});
  assert.equal(r.status,200);assert.equal(docs.get("Pedidos/agendado01").status,"Cancelado");assert.equal(docs.get("Pedidos/agendado01").cancelledBy,"customer");assert.equal(docs.get("Pedidos/agendado01").cancelReasonCode,"customer_request","o motivo fica registrado");assert.ok(Date.parse(docs.get("Pedidos/agendado01").cancelledAt),"data e hora ficam registradas");assert.equal(slot(B),0);assert.equal(events(),2,"o Entregas é avisado");
  r=await call({action:"cancel",orderId:"agendado01"});assert.equal(r.body.changed,false);assert.equal(events(),2);
  docs.set("Pedidos/preparando1",{userId:"cliente1",status:"Em Produção"});
  assert.equal((await call({action:"cancel",orderId:"preparando1"})).body.error,"ORDER_NOT_CANCELLABLE");
  assert.equal((await call({action:"cancel",orderId:"agendado01",status:"Finalizado"})).status,400,"campo extra é recusado");
  const repo=fs.readFileSync("src/lib/orderRepository.ts","utf8");
  assert(repo.includes('"/api/customer/orders/schedule"')&&!/customer-(cancel|reschedule)/.test(repo),"a tela não grava o agendamento direto no banco");
  console.log("OK: cancelar e reagendar agendamento pelo servidor");
})().catch((e)=>{console.error(e);process.exit(1)});
