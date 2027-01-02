// Apresentação do cupom de primeira compra: tudo vem do cadastro do cupom (couponPolicy). Nenhum percentual fixo no texto.
import { couponMillis, parseCouponRules, type CouponRules } from "@/lib/couponPolicy";

export { couponMillis };
export const WELCOME_COUPON_CODE = "BEMVINDO10";

/** Regras do cupom se ele estiver valendo agora; senão `null` (não se anuncia cupom pausado, vencido ou futuro). */
export function currentWelcomeCoupon(raw: Record<string, unknown> | null | undefined, now = Date.now()): CouponRules | null {
  if (!raw) return null;
  const rules = parseCouponRules(WELCOME_COUPON_CODE, raw, couponMillis);
  if (!rules.active || rules.value <= 0 || (rules.startsAt && rules.startsAt > now) || (rules.expiresAt && rules.expiresAt < now)) return null;
  return rules;
}

const money = (value: number) => "R$ " + value.toFixed(2).replace(".", ",");

export function welcomeCouponSentence(rules: CouponRules): string {
  const benefit = rules.type === "percent" ? `${rules.value}% de desconto` : `${money(rules.value)} de desconto`;
  return [
    `Cupom ${rules.code}: ${benefit}${rules.firstPurchaseOnly ? " na primeira compra" : ""}${rules.minOrder > 0 ? `, em pedidos a partir de ${money(rules.minOrder)}` : ""}.`,
    rules.stackWithPromotions ? "" : "Não vale sobre itens que já estão em promoção.",
    rules.firstPurchaseOnly ? "Entre na sua conta para usar." : "",
  ].filter(Boolean).join(" ");
}
