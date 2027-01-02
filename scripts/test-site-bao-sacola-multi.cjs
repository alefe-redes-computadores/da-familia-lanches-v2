#!/usr/bin/env node
// M05/M10 (parecer 2fb029f): sacola perguntada ao Bão não vira busca no cardápio, e duas perguntas não se anulam.
const assert=require("node:assert/strict"),{loadTs}=require("./lib/ts-module-loader.cjs");
const bag=loadTs("src/lib/baoBag.ts"),multi=loadTs("src/lib/baoMultiIntent.ts");
for(const q of ["quanto fica minha sacola?","qual o total do carrinho?","quanto deu a sacola","quanto vou pagar?","me dá um resumo da sacola com o valor"]) assert(bag.isBaoBagTotalQuestion(q),"é pergunta de total: "+q);
for(const q of ["bota na sacola","coloca na sacola o Uai, quanto fica?","cadê meu pedido?","quanto custa o Uai?","tira da sacola"]) assert(!bag.isBaoBagTotalQuestion(q),"não é total da sacola: "+q);
const parts=multi.splitBaoIntents("quanto é o frete pro Centro Teste e vocês aceitam cartão?");
assert.equal(parts.length,2,"frete e pagamento são duas respostas");assert(/Centro Teste/.test(parts[0]),"o bairro fica na pergunta de frete");
assert.equal(multi.splitBaoIntents("quero um lanche com bacon e cheddar").length,1,"ingredientes não dividem");
console.log("OK: Bão — sacola e múltiplas intenções");
