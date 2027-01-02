// Registro sem marca sintética tem a origem dita sem expor dado pessoal; a leitura não altera nada.
const assert=require("node:assert/strict"),fs=require("node:fs"),{loadTs}=require("./lib/ts-module-loader.cjs");
const {foreignOrigin}=loadTs("src/lib/hmlSeed/policy.ts");
const tests=new Set(["uid-de-teste"]),pii={nome:"Fulano",telefone:"55999999999",endereco:"Rua X",email:"a@b.c"};
const row=(data)=>foreignOrigin("Pedidos","abcdef123456",{...pii,...data},tests);
assert.equal(row({userId:"uid-de-teste"}).origin,"conta de teste registrada");
assert.equal(row({userId:"outro-uid",sourceSystem:"dfl_site"}).origin,"compra pelo Site com conta não registrada no ensaio");
assert.equal(row({sourceSystem:"dfl_site"}).origin,"compra pelo Site sem conta");
assert.equal(row({}).origin,"sem origem gravada");
assert.equal(row({createdAt:"2026-12-29T10:00:00Z"}).createdAt,"2026-12-29T10:00:00.000Z");
const out=JSON.stringify(row({userId:"outro-uid",whatsappNotificationsConsent:true}));
for(const value of [...Object.values(pii),"outro-uid","abcdef123456"]) assert.ok(!out.includes(value),value);
const route=fs.readFileSync("src/app/api/internal/hml-seed/route.ts","utf8"),block=route.slice(route.indexOf("const foreignDetails"),route.indexOf("if (action === 'status')"));
assert.doesNotMatch(block,/\.(set|update|delete|create|add)\(/);
console.log("OK HML: origem dos registros sem marca, sem dado pessoal e sem escrita");
