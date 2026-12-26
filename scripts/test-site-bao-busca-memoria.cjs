"use strict";
// G02/G04/G05: rascunhos por conta e produto, busca com erro de digitação e religação da fila do Admin.
const assert=require("node:assert/strict"),fs=require("node:fs");
const {loadTs}=require("./lib/ts-module-loader.cjs");
const p=(id,name,price,category,extra={})=>({id,name,price,category,description:"",image:"",disponivel:true,...extra});
const products=[
  p("salada","X-Salada",12,"tradicionais",{detailsItems:["Pão","Hambúrguer","Alface","Tomate"]}),
  p("bacon","X-Bacon",15,"tradicionais",{detailsItems:["Pão","Hambúrguer","Bacon","Cebola"]}),
  p("frango","X-Frango",14,"tradicionais",{detailsItems:["Pão","Frango","Alface"]}),
  p("coca","Coca-Cola 2L",13,"bebidas"),
];
const {correctQuery}=loadTs("src/lib/catalogLexicon.ts");
assert.equal(correctQuery("x salda",products).query,"x salada");
assert.equal(correctQuery("frnago",products).query,"frango");
assert.equal(correctQuery("bacom",products).query,"bacon");
assert.equal(correctQuery("barato pra 4 pessoas",products).changed,false,"palavras do pedido não viram nome de produto");
assert.equal(correctQuery("frang",products).changed,false,"digitação em andamento");
assert.equal(correctQuery("pizza",products).changed,false,"não troca por outra comida");
const {rankCatalogProducts}=loadTs("src/lib/catalogSearch.ts");
assert.equal(rankCatalogProducts(products,"x salda")[0].id,"salada");
const a=loadTs("src/lib/baoAdvisor.ts");
const sem=a.searchByIntent(products,"sem cebola e bacon");
assert(sem&&sem.results.every(r=>r.product.id!=="bacon"),"restrição dupla exclui pela descrição");
assert.equal(a.searchByIntent(products,"sem bacon"),null,"restrição simples segue na busca por ingrediente confirmado");
const none=a.searchByIntent(products,"pra 4 pessoas até R$ 10");
assert.equal(none.results.length,0);
assert.match(a.recoverIntentSearch(products,"pra 4 pessoas até R$ 10").label.replace(/\u00a0/g," "),/4 pessoas sai R\$ 48,00/);
const many=Array.from({length:20},(_,i)=>p("l"+i,"Lanche "+i,10+i,"tradicionais"));
assert.equal(a.searchByIntent(many,"barato").results.length,20,"a vitrine não corta em 8");

const store=new Map();
global.window={sessionStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)}};
const d=loadTs("src/lib/productDraft.ts");
const base={addonIds:["x"],removed:[],observation:"",quantity:1};
d.saveProductDraft("anon",{id:"a",...base},1000);
d.saveProductDraft("anon",{id:"b",...base,quantity:3},2000);
assert.equal(d.readProductDraft("anon","a",3000).id,"a","um produto não apaga o outro");
assert.equal(d.readProductDraft("maria","a",3000),null,"isolado por conta");
assert.equal(d.readProductDraft("anon","a",1000+d.DRAFT_TTL_MS+1),null,"expira");
d.saveProductDraft("anon",{id:"c",...base,observation:"ligar 34 99999-1234"},3000);
assert.equal(d.readProductDraft("anon","c",3001).observation,"","telefone não é guardado");
d.clearProductDraft("anon","b");
assert.equal(d.readProductDraft("anon","b"),null);
for(let i=0;i<30;i++)d.saveProductDraft("anon",{id:"p"+i,...base},Date.now());
assert(JSON.parse(store.get("dfl:product-drafts:v2")).length<=12);
const r=d.reconcileDraft({id:"a",addonIds:["x","saiu"],removed:["b","velho"],observation:"",quantity:2},p("a","A",10,"tradicionais",{removableIngredients:[{id:"b",label:"Bacon"}]}),new Set(["x"]),5);
assert.deepEqual([r.draft.addonIds,r.draft.removed,r.dropped],[["x"],["b"],true]);

// Memória: visitante só na aba; com conta dura dias, sem o recado; sair da conta apaga.
const device=new Map();
global.window.localStorage={getItem:k=>device.get(k)??null,setItem:(k,v)=>device.set(k,String(v)),removeItem:k=>device.delete(k)};
store.clear();
d.saveProductDraft("anon",{id:"a",...base},1000);
assert.equal(device.size,0,"visitante não fica no aparelho");
d.saveProductDraft("maria",{id:"a",...base,observation:"sem pressa"},1000);
assert(!device.get("dfl:product-choices:v1").includes("sem pressa"),"recado não fica no aparelho");
assert.equal(d.readProductDraft("maria","a",2000).observation,"sem pressa","na mesma aba volta inteiro");
store.clear();
assert.deepEqual(d.readProductDraft("maria","a",1000+d.DRAFT_TTL_MS+1).addonIds,["x"],"escolhas voltam no dia seguinte");
assert.equal(d.readProductDraft("joao","a",2000),null);
assert.equal(d.readProductDraft("maria","a",1000+d.SAVED_TTL_MS+1),null,"expira em 7 dias");
d.saveProductDraft("maria",{id:"a",...base},Date.now());
d.saveProductDraft("joao",{id:"a",...base},Date.now());
d.forgetOwnerDrafts("maria");
assert.equal(d.readProductDraft("maria","a"),null,"sair apaga");
assert(d.readProductDraft("joao","a"),"a outra conta fica");

const {shouldReconnectOrders:go,STALE_AFTER_HIDDEN_MS:stale}=loadTs("src/lib/adminOrdersReconnect.ts");
const ok={failed:false,hiddenMs:0,sinceLastMs:1e9,visible:true,online:true};
assert.equal(go(ok),false,"leitura boa não é reaberta à toa");
assert.equal(go({...ok,failed:true}),true);
assert.equal(go({...ok,hiddenMs:stale}),true);
assert.equal(go({...ok,failed:true,online:false}),false);
assert.equal(go({...ok,failed:true,sinceLastMs:100}),false,"sem rajada");
const hook=fs.readFileSync("src/hooks/useAdminOrders.ts","utf8");
for(const piece of ['addEventListener("visibilitychange", recover)','addEventListener("focus", recover)','addEventListener("online", recover)',"listenerDownRef.current=true","unsubscribe();"])assert(hook.includes(piece),piece);
console.log("OK: busca, rascunhos e religação da fila");
