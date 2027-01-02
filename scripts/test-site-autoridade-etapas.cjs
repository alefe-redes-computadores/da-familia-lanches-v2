"use strict";
// R16-S01: nenhum pedido incompleto avança por outro caminho. Executa a rota do servidor com um banco em memória.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),ts=require("typescript");
const docs=new Map(),stamp=(ms)=>({toMillis:()=>ms,toDate:()=>new Date(ms)});
const ref=(p)=>({path:p});
const read=(r)=>({exists:docs.has(r.path),data:()=>docs.get(r.path)});
const adminDb={collection:(c)=>({doc:(id)=>ref(`${c}/${id}`)}),doc:(p)=>ref(p),runTransaction:async(fn)=>fn({get:async(r)=>read(r),update:(r,v)=>docs.set(r.path,{...docs.get(r.path),...v}),create:(r,v)=>docs.set(r.path,v),set:(r,v)=>docs.set(r.path,{...docs.get(r.path),...v})})};
const mocks={
  "next/server":{after:()=>{},NextRequest:class{},NextResponse:{json:(body,init)=>({status:init.status,body})}},
  "firebase-admin/firestore":{Timestamp:{fromMillis:stamp,now:()=>stamp(Date.now())},FieldValue:{serverTimestamp:()=>"ts",arrayUnion:(...v)=>v}},
  "firebase/firestore":{Timestamp:{now:()=>stamp(Date.now())}},
  "@/lib/integration/server/adminAuth":{adminAuth:{verifyIdToken:async()=>({email:"dono@x",uid:"admin1"})}},
  "@/lib/integration/server/admin":{adminDb},
  "@/lib/adminAuthorization":{isAdminEmail:()=>true},"@/lib/integration/server/adminReader":{isOrderOperator:async()=>true},
  "@/lib/integration/server/relay":{drainIntegrationOutboxEvent:async()=>null},
  "@/lib/integration/orderEvents":{buildOrderUpdatedEvent:(i)=>({event_id:`e-${i.orderId}-${i.status}`})},
  "@/lib/integration/contracts":{buildOutboxRecord:(e)=>e},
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
const {POST}=load("src/app/api/admin/orders/stage/route.ts");
const call=(body)=>POST({headers:{get:()=>"Bearer t"},json:async()=>body});
const combo={name:"Combo Família",quantity:1,price:79.9};
const uai={name:"Uai",quantity:2,price:24.99,components:[{id:"uai",name:"Uai",quantity:1}]};
const put=(id,data)=>docs.set(`Pedidos/${id}`,data);

(async()=>{
  // Caso do parecer (HML-1002): composição não conferida já em preparo não fica pronta sem conferência.
  put("HML-1002",{status:"Em Produção",tipoEntrega:"pickup",itens:[combo]});
  let r=await call({orderId:"HML-1002",nextStatus:"Pronto"});
  assert.equal(r.status,409);assert.equal(r.body.error,"ORDER_INCOMPLETE");assert(r.body.gaps.some((g)=>g.includes("composição")));
  assert.equal(docs.get("Pedidos/HML-1002").status,"Em Produção","nada foi gravado");
  // R17-S02: "já conferi" não substitui a informação; o conteúdo registrado libera e fica no pedido.
  for(const body of [{confirmed:true},{confirmed:true,registros:{0:" "}},{confirmed:true,registros:{9:"5x Uai"}}]){
    r=await call({orderId:"HML-1002",nextStatus:"Pronto",...body});assert.equal(r.status,409,JSON.stringify(body));
  }
  r=await call({orderId:"HML-1002",nextStatus:"Pronto",registros:{0:"5x Uai e 1 Coca-Cola 1L"}});
  assert.equal(r.status,200);
  const saved=docs.get("Pedidos/HML-1002").itens[0];
  assert.equal(saved.registroOperacional.texto,"5x Uai e 1 Coca-Cola 1L");assert.equal(saved.registroOperacional.por,"admin1","quem registrou fica gravado");assert.equal(saved.price,79.9,"o valor não muda");
  assert.deepEqual(load("src/lib/orderComposition.ts").kitchenLines(saved),["Registrado pela loja: 5x Uai e 1 Coca-Cola 1L"],"a cozinha lê o que foi registrado");
  // Agendado sem horário só avança com data e hora futuras registradas.
  put("semhora001",{status:"Agendado",tipoEntrega:"pickup",itens:[uai]});
  for(const body of [{confirmed:true},{scheduledFor:"2020-01-01T20:00"},{scheduledFor:"amanhã"}]){
    r=await call({orderId:"semhora001",nextStatus:"Em Produção",...body});assert.equal(r.status,409,JSON.stringify(body));
  }
  r=await call({orderId:"semhora001",nextStatus:"Em Produção",scheduledFor:"2099-01-10T20:00"});
  assert.equal(r.status,200);assert.equal(docs.get("Pedidos/semhora001").scheduledFor,"2099-01-10T20:00:00-03:00");
  // Sem itens: nem pronto, nem despacho, nem conclusão de retirada, mesmo marcando que conferiu.
  for(const [status,next] of [["Em Produção","Pronto"],["Pronto","Saiu para Entrega"]]){
    put("semitens01",{status,tipoEntrega:"delivery",endereco:"Rua Fictícia, 1",itens:[]});
    r=await call({orderId:"semitens01",nextStatus:next,confirmed:true});assert.equal(r.status,409,next);
  }
  put("semender01",{status:"Pronto",tipoEntrega:"delivery",itens:[uai]});
  r=await call({orderId:"semender01",nextStatus:"Saiu para Entrega",confirmed:true});assert.equal(r.status,409,"sem endereço não sai");
  r=await call({orderId:"semender01",nextStatus:"Saiu para Entrega",address:"Rua Fictícia, 10 - Centro"});
  assert.equal(r.status,200);assert.equal(docs.get("Pedidos/semender01").endereco,"Rua Fictícia, 10 - Centro");
  // Pedido que já saiu pode ser encerrado, mas só com conferência.
  put("narua00001",{status:"Saiu para Entrega",tipoEntrega:"delivery",itens:[uai]});
  assert.equal((await call({orderId:"narua00001",nextStatus:"Finalizado"})).status,409);
  assert.equal((await call({orderId:"narua00001",nextStatus:"Finalizado",confirmed:true})).status,200);
  // Pular etapa continua recusado.
  put("salto00001",{status:"Pendente",tipoEntrega:"pickup",itens:[uai]});
  assert.equal((await call({orderId:"salto00001",nextStatus:"Finalizado"})).body.error,"ORDER_STATUS_CONFLICT");
  // Agendado sem data registrada pede conferência antes do aceite (HML-1006).
  const {stageGate}=load("src/lib/preparationGaps.ts");
  assert(stageGate({status:"Agendado",tipoEntrega:"pickup",itens:[uai]},"Aceito").blocked.some((g)=>g.includes("sem data")));
  const card=fs.readFileSync("src/components/layout/OrderCard.tsx","utf8");
  assert(card.includes("registros: records")&&card.includes("O que vai em:"),"a loja tem onde preencher o que falta");
  // A tela não grava avanço por conta própria, e a regra do banco recusa.
  const repo=fs.readFileSync("src/lib/orderRepository.ts","utf8");
  assert(repo.includes('"/api/admin/orders/stage"'));
  console.log("OK: autoridade das etapas (R16-S01)");
})().catch((e)=>{console.error(e);process.exit(1)});
