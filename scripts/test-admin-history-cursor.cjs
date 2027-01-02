"use strict";
// Histórico integral por cursor: sem omitir nem repetir, inclusive com mudanças entre páginas e registros antigos.
const assert=require("node:assert/strict");
const {Timestamp}=require("firebase-admin/firestore");
const h=require("./lib/ts-module-loader.cjs").loadTs("src/lib/server/adminHistory.ts");
const rank=v=>v===undefined?null:v instanceof Timestamp?["ts",v.toMillis()]:typeof v==="string"?["str",v]:typeof v==="number"?["num",v]:["other",0];
const cmp=(a,b)=>a<b?-1:a>b?1:0;
function collection(rows){
  let reads=0;
  const make=(filter,order,start,max)=>({
    where:(field,op,floor)=>make(r=>{const v=r.data.data,a=rank(v),b=rank(floor);return Boolean(a)&&a[0]===b[0]},order,start,max),
    orderBy:(field,dir="asc")=>make(filter,[...order,[typeof field==="string"?field:"__id",dir]],start,max),
    startAfter:(...values)=>make(filter,order,values,max),
    limit:n=>make(filter,order,start,n),
    count:()=>({get:async()=>({data:()=>({count:[...rows.values()].filter(r=>!filter||filter(r)).length})})}),
    get:async()=>{
      const value=(r,f)=>f==="__id"?r.id:rank(r.data[f])[1];
      let list=[...rows.values()].filter(r=>!filter||filter(r));
      list.sort((a,b)=>{for(const [f,d] of order){const c=cmp(value(a,f),value(b,f))*(d==="desc"?-1:1);if(c)return c}return 0});
      if(start){const s=start.map(v=>v instanceof Timestamp?v.toMillis():v);list=list.filter(r=>{for(let i=0;i<order.length&&i<s.length;i++){const [f,d]=order[i];const c=cmp(value(r,f),s[i])*(d==="desc"?-1:1);if(c)return c>0}return false});}
      list=list.slice(0,max);reads+=list.length;
      return {docs:list.map(r=>({id:r.id,data:()=>r.data}))};
    },
  });
  return {...make(null,[],null,Infinity),reads:()=>reads};
}
const terminal=s=>s==="Finalizado"||s==="Cancelado";
const rows=new Map();
const add=(id,data)=>rows.set(id,{id,data});
for(let i=0;i<1300;i++)add("n"+String(i).padStart(5,"0"),{status:i%10===0?"Pendente":"Finalizado",data:Timestamp.fromMillis(1e12+Math.floor(i/3)*1000)});
for(let i=0;i<7;i++)add("s"+i,{status:"Cancelado",data:"2025-01-0"+(i+1)});
add("semdata",{status:"Finalizado"});add("nula",{status:"Finalizado",data:null});
(async()=>{
  const col=collection(rows);
  const first=await h.readHistoryPage(col,null,terminal);
  assert.equal(first.docs.length,20);assert.equal(first.docs[0].id,"n01299","o mais novo vem primeiro");
  assert(first.scanned<=h.HISTORY_BATCH,"a primeira página não lê o patrimônio inteiro: "+first.scanned);
  const seen=new Set(first.docs.map(d=>d.id));
  let cursor=first.cursor,pages=1,mutated=false;
  while(cursor){
    const page=await h.readHistoryPage(col,cursor,terminal);
    for(const d of page.docs){assert(!seen.has(d.id),"repetido "+d.id);seen.add(d.id);}
    cursor=page.cursor;pages++;assert(pages<200);
    // no meio da paginação: chega pedido novo, um antigo muda de status e um já lido some
    if(!mutated){mutated=true;add("novo",{status:"Finalizado",data:Timestamp.fromMillis(2e12)});rows.get("n00010").data.status="Cancelado";rows.delete(first.docs[19].id);}
  }
  const expected=[...rows.values()].filter(r=>terminal(r.data.status)&&r.id!=="novo").map(r=>r.id);
  assert.deepEqual(expected.filter(id=>!seen.has(id)),[],"nada omitido");
  assert(seen.has("semdata")&&seen.has("nula")&&seen.has("s0"),"registros antigos aparecem");
  assert.equal((await h.readHistoryPage(col,null,terminal)).docs[0].id,"novo","o que chegou aparece ao atualizar");
  assert.equal(h.decodeHistoryCursor("lixo").p,"ts");
  console.log("OK: histórico por cursor sem omissão nem repetição");
})().catch(e=>{console.error(e);process.exitCode=1});
