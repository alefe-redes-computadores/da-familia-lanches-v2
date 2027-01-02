import "./lib/feature-source.cjs";
import fs from "node:fs";

const read = (path) => fs.readFileSync(path, "utf8");
const ok = (value, message) => {
  if (!value) throw new Error(`V21.2: ${message}`);
};

const scheduling = read("src/lib/orderScheduling.ts");
const checkout = read("src/components/ui/CheckoutModal.tsx");
const checkoutCss = read("src/components/ui/CheckoutModal.module.css");
const last = read("src/hooks/useLastCustomerOrder.ts");
const adminOrders = read("src/hooks/useAdminOrders.ts");
const adminPwa = read("src/components/admin/AdminPwa.tsx");
const sw = read("public/admin-sw.js");
const repository = read("src/lib/orderRepository.ts");
const reverse = read("src/lib/integration/server/reversePersistence.ts");

const schedulingUsesLegacyNormalizedEngine =
  scheduling.includes("normalizeStoreSettings") &&
  scheduling.includes("store.schedule[day]");

const schedulingUsesAuthoritativeApi =
  scheduling.includes('fetch("/api/orders/schedule-slots"') &&
  scheduling.includes('cache: "no-store"') &&
  fs.existsSync("src/lib/orderSchedulePolicy.ts") &&
  fs.existsSync("src/app/api/orders/schedule-slots/route.ts");

ok(
  schedulingUsesLegacyNormalizedEngine ||
  schedulingUsesAuthoritativeApi,
  "checkout ainda lê schedule cru/legado",
);

ok(
  checkout.includes("setScheduledFor((current) =>") && checkout.includes("!slot.disabled") &&
  checkout.includes("<SchedulePicker") &&
  read("src/components/ui/checkout/SchedulePicker.tsx").includes("styles.slots"),
  "horários não possuem seleção segura/visual",
);

ok(
  checkoutCss.includes("V21.2 — SCHEDULING EXPERIENCE") &&
  read("src/components/ui/checkout/SchedulePicker.module.css").includes('.slots button[aria-pressed="true"]'),
  "agenda visual não foi estilizada",
);

// V63.1: checkout protege o carrinho contra alterações concorrentes.
// A confirmação precisa existir antes de limpar; erros preservam os itens.
const guardStart = checkout.indexOf("const clearConfirmedCart = () =>");
const guardEnd = checkout.indexOf("submittingRef.current=true", guardStart);
const guard = guardStart >= 0 && guardEnd > guardStart
  ? checkout.slice(guardStart, guardEnd)
  : "";

ok(
  guard.includes("useCartStore.getState().items") &&
  guard.includes("submittedCart !== currentCart") &&
  guard.includes("return false") &&
  guard.indexOf("submittedCart !== currentCart") <
    guard.indexOf("clearCart();") &&
  guard.includes("clearCart();") &&
  guard.includes("return true"),
  "limpeza do carrinho perdeu a proteção contra alterações",
);

const createCalls = [...checkout.matchAll(/(?:const created\s*=\s*await createCustomerOrder\s*\()/g)]
  .map(match => match.index);

const clearCalls = [...checkout.matchAll(/const cartCleared\s*=\s*(?:guestSaved\s*\?\s*)?clearConfirmedCart\s*\(\s*\)/g)]
  .map(match => match.index);

const successCalls = [...checkout.matchAll(/openModal\s*\(\s*["']order-success["']/g)]
  .map(match => match.index);

// R3: existem duas confirmacoes normais e uma recuperacao quando o
// servidor JA confirmou o pedido, mas o processamento no celular falhou.
// A terceira confirmacao NAO pode limpar o carrinho nem oferecer novo pedido.
// A recuperação também deve descartar uma resposta de sessão anterior.
const recoveryCatch = checkout.search(/}\s*catch\s*\(error\)\s*{\s*if\s*\(!scopeMatches\(\)\)\s*return;\s*if\s*\(confirmedOrderId\)\s*{/);
const recoverySuccess = successCalls[2] ?? -1;
const recoveryGuard = recoveryCatch >= 0 && recoverySuccess > recoveryCatch
  ? checkout.slice(recoveryCatch, recoverySuccess) : "";
ok(
  /const cartCleared\s*=\s*guestSaved\s*\?\s*clearConfirmedCart\(\)\s*:\s*false/.test(checkout) &&
  createCalls.length === 2 &&
  clearCalls.length === 2 &&
  successCalls.length === 4 &&
  createCalls.every((position, index) =>
    position < clearCalls[index] &&
    clearCalls[index] < successCalls[index]
  ) &&
  recoveryCatch > successCalls[1] &&
  recoveryGuard.includes('if (confirmedOrderId) {') &&
  recoveryGuard.includes('setOrderOutcomeUncertain(false)') &&
  recoveryGuard.includes('setFallbackWhatsAppUrl("")') &&
  !recoveryGuard.includes('clearConfirmedCart()') &&
  !recoveryGuard.includes('canOfferManualOrderFallback(') &&
  checkout.slice(successCalls[2], successCalls[3]).includes('resolved.outcome === "found"') &&
  checkout.slice(successCalls[2], successCalls[3]).includes('setFallbackWhatsAppUrl("")') &&
  // Convergência GPT (22/12/2026): a recuperação pode consumir o carrinho SOMENTE pelo mesmo caminho seguro
  // (clearConfirmedCart compara o instantâneo enviado com o carrinho atual e recusa combos experimentais);
  // a tela de sucesso informa a verdade sobre o carrinho em vez de sempre dizer "preservado".
  checkout.slice(successCalls[2], successCalls[3]).includes('const recoveredCartCleared=clearConfirmedCart()') &&
  checkout.includes('if (submittedCart !== currentCart) return false;') &&
  checkout.slice(successCalls[3], checkout.indexOf('return;', successCalls[3])+7).includes('cartPreserved: !recoveredCartCleared'),
  "convidado e cliente Google devem limpar somente após pedido criado",
);

ok(
  (checkout.match(/cartPreserved:\s*!cartCleared/g) || []).length === 2,
  "sucesso deve informar se o carrinho foi realmente preservado",
);

ok(
  last.includes('"Loyalty",') &&
  last.includes("lastCompletedOrderId") &&
  last.includes("lastOrderId"),
  "último pedido ignora projeção autoritativa",
);

ok(
  last.includes('===\n      "Finalizado"') ||
  last.includes('=== "Finalizado"'),
  "último pedido não valida Finalizado",
);

// R16-S01: a conclusão passou para a rota do servidor, que grava a mesma projeção na mesma transação.
ok(
  read("src/app/api/admin/orders/stage/route.ts").includes("lastCompletedOrderId:orderId") &&
  reverse.includes("lastCompletedOrderId:event.payload.externalOrderId"),
  "projeção futura do último concluído incompleta",
);

ok(
  adminOrders.includes("forceVisible: !audible") &&
  adminOrders.includes("navigator.vibrate?.") &&
  adminOrders.includes("await target.play()"),
  "alarme não possui fallback quando autoplay é bloqueado",
);

ok(
  adminPwa.includes("forceVisible?:boolean") &&
  sw.includes("!data.forceVisible"),
  "fallback do alarme não alcança o Service Worker",
);

ok(
  (adminOrders.match(/onSnapshot\(/g) || []).length === 1,
  "V21.2 criou listener Admin adicional",
);

console.log("PRE-APK SITE FIXES V21.2 CONTRACT: OK");
