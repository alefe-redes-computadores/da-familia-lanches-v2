/**
 * Autoridade ÚNICA do cálculo de cupom (cliente, prévia e servidor usam este módulo; o servidor decide).
 * Módulo puro: sem Firebase, sem relógio implícito. Cupons antigos (sem regras novas) calculam exatamente como antes.
 */
import { discountOnBase, roundMoney } from "./money";

export type CouponRules = {
  code: string; active: boolean; type: "fixed" | "percent"; value: number; minOrder: number;
  startsAt: number | null; expiresAt: number | null;
  /** Só a primeira compra elegível (exige conta; o servidor confere o histórico). */
  firstPurchaseOnly: boolean;
  /** false = não vale sobre itens promocionais (carrinho misto desconta só os elegíveis). Padrão true (comportamento antigo). */
  stackWithPromotions: boolean;
  eligibleCategories: string[] | null; eligibleProductIds: string[] | null;
  maxUses: number | null; perCustomerLimit: number | null;
};
export type CouponLine = { productId: string; category?: string; unitPrice: number; quantity: number; promotional: boolean };
export type CouponDenial = "inactive" | "invalid" | "not-started" | "expired" | "min-order" | "no-eligible-items" | "login-required" | "not-first-purchase" | "limit-reached" | "customer-limit-reached";
export type CouponCustomerState = { loggedIn: boolean; priorOrders: number; couponUsesByCustomer: number; couponUsesTotal: number };

const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const list = (v: unknown): string[] | null => Array.isArray(v) && v.length ? v.map(x => String(x).trim()).filter(Boolean) : null;
const bool = (v: unknown, fallback: boolean) => typeof v === "boolean" ? v : fallback;
const limit = (v: unknown) => { const n = Math.floor(num(v)); return n > 0 ? n : null; };

/** Uma conversão para início e fim: Timestamp, número, texto ISO ou {seconds}. Data ilegível é null. */
export const couponMillis = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const stamp = value as { toMillis?: () => number; seconds?: number; _seconds?: number };
  if (typeof stamp.toMillis === "function") return stamp.toMillis();
  const seconds = Number(stamp.seconds ?? stamp._seconds);
  const time = typeof value === "number" ? value : Number.isFinite(seconds) ? seconds * 1000 : Date.parse(String(value));
  return Number.isFinite(time) ? time : null;
};

/** `millis` converte Timestamp/número/data do lado que chama (cliente ou servidor). */
export function parseCouponRules(code: string, raw: Record<string, unknown>, millis: (v: unknown) => number | null): CouponRules {
  const firstPurchaseOnly = raw.firstPurchaseOnly === true || raw.primeiraCompra === true;
  return {
    code: code.trim().toUpperCase(),
    active: raw.ativo === true || raw.active === true,
    type: raw.tipo === "percent" || raw.tipo === "porcentagem" || raw.type === "percent" ? "percent" : "fixed",
    value: Math.max(0, num(raw.valor ?? raw.percent)),
    minOrder: Math.max(0, num(raw.minOrder ?? raw.pedidoMinimo)),
    startsAt: millis(raw.startsAt ?? raw.inicio), expiresAt: millis(raw.expiresAt ?? raw.validade),
    firstPurchaseOnly,
    stackWithPromotions: bool(raw.stackWithPromotions ?? raw.cumulativoComPromocoes, true),
    eligibleCategories: list(raw.eligibleCategories ?? raw.categoriasElegiveis),
    eligibleProductIds: list(raw.eligibleProductIds ?? raw.produtosElegiveis),
    maxUses: limit(raw.maxUses ?? raw.limiteTotal),
    // Primeira compra implica no máximo um uso por cliente.
    perCustomerLimit: firstPurchaseOnly ? 1 : limit(raw.perCustomerLimit ?? raw.limitePorCliente),
  };
}

/** Precisa de conferência no servidor (conta, histórico ou contadores)? */
export const needsServerCheck = (r: CouponRules) => r.firstPurchaseOnly || r.maxUses !== null || r.perCustomerLimit !== null;
/** Qualquer regra além do cálculo antigo. */
export const isAdvancedCoupon = (r: CouponRules) => needsServerCheck(r) || !r.stackWithPromotions || r.eligibleCategories !== null || r.eligibleProductIds !== null;

/** Produto promocional: preço "de" maior que o atual, categoria de promoções ou preço de upsell. Sem outra definição inventada. */
export const isPromotionalProduct = (p: { price?: number; oldPrice?: number | null; category?: string }, upsell = false) =>
  upsell || p.category === "promocoes" || (typeof p.oldPrice === "number" && typeof p.price === "number" && p.oldPrice > p.price);

const cents = (v: number) => Math.round(v * 100);

export function eligibleSubtotal(rules: CouponRules, lines: CouponLine[]) {
  let eligible = 0, excludedPromotional = 0, excludedOther = 0;
  for (const l of lines) {
    const amount = l.unitPrice * l.quantity;
    if (!rules.stackWithPromotions && l.promotional) { excludedPromotional += amount; continue; }
    if (rules.eligibleCategories && !rules.eligibleCategories.includes(l.category ?? "")) { excludedOther += amount; continue; }
    if (rules.eligibleProductIds && !rules.eligibleProductIds.includes(l.productId)) { excludedOther += amount; continue; }
    eligible += amount;
  }
  return { eligible: roundMoney(eligible), excludedPromotional: roundMoney(excludedPromotional), excludedOther: roundMoney(excludedOther) };
}

export type CouponQuote = { ok: true; discount: number; eligible: number; excludedPromotional: number; excludedOther: number } | { ok: false; reason: CouponDenial };

export function quoteCoupon(rules: CouponRules, lines: CouponLine[], subtotal: number, customer: CouponCustomerState, now: number): CouponQuote {
  if (!rules.active) return { ok: false, reason: "inactive" };
  if (rules.value <= 0) return { ok: false, reason: "invalid" };
  if (rules.startsAt && rules.startsAt > now) return { ok: false, reason: "not-started" };
  if (rules.expiresAt && rules.expiresAt < now) return { ok: false, reason: "expired" };
  if (cents(subtotal) < cents(rules.minOrder)) return { ok: false, reason: "min-order" };
  if (needsServerCheck(rules) && !customer.loggedIn && (rules.firstPurchaseOnly || rules.perCustomerLimit !== null)) return { ok: false, reason: "login-required" };
  if (rules.firstPurchaseOnly && customer.priorOrders > 0) return { ok: false, reason: "not-first-purchase" };
  if (rules.maxUses !== null && customer.couponUsesTotal >= rules.maxUses) return { ok: false, reason: "limit-reached" };
  if (rules.perCustomerLimit !== null && customer.couponUsesByCustomer >= rules.perCustomerLimit) return { ok: false, reason: rules.firstPurchaseOnly ? "not-first-purchase" : "customer-limit-reached" };
  const parts = eligibleSubtotal(rules, lines);
  if (parts.eligible <= 0) return { ok: false, reason: "no-eligible-items" };
  const discount = discountOnBase(rules.type, rules.value, parts.eligible);
  if (discount <= 0) return { ok: false, reason: "invalid" };
  return { ok: true, discount, ...parts };
}

/** Quando o cupom não vale sobre a sacola inteira, a tela diz a base usada; base igual ao subtotal não precisa de aviso. */
export function couponBaseNote(eligible: number | null | undefined, subtotal: number): string {
  if (eligible === null || eligible === undefined || cents(eligible) >= cents(subtotal)) return "";
  const brl = (value: number) => `R$ ${value.toFixed(2).replace(".", ",")}`;
  return `Calculado sobre ${brl(eligible)}. Os outros ${brl(roundMoney(subtotal - eligible))} da sacola não entram neste cupom.`;
}

/** Texto humano e curto para cada recusa (sem jargão). */
export const couponDenialMessage = (r: CouponDenial, minOrder = 0) => ({
  inactive: "Este cupom está pausado.", invalid: "Este cupom está configurado de forma inválida.", "not-started": "Este cupom ainda não começou.",
  expired: "Este cupom expirou.", "min-order": `Este cupom exige pedido mínimo de R$ ${minOrder.toFixed(2).replace(".", ",")}.`,
  "no-eligible-items": "Este cupom não vale para os itens do sua sacola.", "login-required": "Entre na sua conta para usar este cupom.",
  "not-first-purchase": "Este cupom vale só para a primeira compra.", "limit-reached": "Este cupom atingiu o limite de usos.",
  "customer-limit-reached": "Você já usou este cupom o máximo de vezes permitido.",
} as Record<CouponDenial, string>)[r];
