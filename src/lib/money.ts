export function money(value: number): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return "R$ 0,00";

  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(n);
}

/** Autoridade única de arredondamento: todo valor comercial é comparado e gravado em centavos inteiros. */
export const toCents = (value: number) => Math.round(value * 100);
export const roundMoney = (value: number) => toCents(value) / 100;

/** Desconto de cupom ou prêmio sobre uma base: nunca negativo, nunca maior que a base, em centavos exatos. */
export function discountOnBase(type: string, value: number, base: number) {
  const raw = type === "percent" ? base * value / 100 : value;
  return roundMoney(Math.min(base, Math.max(0, raw)));
}
