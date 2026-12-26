require("./lib/feature-source.cjs");
"use strict";
// Aviso informativo de preço diferente entre adicionais parecidos.
const assert=require("node:assert/strict"),fs=require("node:fs");
const {addonPriceNeighbors:n}=require("./lib/ts-module-loader.cjs").loadTs("src/lib/addonNeighbors.ts");
const list=[{id:"a",name:"Bacon",price:2.99},{id:"b",name:"Bacon extra",price:4},{id:"c",name:"Cebola",price:1}];
assert.deepEqual(n({id:"a",name:"Bacon",price:2.99},list).map(x=>x.id),["b"]);
assert.deepEqual(n({id:"",name:"bacon crocante",price:4},list).map(x=>x.id),["a"]);
assert.deepEqual(n({id:"c",name:"Cebola",price:1},list),[]);
assert.deepEqual(n({id:"",name:"Bacon",price:null},list),[]);
assert(fs.readFileSync("src/components/admin/CatalogAdmin.tsx","utf8").includes("addonPriceNeighbors("));
console.log("OK: preço parecido de adicionais");
