"use strict";
// Buscas salvas: guardadas a pedido, sem telefone nem e-mail, sem repetir e com teto.
const assert=require("node:assert/strict"),fs=require("node:fs");
const s=require("./lib/ts-module-loader.cjs").loadTs("src/lib/adminSavedSearches.ts");
let list=s.addSavedSearch([],"  Bacon ");assert.deepEqual(list,["Bacon"]);
list=s.addSavedSearch(list,"bacon");assert.equal(list.length,1,"não repete");
assert.deepEqual(s.addSavedSearch(list,"(34) 99999-9999"),list,"telefone não é guardado");
assert.deepEqual(s.addSavedSearch(list,"a@b.com"),list);
for(let i=0;i<10;i++)list=s.addSavedSearch(list,"item "+i);assert.equal(list.length,s.MAX_SAVED_SEARCHES);
assert.deepEqual(s.readSavedSearches("{quebrado"),[]);assert.deepEqual(s.readSavedSearches('["ok",3,"11999999999"]'),["ok"]);
assert.equal(s.isSavedSearch(s.removeSavedSearch(list,"ITEM 9"),"item 9"),false);
assert(fs.readFileSync("src/components/admin/AdminQuickSwitcher.tsx","utf8").includes("addSavedSearch("));
console.log("OK: buscas salvas do Admin");
