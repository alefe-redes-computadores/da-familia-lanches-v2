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

/** "Troco para quanto?" tem uma leitura só, na tela e no servidor: centavos, `null` quando vazio e `NaN` quando
 * não é um valor. Ponto é milhar antes de três dígitos ("1.000") e centavo antes de um ou dois ("100.50"). */
export function parseChangeCents(raw: unknown): number | null {
  const text = String(raw ?? "").replace(/^\s*R\$\s*/i, "").trim();
  if (!text) return null;
  const match = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(text) ?? /^(\d+)\.(\d{1,2})$/.exec(text);
  if (!match) return Number.NaN;
  const cents = Number(match[1].replace(/\./g, "")) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return cents > 0 && cents <= 10_000_000 ? cents : Number.NaN;
}
/** Grafia gravada no pedido, sem milhar, legível por todos os consumidores. */
export const changeText = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");

/** Troco já calculado, em centavos: `null` quando não há valor para troco ou ele não cobre o total. */
export function changeDue(changeFor: unknown, total: unknown): number | null {
  const cents = parseChangeCents(changeFor), owed = Number(total);
  if (cents === null || Number.isNaN(cents) || !Number.isFinite(owed) || owed <= 0 || cents < toCents(owed)) return null;
  return (cents - toCents(owed)) / 100;
}
export function changeLine(changeFor: unknown, total: unknown): string {
  const due = changeDue(changeFor, total);
  if (due === null) return "";
  return due === 0 ? "Valor exato, sem troco" : `Troco para ${money((parseChangeCents(changeFor) as number) / 100)} · troco de ${money(due)}`;
}
