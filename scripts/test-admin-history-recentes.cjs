"use strict";
// Histórico do Admin: passando do teto de leitura, os pedidos MAIS NOVOS continuam aparecendo.
const assert=require("node:assert/strict"),fs=require("node:fs"),ts=require("typescript"),vm=require("node:vm");
const route=fs.readFileSync("src/app/api/admin/orders/route.ts","utf8");
const start=route.indexOf("function terminalMillis"),end=route.indexOf("async function readHistory(",start);
assert(start>=0&&end>start);
const code=ts.transpileModule(route.slice(start,end),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
async function run(total){
  // IDs crescem com o tempo ao contrário: o pedido mais novo é o último por ID.
  const rows=Array.from({length:total},(_,i)=>({id:String(i).padStart(5,"0"),data:()=>({status:"Finalizado",data:i,...(i%2?{statusUpdatedAt:i}:{})})}));
  const q=(list)=>({limit:n=>({get:async()=>({docs:list.slice(0,n),size:Math.min(n,list.length)})}),orderBy:(field)=>q(list.filter(r=>r.data()[field]!==undefined).sort((a,b)=>b.data()[field]-a.data()[field]))});
  const context={adminDb:{collection:()=>q(rows)},looseStatus:v=>v,millis:v=>v||0,serialize:v=>v};
  return vm.runInNewContext(code+"\nreadHistorySnapshot()",context);
}
(async()=>{
  const small=await run(40);assert.equal(small.orders.length,40);assert.equal(small.truncated,false);
  const big=await run(1300);assert.equal(big.truncated,true);assert.equal(big.orders[0].id,"01299","o mais novo vem primeiro");
  assert(big.orders.length>=500);
  console.log("OK: histórico mostra os pedidos mais recentes");
})().catch(e=>{console.error(e);process.exitCode=1});
