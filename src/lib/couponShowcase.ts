/** Quais cupons cadastrados podem ir para a vitrine pública. Pura: a gravação ainda relê cada cupom. */
export type ShowcaseCoupon = { code: string; type: "fixed" | "percent"; value: number; active: boolean; expiresAt?: { toMillis(): number } | null; startsAt?: { toMillis(): number } | null };
export type ShowcaseChoice = ShowcaseCoupon & { blocked: "" | "pausado" | "vencido" | "ainda não começou" | "sem valor" };

export function showcaseChoices(coupons: ShowcaseCoupon[], published: string[], now: number): ShowcaseChoice[] {
  return coupons
    .map((c) => ({ ...c, blocked: (!c.active ? "pausado" : c.expiresAt && c.expiresAt.toMillis() < now ? "vencido" : c.startsAt && c.startsAt.toMillis() > now ? "ainda não começou" : c.value <= 0 ? "sem valor" : "") as ShowcaseChoice["blocked"] }))
    // inelegível só aparece enquanto estiver publicado, para poder sair
    .filter((c) => !c.blocked || published.includes(c.code));
}

export const couponSummary = (c: ShowcaseCoupon) =>
  c.type === "percent" ? `${c.value}% de desconto` : `${c.value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} de desconto`;
