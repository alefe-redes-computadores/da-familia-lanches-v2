"use strict";
// Desfazer mudança de cupom: nunca sobrescreve mudança posterior nem mexe em contadores de uso.
const assert=require("node:assert/strict"),fs=require("node:fs");
const {couponMark,couponRestorePatch}=require("./lib/ts-module-loader.cjs").loadTs("src/lib/couponUndo.ts");
assert.equal(couponMark(undefined),"ausente");
assert.notEqual(couponMark({updatedAt:{seconds:1,nanoseconds:2}}),couponMark({updatedAt:{seconds:1,nanoseconds:3}}));
const patch=couponRestorePatch({ativo:true,valor:10,usedCount:7,createdAt:1},"APAGAR");
assert.equal(patch.valor,10);assert.equal(patch.maxUses,"APAGAR");
assert(!("usedCount" in patch)&&!("createdAt" in patch));
const ui=fs.readFileSync("src/components/admin/CouponsAdmin.tsx","utf8");
assert(ui.includes("couponMark(current) !== lastChange.mark"),"confere antes de desfazer");
console.log("OK: desfazer cupom");
