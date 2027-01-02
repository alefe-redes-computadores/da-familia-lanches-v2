require("./lib/feature-source.cjs");
// Criar e editar a mesma entidade seguem as mesmas regras.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = (f) => fs.readFileSync(f, "utf8");
const account = read("src/components/ui/AccountModal.tsx"), checkout = read("src/components/ui/CheckoutModal.tsx"), rates = read("src/components/admin/DeliveryRatesAdmin.tsx");
for (const [name, source] of [["Conta", account], ["Checkout", checkout]]) {
  assert.match(source, /inspectDistrict\(/, `${name}: bairro completo`);
  assert.match(source, /streetNeedsClarification\(/, `${name}: rua completa`);
}
const persist = account.slice(account.indexOf("const persistAddress"), account.indexOf("const makeDefault"));
assert(persist.indexOf("inspectDistrict(") < persist.indexOf("saveUserAddresses(") && persist.indexOf("streetNeedsClarification(") < persist.indexOf("saveUserAddresses("), "Conta valida antes de gravar");
const save = rates.slice(rates.indexOf("const save = async"));
assert(save.indexOf("const unnamed") > -1 && save.indexOf("const unnamed") < save.indexOf("setDoc("), "bairro sem nome nunca é removido em silêncio");
assert(rates.includes("finishEdit(item._key)") && /const finishEdit[\s\S]{0,600}já está cadastrado/.test(rates), "editar bairro recusa nome vazio ou repetido");
console.log("Paridade criar × editar: endereço e bairro OK");
// Digitar o endereço à mão não trava o campo na primeira letra (só o que veio do CEP fica protegido).
assert(account.includes("setManualAddress(true);setDistrict(e.target.value)") && account.includes("setManualAddress(true);setStreet(e.target.value)"), "bairro e rua continuam digitáveis");
// AUD-08: quando o painel conta mais que a vitrine, a seção diz quantos estão à venda.
assert(read("src/components/admin/CatalogAdmin.tsx").includes("à venda`"), "contagem da categoria explica indisponíveis");
// Exceções de horário: o mesmo formulário cria e edita, sem deixar a data antiga para trás.
const store = read("src/components/admin/StoreOperationAdmin.tsx");
assert(store.includes("onClick={()=>editEx(x)}") && store.includes("x.date!==ex.date&&x.date!==exDate") && store.includes("Cancelar edição"), "exceção editável no mesmo formulário");
// Endereços já guardados não são reescritos: padrão e exclusão só mexem na marcação, sem revalidar o conteúdo.
const own = account.slice(account.indexOf("const makeDefault"), account.indexOf("const logout"));
assert(own.includes("({...a,isDefault:a.id===id})") && !/inspectDistrict|streetNeedsClarification/.test(own), "endereço histórico preservado");
