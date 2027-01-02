"use strict";
// Rota do motivo de pausa executada de verdade, com autenticação e banco substituídos.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),ts=require("typescript");
const docs=new Map();
const collection={limit:()=>({get:async()=>({docs:[...docs].map(([id,data])=>({id,data:()=>data}))})}),doc:id=>({set:async v=>docs.set(id,v),delete:async()=>docs.delete(id)})};
const {pauseNote}=require("./lib/ts-module-loader.cjs").loadTs("src/lib/pauseNote.ts");
const mocks={
 "next/server":{NextResponse:{json:(body,init)=>({body,status:init?.status??200})}},
 "@/lib/integration/server/adminAuth":{adminAuth:{verifyIdToken:async(t,revoked)=>{assert.equal(revoked,true);if(t==="revogado")throw new Error("revoked");return {email:t}}}},
 "@/lib/integration/server/admin":{adminDb:{collection:()=>collection}},
 "@/lib/adminAuthorization":{isAdminEmail:e=>e==="dono@example.invalid"},
 "@/lib/pauseNote":{pauseNote},
};
const out=ts.transpileModule(fs.readFileSync(path.resolve("src/app/api/admin/pause-notes/route.ts"),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const mod={exports:{}};new Function("module","exports","require",out)(mod,mod.exports,n=>{assert(mocks[n],n);return mocks[n]});
const req=(token,body)=>({headers:{get:()=>token?"Bearer "+token:null},json:async()=>body});
(async()=>{
 const {GET,PUT}=mod.exports,dono="dono@example.invalid";
 for(const token of ["","revogado","cliente@example.invalid"]){assert.equal((await GET(req(token))).status,401);assert.equal((await PUT(req(token,{id:"x",reason:"r"}))).status,401);}
 assert.equal(docs.size,0);
 assert.equal((await PUT(req(dono,{id:"../x",reason:"r"}))).status,400);
 await PUT(req(dono,{id:"uai",reason:"Acabou o pão",returnOn:"2026-12-24"}));
 assert.equal((await GET(req(dono))).body.notes.uai.reason,"Acabou o pão");
 await PUT(req(dono,{id:"uai"}));assert.equal(docs.size,0,"sem conteúdo, apaga");
 console.log("OK: rota do motivo de pausa");
})().catch(e=>{console.error(e);process.exit(1)});
