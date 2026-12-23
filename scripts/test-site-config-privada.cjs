const assert = require("node:assert/strict");
const fs = require("node:fs");
const { loadTs } = require("./lib/ts-module-loader.cjs");
const access = loadTs("src/lib/testAccess.ts");
const history = loadTs("src/lib/changeHistory.ts");
const read = (file) => fs.readFileSync(file, "utf8");

assert.equal(access.TEST_ACCESS_DOC, "store_private/testAccess");
assert.deepEqual(access.effectiveTestEmails(undefined, { testAllowedEmails: ["A@x.invalid", "a@x.invalid", "sem-arroba"] }), ["a@x.invalid"], "antes da migração vale o campo antigo");
assert.deepEqual(access.effectiveTestEmails({ emails: [] }, { testAllowedEmails: ["a@x.invalid"] }), [], "privado vazio revoga, não ressuscita");

// A coleção privada não tem regra própria: clientes caem na negação geral, em produção e na homologação.
for (const file of ["firestore.rules", "firestore.hml.rules"]) {
  assert.doesNotMatch(read(file), /store_private/, `${file}: sem liberação para a coleção privada`);
  assert.match(read(file), /match \/\{document=\*\*\} \{\s*allow read, write: if false;/, `${file}: negação geral`);
}
// Nada novo grava a lista no documento público, e o histórico não a traz de volta.
assert.doesNotMatch(read("src/components/admin/StoreOperationAdmin.tsx") + read("src/lib/storeSettingsPatch.ts"), /testAllowedEmails/);
assert.equal("testAllowedEmails" in history.historySnapshot({ mode: "auto", testAllowedEmails: ["a@x.invalid"] }), false);
// O cliente só recebe "liberado ou não"; a lista é só do administrador permanente.
assert.match(read("src/app/api/customer/test-access/route.ts"), /json\(\{ allowed:/);
assert.doesNotMatch(read("src/app/api/customer/test-access/route.ts"), /emails:/);
assert.match(read("src/app/api/admin/test-access/route.ts"), /isAdminEmail\(claims\.email\)/);
console.log("Configuração privada: e-mails de teste fora da leitura pública.");
