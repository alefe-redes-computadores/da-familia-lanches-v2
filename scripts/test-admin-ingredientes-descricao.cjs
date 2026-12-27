"use strict";
// R15 S05: sugestão de ingredientes só a partir do que a descrição publicada enumera.
const assert=require("node:assert/strict");
const c=require("./lib/ts-module-loader.cjs").loadTs("src/lib/catalogCompleteness.ts");
assert.deepEqual(c.ingredientsFromDescription("Com presunto e mussarela."),["Presunto","Mussarela"]);
assert.deepEqual(c.ingredientsFromDescription("2 hambúrgueres, filé de frango, bacon, milho."),["2 hambúrgueres","Filé de frango","Bacon","Milho"]);
assert.deepEqual(c.ingredientsFromDescription("Para quem gosta de bacon."),[]);
assert.deepEqual(c.ingredientsFromDescription(""),[]);
console.log("OK: ingredientes a partir da descrição");
