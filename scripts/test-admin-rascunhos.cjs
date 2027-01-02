"use strict";
// Rascunho do Admin: volta só sobre o mesmo registro, dentro de um dia e se houver diferença.
const assert=require("node:assert/strict"),fs=require("node:fs");
const d=require("./lib/ts-module-loader.cjs").loadTs("src/lib/adminDraft.ts");
const base=JSON.stringify({name:"Uai",price:"13,00"}),edit={name:"Uai",price:"14,00"},raw=d.packDraft(base,edit,1000);
assert.deepEqual(d.unpackDraft(raw,base,2000),edit);
assert.equal(d.unpackDraft(raw,JSON.stringify({name:"Uai",price:"15,00"}),2000),null,"registro mudou: rascunho não sobrescreve");
assert.equal(d.unpackDraft(raw,base,1000+d.DRAFT_TTL_MS+1),null,"vence em um dia");
assert.equal(d.unpackDraft(d.packDraft(base,JSON.parse(base),1000),base,2000),null,"sem diferença não oferece");
assert.equal(d.unpackDraft("{quebrado",base,0),null);
for(const file of ["admin/catalog/useCatalogProductEditor.ts","admin/CouponsAdmin.tsx","admin/VisualCampaignsAdmin.tsx"]){
  const src=fs.readFileSync("src/components/"+file,"utf8");assert(src.includes("useAdminDraft<")&&src.includes("clearDraft("),file);}
console.log("OK: rascunhos do Admin");
