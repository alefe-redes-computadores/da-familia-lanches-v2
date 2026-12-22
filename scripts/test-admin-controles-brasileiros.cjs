"use strict";
// Datas em formato brasileiro e um único controle de data no Admin.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {brazilianDate}=require("./lib/ts-module-loader.cjs").loadTs("src/lib/brazilianDate.ts");
assert.equal(brazilianDate("2026-12-24"),"24/12/2026");
assert.equal(brazilianDate("2026-12-24T18:30"),"24/12/2026 às 18:30");
assert.equal(brazilianDate(""),"");assert.equal(brazilianDate("12/24/2026"),"");
const dir="src/components/admin";
const raw=fs.readdirSync(dir).filter(f=>f.endsWith(".tsx")&&/<input[^>]*type="(date|datetime-local)"/.test(fs.readFileSync(path.join(dir,f),"utf8")));
assert.deepEqual(raw,[],"campo de data fora do componente brasileiro");
assert(fs.readFileSync(dir+"/ui/AdminSwitch.tsx","utf8").includes('role="switch" aria-checked={checked}'));
console.log("OK: controles do Admin (data brasileira e interruptor)");
