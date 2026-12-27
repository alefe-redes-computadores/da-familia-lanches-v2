"use strict";
// Erro no Admin sai em português de loja: sem código interno nem mensagem em inglês.
const assert=require("node:assert/strict");
const {adminErrorMessage:m}=require("./lib/ts-module-loader.cjs").loadTs("src/lib/adminErrorMessage.ts");
assert.equal(m(new Error("Sua sessão expirou. Entre novamente no Admin."),"x"),"Sua sessão expirou. Entre novamente no Admin.");
assert.equal(m(new Error("IMAGE_UPLOAD_FAILED"),"Não foi."),"Não foi.");
assert.equal(m(new Error("Cannot read properties of undefined."),"Não foi."),"Não foi.");
assert.match(m(new TypeError("Failed to fetch"),"x"),/Sem conexão/);
assert.match(m(Object.assign(new Error("Missing or insufficient permissions."),{code:"permission-denied"}),"x"),/acesso não permite/);
assert.equal(m("texto solto","Não foi."),"Não foi.");
console.log("OK: erros do Admin em linguagem humana");
