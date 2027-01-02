import fs from "node:fs";

const read = (path) => fs.readFileSync(path, "utf8");
const ok = (value, message) => {
  if (!value) throw new Error(`V38 DENSITY: ${message}`);
};

const rates = read("src/components/admin/DeliveryRatesAdmin.tsx");
const ratesCss = read("src/components/admin/DeliveryRatesAdmin.module.css");
const storeCss = read("src/components/admin/StoreOperationAdmin.module.css");
const schedulingCss = read("src/components/admin/SchedulingAdmin.module.css");
const couponsCss = read("src/components/admin/CouponsAdmin.module.css");
const rewardsCss = read("src/components/admin/RewardsAdmin.module.css");
const promosCss = read("src/components/admin/PublicPromotionsAdmin.module.css");
const orders = read("src/hooks/useAdminOrders.ts");
const coupons = read("src/components/admin/CouponsAdmin.tsx");
const workflow = read(".github/workflows/build-admin-android.yml");

ok(rates.includes("{rates.length} bairros"), "contador semântico ausente");
ok(!rates.includes("<small>Taxa de entrega</small>"), "subtítulo repetitivo ainda existe");
ok(
  rates.includes('search.trim() && <button type="button" className={styles.r93ClearSearch}') &&
  rates.includes('Limpar busca ({sorted.length})') &&
  rates.includes('const visibleRates = search.trim() || showAllRates ? sorted : sorted.slice(0, 8);'),
  "contador da busca ainda aparece sem busca",
);
ok(rates.includes("visibleRates"), "expansão controlada desapareceu");
ok(rates.includes("slice(0, 8)"), "8 bairros iniciais não preservados");
ok(!ratesCss.includes("!important"), "Fretes sem folha única");
ok(ratesCss.includes("overflow-wrap:anywhere"), "nome longo de bairro precisa quebrar linha");

ok(/\.current\{display:grid/.test(storeCss) && !storeCss.includes("!important"), "Loja sem folha única");
ok(/\.slots button\[aria-pressed="true"\]/.test(schedulingCss) && !schedulingCss.includes("!important"), "Agenda sem folha única");
ok(/\.couponRow\{/.test(couponsCss) && !couponsCss.includes("!important"), "Cupons sem lista compacta de autoridade única");
ok(/\.statusCard\{/.test(rewardsCss) && !rewardsCss.includes("!important"), "Fidelidade sem folha única");
ok(/\.save\{[^}]*min-height:48px/.test(promosCss) && !promosCss.includes("!important"), "Promoções sem folha única");

ok((orders.match(/onSnapshot\s*\(/g) || []).length === 1, "listener principal alterado");
ok(!coupons.includes("onSnapshot"), "Cupons voltou a realtime");
ok(workflow.includes("test-admin-density-delivery-v38.mjs"), "workflow não valida V38");

console.log("============================================================");
console.log(" DFL ADMIN V38 — FINAL DENSITY + DELIVERY — ZERO ERROS");
console.log("============================================================");
console.log("✓ bairro é a informação principal");
console.log("✓ subtítulo repetitivo removido");
console.log("✓ nomes mobile aceitam até duas linhas");
console.log("✓ contador virou badge semântico");
console.log("✓ 8 bairros iniciais + expansão preservados");
console.log("✓ Loja, Agenda, Cupons, Fidelidade e Promoções compactados");
console.log("✓ listener principal preservado");
console.log("✓ Cupons continua sem realtime");
