// Onde o Bão aponta um problema que se resolve na tela, ele oferece a ação.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { loadTs } = require("./lib/ts-module-loader.cjs");
const bao = loadTs("src/lib/baoDomains.ts");
assert.equal(bao.baoDelivery({ zeros: 1, total: 3 }).action, "Ajustar a primeira taxa");
assert.equal(bao.baoPendingPix({ waiting: 2 }).action, "Abrir o mais antigo");
assert.equal(bao.baoCoupons({ welcomeOn: true, active: [], now: 0 }).action, "Criar cupom");
assert.equal(bao.baoCoupons({ welcomeOn: false, active: [{ code: "FIM10", expiresAt: 1000 }], now: 0 }).code, "FIM10");
assert.equal(bao.baoLoyalty({ active: true, discountType: "fixed", discountValue: 50, minOrder: 10 }).action, "Ajustar o desconto");
const profile = loadTs("src/lib/storeProfile.ts");
for (const gap of profile.storeProfileGaps({})) assert(profile.storeProfileGapField(gap), gap);
assert.equal(profile.storeProfileGapField("Falta o CEP."), "cep");
for (const [file, needle] of [["DeliveryRatesAdmin", "finding.action"], ["CouponsAdmin", "finding.action"], ["RewardsAdmin", "finding.action"], ["StoreProfileAdmin", "Completar agora"]])
  assert(fs.readFileSync(`src/components/admin/${file}.tsx`, "utf8").includes(needle), file);
assert(fs.readFileSync("src/app/admin/page.tsx", "utf8").includes("label: finding.action!"), "Pix pendente leva ao pedido");
console.log("Bão: diagnóstico com ação OK");
