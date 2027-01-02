"use strict";
// Tentar um código recusado não derruba o cupom que já vale; um aceito substitui. Executa o hook real.
const assert = require("node:assert/strict"), fs = require("node:fs"), ts = require("typescript");
const coupons = { NOVO5: { valid: true }, VENCIDO: { valid: false } };
const stubs = {
  react: { useEffect: () => {} },
  "firebase/firestore": { doc: (_db, _c, code) => code, getDocFromServer: async (code) => ({ id: code, exists: () => code in coupons, data: () => coupons[code] ?? {}, metadata: {} }) },
  "@/lib/firebase": { db: {} },
  "@/store/auth.store": { useAuthStore: { getState: () => ({ currentUser: null }) } },
  "@/store/cart.store": { useCartStore: { getState: () => ({ getCartTotal: () => 60 }) } },
  "@/lib/couponPolicy": { parseCouponRules: () => ({}), isAdvancedCoupon: () => false },
  "@/lib/couponCart": { couponCartLines: () => [], rememberCoupon: () => {} },
  "@/components/checkout/checkoutShared": { money: (v) => `R$ ${v}` },
};
const source = ts.transpileModule(fs.readFileSync("src/components/checkout/useCheckoutCoupon.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const mod = { exports: {} };
new Function("module", "exports", "require", source)(mod, mod.exports, (name) => stubs[name] ?? new Proxy({
  normalizeCoupon: (id) => ({ id, minOrder: 0 }),
  couponAvailability: (coupon) => coupons[coupon.id].valid ? { ok: true } : { ok: false, reason: "expired" },
  couponDiscount: () => 5, couponEvidenceMatches: () => true,
}, { get: (target, key) => target[key] ?? (() => null) }));

async function attempt(typed) {
  const state = { applied: "HML10", discount: 6, base: 60, message: "" };
  const hook = mod.exports.useCheckoutCoupon({
    items: [1], currentUser: null, scopeMatches: () => true, subtotal: 60, linked: {}, manualReviewNeeded: false,
    submittingRef: { current: false }, couponRequestRef: { current: 0 }, couponCodeRef: { current: "HML10" }, manualRewardOwnerRef: { current: "" }, reapplyCouponRef: { current: "" },
    couponCode: "HML10", manualAppliedCouponCode: "HML10", couponChecking: false,
    setCouponCode: () => {}, setRetentionIntent: () => {}, setCouponChecking: () => {}, setAppliedRewardId: () => {}, setManualEvidence: () => {},
    setAppliedCouponCode: (v) => { state.applied = v; }, setDiscount: (v) => { state.discount = v; }, setCouponBase: (v) => { state.base = v; }, setCouponMessage: (v) => { state.message = v; },
  });
  hook.changeCouponCode(typed);
  assert.equal(state.applied, "HML10", "digitar não derruba o cupom");
  await hook.applyCoupon();
  return state;
}

(async () => {
  Object.defineProperty(globalThis, "navigator", { value: { onLine: true }, configurable: true });
  globalThis.window = { setTimeout, clearTimeout };
  for (const bad of ["VENCIDO", "NAOEXISTE", "com espaço"]) {
    const state = await attempt(bad);
    assert.deepEqual([state.applied, state.discount, state.base], ["HML10", 6, 60], bad);
    assert.match(state.message, /HML10 continua aplicado/);
  }
  assert.match((await attempt("VENCIDO")).message, /expirou/);
  assert.match((await attempt("NAOEXISTE")).message, /não encontrado/);
  const state = await attempt("NOVO5");
  assert.deepEqual([state.applied, state.discount, state.base], ["NOVO5", 5, null]);
  assert.match(state.message, /R\$ 5 de desconto aplicado/, "substituição deve concluir sem cair no catch");
  console.log("OK tentativa de cupom recusada preserva o que já vale; aceita substitui");
})().catch((error) => { console.error(error); process.exit(1); });
