"use strict";
// Toda rota do Admin confere se o acesso foi revogado (verifyIdToken com o segundo parâmetro verdadeiro).
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]);
const open=[...walk("src/app/api/admin"),...walk("src/app/api/internal")].filter(f=>f.endsWith(".ts"))
  .filter(f=>(fs.readFileSync(f,"utf8").match(/verifyIdToken\((?:[^()]|\([^()]*\))*\)/g)||[]).some(call=>!/,\s*true\s*\)$/.test(call)));
assert.deepEqual(open,[],"rotas do Admin sem conferência de revogação");
console.log("OK: rotas do Admin recusam acesso revogado");
