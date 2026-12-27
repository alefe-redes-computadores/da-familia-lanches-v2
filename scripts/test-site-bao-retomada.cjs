"use strict";
// "Voltando naquele lanche" aponta para o item já falado; sem item, não inventa.
const assert=require("node:assert/strict"),fs=require("node:fs");
const r=require("./lib/ts-module-loader.cjs").loadTs("src/lib/baoRecall.ts");
const products=[{id:"b",name:"Bitela"},{id:"cb",name:"Combo Bitela"},{id:"t",name:"Trem"}];
const turns=[{text:"quanto é o bitela?"},{text:"que horas abrem?"}];
assert.equal(r.lastMentionedProduct(turns,products),"Bitela");
assert.equal(r.lastMentionedProduct([{text:"e o combo bitela?"}],products),"Combo Bitela");
assert.equal(r.recallBaoReference("voltando naquele lanche, tem bacon?","Bitela",products),"o Bitela tem bacon?");
assert.equal(r.recallBaoReference("aquele combo que você mostrou quanto é?","Combo Bitela",products),"o Combo Bitela quanto é?");
assert.equal(r.recallBaoReference("voltando ao trem, tem bacon?","Bitela",products),"trem, tem bacon?");
assert.equal(r.recallBaoReference("voltando naquele lanche",null,products),null);
assert.equal(r.recallBaoReference("quanto é o bitela?","Trem",products),null);
assert.equal(r.isBaoHistoryAsk("e o que eu tinha perguntado antes?"),true);
assert.equal(r.isBaoHistoryAsk("o que eu pedi?"),false,"pedido continua com o acompanhamento");
assert(fs.readFileSync("src/components/layout/bao-chat/useBaoAsk.ts","utf8").includes("recallBaoReference("));
console.log("OK: retomada de assunto no Bão");
