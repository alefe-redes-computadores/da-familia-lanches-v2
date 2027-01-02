"use strict";
// Erro no Admin sai em português de loja: sem código interno nem mensagem em inglês.
const assert=require("node:assert/strict");
const {adminErrorMessage:m}=require("./lib/ts-module-loader.cjs").loadTs("src/lib/adminErrorMessage.ts");
assert.equal(m(new Error("Sua sessão expirou. Entre novamente no Admin."),"x"),"Sua sessão expirou. Entre novamente no Admin.");
assert.equal(m(new Error("IMAGE_UPLOAD_FAILED"),"Não foi."),"Não foi.");
assert.equal(m(new Error("Cannot read properties of undefined."),"Não foi."),"Não foi.");
assert.match(m(new TypeError("Failed to fetch"),"x"),/Sem conexão/);
assert.match(m(Object.assign(new Error("Missing or insufficient permissions."),{code:"permission-denied"}),"x"),/acesso não permite/);
assert.equal(m(new Error("Falhou de propósito"),"x"),"Falhou de propósito");
assert.equal(m(new Error("Quota exceeded for project"),"Não foi."),"Não foi.");
assert.equal(m("texto solto","Não foi."),"Não foi.");
// Toda mensagem própria do cardápio precisa chegar à tela como foi escrita.
const client=require("node:fs").readFileSync("src/lib/adminCatalogClient.ts","utf8");
const own=[...client.matchAll(/^ [A-Z_]+:("(?:[^"\\]|\\.)*"),?$/gm)].map((x)=>JSON.parse(x[1]));
assert(own.length>15,"mensagens do cardápio lidas");
for(const text of own)assert.equal(m(new Error(text),"outra"),text,text);
console.log("OK: erros do Admin em linguagem humana");
