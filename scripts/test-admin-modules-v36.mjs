import fs from "node:fs";

const read = (path) => fs.readFileSync(path, "utf8");
const ok = (value, message) => {
  if (!value) throw new Error(`V36 MODULES: ${message}`);
};

const layout = read("src/app/admin/layout.tsx");
const coupons = read("src/components/admin/CouponsAdmin.tsx");
const couponsCss = read("src/components/admin/CouponsAdmin.module.css");
const catalogCss = read("src/components/admin/CatalogAdmin.module.css");
const ratesCss = read("src/components/admin/DeliveryRatesAdmin.module.css");
const freeCss = read("src/components/admin/FreeDeliveryAdmin.module.css");
const rewardsCss = read("src/components/admin/RewardsAdmin.module.css");
const schedulingCss = read("src/components/admin/SchedulingAdmin.module.css");
const promosCss = read("src/components/admin/PublicPromotionsAdmin.module.css");
const money = read("src/lib/admin-money.ts");

ok(layout.includes("AdminExperienceProvider"), "V35/provider global ausente");
ok(money.includes("parseAdminMoney"), "parser monetário central ausente");
ok(money.includes("adminMoneyTyping"), "máscara monetária central ausente");
ok(money.includes("adminPercentText"), "contrato percentual ausente");

ok(!coupons.includes("onSnapshot"), "Cupons ainda possui listener em tempo real");
ok(coupons.includes("getDocs(collection(db, \"Cupons\"))"), "Cupons não usa leitura dirigida ao abrir");
ok(coupons.includes("setCoupons((current)"), "Cupons não atualiza lista local após mutação");
ok(coupons.includes("Recarregar"), "Cupons não oferece recarga manual");
ok(coupons.includes("useAdminFeedback"), "Cupons não usa toast global");
ok(coupons.includes("useAdminConfirm"), "Cupons não usa diálogo global");
ok(coupons.includes("AdminLoadingState"), "Cupons não usa loading padronizado");
ok(coupons.includes("adminMoneyTyping"), "Cupons não usa máscara monetária central");
ok(!coupons.includes("confirmDelete"), "confirmação dupla antiga permaneceu");

ok(catalogCss.includes("DFL ADMIN V36 — MODULE EXPERIENCE AUTHORITY"), "Catálogo: autoridade V36 ausente");
ok(catalogCss.includes("font-size: 12px"), "Catálogo: microtipografia não foi elevada");
ok(catalogCss.includes("min-height: 48px"), "Catálogo: controles não foram consolidados");
ok(!catalogCss.includes("!important"), "Catálogo: dívida !important reapareceu após V47");
for (const [name, css] of [
  ["Fretes", ratesCss], ["Frete grátis", freeCss],
]) {
  ok(css.includes("DFL ADMIN V36 — MODULE EXPERIENCE AUTHORITY"), `${name}: autoridade V36 ausente`);
  ok(css.includes("font-size: 12px !important"), `${name}: microtipografia não foi elevada`);
  ok(css.includes("min-height: 48px !important"), `${name}: controles não foram consolidados`);
}
// Cupons tem folha única: as mesmas garantias (letra e toque), sem camadas forçadas.
ok(!couponsCss.includes("!important"), "Cupons: camadas forçadas voltaram");
ok(!promosCss.includes("!important") && /\.save\{[^}]*min-height:48px/.test(promosCss), "Vitrine de cupons: folha única com alvo de toque");
ok([...couponsCss.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)].every(m => Number(m[1]) >= 12), "Cupons: texto abaixo de 12px");
ok(/\.primary,\.createCoupon\{[^}]*min-height:48px/.test(couponsCss) && /\.menuButton\{[^}]*min-height:44px/.test(couponsCss), "Cupons: controles menores que o alvo de toque");

// Fidelidade tem folha única: as mesmas garantias (letra e toque), sem camadas com !important.
ok(!rewardsCss.includes("!important"), "Fidelidade: camadas com !important voltaram");
ok([...rewardsCss.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)].every(m => Number(m[1]) >= 12), "Fidelidade: texto abaixo de 12px");
ok(/\.card input\{height:48px/.test(rewardsCss) && /\.save\{[^}]*min-height:48px/.test(rewardsCss) && /\.statusCard button\{[^}]*min-height:44px/.test(rewardsCss), "Fidelidade: controles menores que o alvo de toque");

ok(/\.listHeader\{|\.editorHeader,\.listHeader\{/.test(couponsCss), "Cupons: cabeçalho da lista ausente");
ok(catalogCss.includes("V36 — catálogo"), "Catálogo: polimento mobile ausente");
ok(ratesCss.includes("V36 — fretes"), "Fretes: polimento de edição ausente");
ok(!/font-size:\s*(\d|1[01])px/.test(schedulingCss) && /min-height:44px/.test(schedulingCss), "Agendamentos: letra mínima e alvo de toque");

console.log("============================================================");
console.log(" DFL ADMIN V36 — MÓDULOS OPERACIONAIS — CONTRATOS OK");
console.log("============================================================");
console.log("✓ Cupons sem onSnapshot da coleção inteira");
console.log("✓ Cupons com leitura dirigida + estado local + recarga manual");
console.log("✓ toast/confirm/loading globais usados em Cupons");
console.log("✓ contrato monetário central criado");
console.log("✓ Catálogo/Fretes/Frete grátis/Fidelidade/Agendamentos/Promoções lapidados");
console.log("✓ microtipografia elevada");
console.log("✓ mobile/desktop alinhados à fundação V35");
