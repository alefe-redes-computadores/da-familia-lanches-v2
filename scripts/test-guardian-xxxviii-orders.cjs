"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),ts=require("typescript"),vm=require("node:vm");
const read=p=>fs.readFileSync(p,"utf8");
const route=read("src/app/api/admin/orders/route.ts");
const hook=read("src/hooks/useAdminOrders.ts");
const customer=read("src/hooks/useCustomerOrders.ts");
const modal=read("src/components/ui/OrdersModal.tsx");
const card=read("src/components/layout/OrderCard.tsx");
const page=read("src/app/admin/page.tsx");
// Teste executável da implementação real de readActiveOrders, sem Firebase nem clientes reais.
const start=route.indexOf("async function readActiveOrders()");
const end=route.indexOf("/*",start);
assert.ok(start>=0&&end>start);
const source=route.slice(start,end);
const compiled=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText;
async function testCount(count){
 const rows=Array.from({length:count},(_,i)=>({id:String(i).padStart(4,"0"),data:()=>({status:"Pendente",data:i})}));
 const reads=[];
 const adminDb={collection(){return {where(field,op,status){assert.equal(field,"status");assert.equal(op,"==");return {orderBy(){return {limit(size){assert.equal(size,40);const get=async cursor=>{const all=status==="Pendente"?rows:[];const start=cursor?all.findIndex(r=>r.id===cursor.id)+1:0;const docs=all.slice(start,start+size);reads.push(docs.length);return {docs,size:docs.length}};return {get:()=>get(),startAfter:cursor=>({get:()=>get(cursor)})}}}}}}}}};
 const context={adminDb,FieldPath:{documentId:()=>"__name__"},ACTIVE_STATUSES:["Pendente","Pronto"],ACTIVE_PAGE_SIZE:40,sortDocs:docs=>docs.slice().reverse(),serialize:v=>v};
 const result=await vm.runInNewContext(compiled+"\nreadActiveOrders()",context);
 assert.equal(result.length,count);assert.equal(new Set(result.map(x=>x.id)).size,count);assert.ok(reads.every(n=>n<=40));
}
(async()=>{for(const n of [0,1,40,100,101,161])await testCount(n);
assert.match(hook,/where\("status", "in", \[\.\.\.ACTIVE_QUERY_STATUSES\]\),\s*\)/);
assert.match(hook,/snapshot\.metadata\.fromCache/);
assert.match(hook,/serverSnapshotSeen/);
assert.doesNotMatch(customer,/limit\(20\)/);
assert.match(modal,/pending\[\(cursor\+i\)%pending\.length\]/);
assert.doesNotMatch(modal,/statusProgress\(/);
assert.match(card,/generalNote/);assert.match(card,/notedItems/);assert.match(card,/Recebimento não confirmado/);
assert.match(page,/setScheduledOverdueOnly\(true\)[^\n]+setSearch\(""\)/);
console.log("Guardian XXXVIII: paginação sintética, cobertura e contratos estruturais OK");
})().catch(e=>{console.error(e);process.exitCode=1});
