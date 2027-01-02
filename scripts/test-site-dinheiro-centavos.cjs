// Autoridade única de centavos: desconto de cupom e de prêmio é o mesmo em todo caminho e sem sobra de ponto flutuante.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { loadTs } = require("./lib/ts-module-loader.cjs");
const money = loadTs("src/lib/money.ts");
assert.equal(money.roundMoney(0.1 + 0.2), 0.3);
assert.equal(money.discountOnBase("percent", 10, 41.99), 4.2);
assert.equal(money.discountOnBase("fixed", 50, 41.99), 41.99);
assert.equal(money.discountOnBase("fixed", -1, 41.99), 0);
// Mesma regra de arredondamento de antes (comparação em centavos): nenhum valor muda de centavo.
for (let c = 1; c <= 20000; c += 7) for (const p of [5, 10, 15, 33]) assert.equal(money.toCents(money.discountOnBase("percent", p, c / 100)), Math.round((c / 100) * p / 100 * 100));
for (const file of ["src/lib/couponPolicy.ts", "src/lib/coupons.ts", "src/lib/rewards.ts", "src/app/api/orders/route.ts"]) {
  const source = fs.readFileSync(file, "utf8");
  assert.match(source, /discountOnBase\(/, `${file} usa a autoridade única`);
  assert.doesNotMatch(source, /\* (coupon|rules|reward)\.(value|discountValue)\s*\)?\s*\/ 100/, `${file} não recalcula o percentual`);
}
const route = fs.readFileSync("src/app/api/orders/route.ts", "utf8");
assert(route.includes("const subtotal = roundMoney(") && route.includes("fee = roundMoney(fee);") && route.includes("const total = roundMoney("), "o servidor grava subtotal, taxa e total em centavos");
console.log("Dinheiro em centavos: cupom, prêmio, subtotal, taxa e total OK");
