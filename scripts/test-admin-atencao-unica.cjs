"use strict";
// R15 S08: o sino, o filtro "Atenção" e a central de avisos contam a mesma coisa.
const assert=require("node:assert/strict"),fs=require("node:fs");
const l=require("./lib/ts-module-loader.cjs").loadTs("src/lib/adminNoticeList.ts");
const now=Date.parse("2026-12-27T18:00:00Z"),ago=m=>new Date(now-m*60000).toISOString();
const orders=[{id:"a",status:"Pendente",createdAt:ago(45)},{id:"b",status:"Pendente",createdAt:ago(2)},{id:"c",status:"Agendado",scheduledFor:ago(5),createdAt:ago(600)},{id:"d",status:"Em Produção",createdAt:ago(3000)},{id:"e",status:"Finalizado",createdAt:ago(3000)}];
assert.deepEqual([...l.attentionOrderIds(orders,now)].sort(),["a","c","d"]);
assert.equal(l.attentionOrderIds(orders,now).size,l.filterNotices(l.buildAdminNotices(orders,now),"atencao").length);
for(const f of ["src/app/admin/page.tsx","src/components/admin/OperationHealthAdmin.tsx"])assert(!fs.readFileSync(f,"utf8").includes("operationalAttention("),f);
console.log("OK: uma conta de atenção");
// R15 S07: combo antigo (sem itens vinculados) com o mesmo nome e outro preço também aparece; nada é alterado sozinho.
const g=require("./lib/ts-module-loader.cjs").loadTs("src/lib/baoGestor.ts");
const combo=(id,price,name="Combo Casal")=>({id,name,category:"combos",price,disponivel:true,description:""});
assert.deepEqual(g.comboOfferProblems([combo("a",40),combo("b",45),combo("c",45,"Combo Outro")]).mismatched,["Combo Casal (dois cadastros com o mesmo nome)"]);
assert.deepEqual(g.comboOfferProblems([combo("a",40),combo("b",40)]).mismatched,[]);
console.log("OK: combos duplicados");
