// Combo com item pausado: fora de venda no lado público e no servidor; o Bão explica e não troca nada sozinho.
const fs = require("fs"), assert = require("assert/strict");
const { loadTs } = require("./lib/ts-module-loader.cjs");
const { withComboAvailability, pausedReason } = loadTs("src/lib/comboAvailability.ts");
const { baoBlockedCombo } = loadTs("src/lib/baoBlocked.ts");
const { quoteBaoPlan, EMPTY_BAO_PLAN } = loadTs("src/lib/baoPlan.ts");
const { revalidateBaoSimulation } = loadTs("src/lib/baoSimulation.ts");
const item = (id, name, price, extra = {}) => ({ id, name, price, category: "tradicionais", description: "", disponivel: true, ...extra });
const combo = (id, name, price, parts) => item(id, name, price, { category: "combos", bundleItems: parts.map(([productId, quantity]) => ({ productId, quantity })) });
// Cenário inédito: nomes que não existem no cardápio real.
const menu = [item("lua", "X-Lua", 18), item("sol", "X-Sol", 16), item("chuva", "Suco da Chuva", 7, { category: "bebidas" }),
  combo("noite", "Combo Madrugada", 40, [["lua", 2], ["chuva", 1]]), combo("dia", "Combo Alvorada", 34, [["sol", 2]]), combo("orfao", "Combo Neblina", 30, [["sumido", 1]])];
const by = (list, id) => list.find((p) => p.id === id);

let shop = withComboAvailability(menu);
assert(shop.every((p) => p.disponivel === true), "nada muda enquanto nada está pausado (item sem vínculo não bloqueia)");
assert.equal(baoBlockedCombo("quero o combo madrugada", shop, null), null);

const paused = menu.map((p) => p.id === "lua" ? { ...p, disponivel: false } : p);
shop = withComboAvailability(paused);
assert.equal(by(shop, "noite").disponivel, false, "combo com item pausado sai da venda");
assert.equal(by(shop, "dia").disponivel, true);
assert.equal(by(paused, "noite").disponivel, true, "o cadastro do Admin não é alterado");
assert.equal(pausedReason(by(shop, "noite")), "porque X-Lua está em falta");

const answer = baoBlockedCombo("me vê o combo madrugada", shop, null);
assert(answer && /Combo Madrugada não está disponível agora, porque X-Lua está em falta/.test(answer.text), answer?.text);
assert(/sem você escolher/.test(answer.text), "não substitui sozinho");
assert(answer.rows.some((p) => p.id === "dia") && answer.rows.some((p) => p.id === "chuva"), "outro combo e o que ainda sai avulso");
assert(answer.rows.every((p) => p.disponivel !== false), "só alternativa que dá para comprar");
assert(/acima do seu limite de/.test(baoBlockedCombo("combo madrugada", shop, 5).text), "orçamento respeitado na explicação");
assert.equal(baoBlockedCombo("combo alvorada", shop, null), null, "combo disponível segue a conversa normal");
assert.equal(baoBlockedCombo("quais combos tem", shop, null), null, "pergunta geral não vira aviso");

// Conta e retomada: o bloqueado não entra no total e é nomeado com o motivo.
const plan = { ...EMPTY_BAO_PLAN, lines: [{ productId: "noite", quantity: 1, without: [] }, { productId: "dia", quantity: 1, without: [] }] };
assert.equal(quoteBaoPlan(plan, shop.filter((p) => p.disponivel)).subtotal, 34);
const back = revalidateBaoSimulation({ v: 1, owner: "guest", savedAt: 1, budget: 90, people: 2, lines: [{ productId: "noite", quantity: 1, without: [], unit: 40 }] }, shop);
assert.deepEqual(back.changes, ["Combo Madrugada não está disponível agora, porque X-Lua está em falta."]);
assert.equal(back.plan.lines.length, 0);

// Uma só regra: cardápio público e servidor usam a mesma função; o Admin não pede a visão de venda.
assert(/pausedComponents\(product/.test(fs.readFileSync("src/app/api/orders/route.ts", "utf8")), "servidor recusa");
for (const file of ["src/app/HomeView.tsx", "src/components/ui/CartModal.tsx", "src/components/ui/ProductDetailsModal.tsx", "src/components/layout/bao-chat/useBaoSources.ts"])
  assert(/useCatalog\(\{[^}]*sellable/.test(fs.readFileSync(file, "utf8")), `${file}: visão de venda`);
assert(!/sellable/.test(fs.readFileSync("src/components/admin/catalog/useCatalogState.ts", "utf8")), "Admin vê o cadastro");
// GOLD 191: o Admin explica a suspensão e leva ao item; não altera disponibilidade sozinho.
const list = fs.readFileSync("src/components/admin/catalog/CatalogProductsPanel.tsx", "utf8");
assert(/Fora de venda/.test(list) && /pausedReason\(/.test(list) && /openEditProduct\(part!\)/.test(list), "Admin mostra o componente e leva a ele");
assert(!/toggleProduct\(part/.test(list), "sem reativação automática");
assert(/pausedReason\(/.test(fs.readFileSync("src/components/admin/catalog/CatalogProductEditor.tsx", "utf8")), "editor do combo avisa");
console.log("ok combo-indisponivel");
