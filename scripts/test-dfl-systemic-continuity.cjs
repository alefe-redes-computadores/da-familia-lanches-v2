"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),ts=require("typescript");
const rows=new Map();let blocked=false;
const storage={getItem:k=>{if(blocked)throw Error("blocked");return rows.get(k)??null},setItem:(k,v)=>{if(blocked)throw Error("blocked");rows.set(k,v)},removeItem:k=>rows.delete(k)};
const m={exports:{}};new Function("module","exports","window","localStorage","Event",ts.transpileModule(fs.readFileSync("src/lib/guestContinuity.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,{dispatchEvent(){}},storage,Event);
const g=m.exports,k="dfl:guest-orders:v1",o={id:"site_"+"a".repeat(40),status:"Pendente",total:25,deliveryMode:"pickup",createdAt:Date.now(),customerName:"Synthetic",items:[{name:"Synthetic",quantity:1}],trackingKey:"a".repeat(24)};
rows.set(k,"{broken");assert.deepEqual(g.readGuestOrders(),[]);assert.equal(g.rememberGuestOrder(o),true);assert.equal(rows.get(k),"{broken");assert.equal(g.readGuestOrders()[0].id,o.id);assert.equal(g.updateGuestOrderStatus(o.id,"Pronto",{pixConfirmed:true}),true);assert.equal(g.readGuestOrders()[0].status,"Pronto");assert.equal(g.updateGuestOrderStatus(o.id,"Pronto",{pixConfirmed:false}),true);assert.equal(g.readGuestOrders()[0].pixConfirmed,true);
rows.set("dfl:guest-profile:v1",JSON.stringify({name:123}));assert.equal(g.readGuestIdentity(),null);rows.set("dfl:guest-google-prompt:v1","null");assert.deepEqual(g.readGuestPrompt(),{dismissals:0,stage:0});blocked=true;assert.deepEqual(g.readGuestOrders(),[]);assert.equal(g.readGuestIdentity(),null);assert.doesNotThrow(()=>g.markGooglePromptShown("menu"));blocked=false;
console.log("DFL_SYSTEMIC_CONTINUITY_PASS: corrupt storage, sidecar, monotonic PIX, storage denied");
