/* Cupom: uma conversão de data e uma regra. Futuro nunca é usável; o Bão confere o código citado. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { loadTs } = require("./lib/ts-module-loader.cjs");
const { couponMillis, parseCouponRules, quoteCoupon } = loadTs("src/lib/couponPolicy.ts");
const { mentionedCouponCode, couponCartLines } = loadTs("src/lib/couponCart.ts");

const now = Date.parse("2026-12-27T12:00:00-03:00");
const lines = couponCartLines([{ id: "x", price: 50, quantity: 1 }]);
const free = { loggedIn: false, priorOrders: 0, couponUsesByCustomer: 0, couponUsesTotal: 0 };
for (const inicio of ["2027-01-01T00:00:00-03:00", Date.parse("2027-01-01T03:00:00Z"), { seconds: 1798772400 }, { toMillis: () => now + 1000 }]) {
  const rules = parseCouponRules("FUTURO10", { ativo: true, tipo: "percent", valor: 10, inicio }, couponMillis);
  assert.deepEqual(quoteCoupon(rules, lines, 50, free, now), { ok: false, reason: "not-started" });
}
const live = parseCouponRules("HML10", { ativo: true, tipo: "percent", valor: 10, minOrder: 40 }, couponMillis);
assert.equal(quoteCoupon(live, lines, 50, free, now).discount, 5);
assert.equal(quoteCoupon(live, couponCartLines([{ id: "x", price: 30, quantity: 1 }]), 30, free, now).reason, "min-order");

assert.equal(mentionedCouponCode("o HML10 está aplicado?"), "HML10");
assert.equal(mentionedCouponCode("meu cupom hml10 vale?"), "HML10");
assert.equal(mentionedCouponCode("cupom NATAL vale?"), "NATAL");
for (const plain of ["tem cupom?", "quero uma coca 2L", "lanche de 120g", "tem algum desconto hoje"]) assert.equal(mentionedCouponCode(plain), "", plain);

for (const file of ["src/app/api/coupons/quote/route.ts", "src/app/api/orders/route.ts"]) assert.match(fs.readFileSync(file, "utf8"), /couponMillis/, file);
// A conferência virou um gancho compartilhado por sacola e Bão (mandato de 29/12: uma conta só).
assert.match(fs.readFileSync("src/components/layout/bao-chat/BaoCouponAnswer.tsx", "utf8"), /useCouponQuote\(code\)/);
assert.match(fs.readFileSync("src/components/ui/useCouponQuote.ts", "utf8"), /fetchCouponQuote/, "o Bão usa a regra do servidor");
const service = fs.readFileSync("src/lib/couponQuoteClient.ts", "utf8");
assert.deepEqual(service.match(/\/api\/[a-z/_-]+/g), ["/api/coupons/quote"], "o serviço do Bão só faz a prévia de cupom");
console.log("OK cupom: data única, futuro barrado e Bão conferindo o código");
