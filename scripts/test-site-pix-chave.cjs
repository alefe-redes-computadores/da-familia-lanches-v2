require("./lib/feature-source.cjs");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { loadTs } = require("./lib/ts-module-loader.cjs");
const pix = loadTs("src/lib/pixKey.ts");
const read = (file) => fs.readFileSync(file, "utf8");

// A chave publicada hoje continua valendo e é aceita como telefone, sem mudar um dígito.
assert.equal(pix.validPixKey("telefone", "34997178336"), "34997178336");
assert.equal(pix.currentPixKey(undefined, "34997178336"), "34997178336");
assert.equal(pix.currentPixKey({ key: "" }, "34997178336"), "", "cadastro ilegível não vira outro destinatário");
assert.equal(pix.validPixKey("telefone", "+55 (34) 99717-8336"), "+5534997178336");
assert.equal(pix.validPixKey("cpf", "529.982.247-25"), "52998224725");
assert.equal(pix.validPixKey("cpf", "529.982.247-24"), "");
assert.equal(pix.validPixKey("cpf", "111.111.111-11"), "");
assert.equal(pix.validPixKey("cnpj", "11.222.333/0001-81"), "11222333000181");
assert.equal(pix.validPixKey("email", "Loja@Exemplo.com"), "loja@exemplo.com");
assert.equal(pix.validPixKey("aleatoria", "123e4567-e89b-12d3-a456-426614174000"), "123e4567-e89b-12d3-a456-426614174000");
assert.equal(pix.validPixKey("telefone", "1234"), "");
assert.equal(pix.validPixKey("outro", "34997178336"), "");
// Homologação nunca aceita destino real.
assert.equal(pix.validPixKey("telefone", "34997178336", true), "");
assert.equal(pix.validPixKey("email", "a@real.com", true), "");
assert.equal(pix.validPixKey("email", "pix@hml.invalid", true), "pix@hml.invalid");

const route = read("src/app/api/admin/pix-key/route.ts");
for (const guard of [/isAdminEmail\(claims\.email\) && claims\.email_verified/, /verifyIdToken\(bearer, true\)/, /RECENT_LOGIN_REQUIRED/, /body\.expected !== from/, /collection\("history"\)/]) assert.match(route, guard);
assert.doesNotMatch(read("src/components/ui/CheckoutModal.tsx"), /BUSINESS_CONTACT\.pixKey/, "a tela mostra a chave que o servidor gravou no pedido");
assert.doesNotMatch(read("src/app/api/public/store/route.ts"), /pixKey/i);
console.log("Chave Pix: protegida, validada, com histórico e referência por pedido.");
