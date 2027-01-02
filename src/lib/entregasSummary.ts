/** Resumo de acertos que o Entregas calcula. O Site só mostra: valor ausente continua desconhecido, nunca zero. */
export type EntregasDriver = { name: string; deliveries: number | null; feesCents: number | null; payCents: number | null; dailyCents: number | null; totalCents: number | null; settled: boolean | null };
export type EntregasSummary = {
  from: string; to: string; generatedAt: string; complete: boolean;
  totals: { deliveries: number | null; feesCents: number | null; driverPayCents: number | null; dailyCents: number | null; variableCents?: number | null; additionsCents?: number | null; netSettlementCents?: number | null; changeCents: number | null; pendingSettlementCents: number | null;
    collectedCents: { pix: number | null; dinheiro: number | null; cartao: number | null } };
  drivers: EntregasDriver[];
};
const amount = (value: unknown) => (typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null);
const record = (value: unknown): Record<string, unknown> => (value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {});

export function readEntregasSummary(input: unknown): EntregasSummary | null {
  const data = record(input);
  if (data.ok !== true || !Array.isArray(data.drivers) || typeof data.from !== "string" || typeof data.to !== "string") return null;
  const totals = record(data.totals), collected = record(totals.collectedCents);
  return {
    from: data.from, to: data.to, generatedAt: typeof data.generatedAt === "string" ? data.generatedAt : "", complete: data.complete === true,
    totals: {
      deliveries: amount(totals.deliveries), feesCents: amount(totals.feesCents), driverPayCents: amount(totals.driverPayCents), dailyCents: amount(totals.dailyCents),
      variableCents: amount(totals.variableCents), additionsCents: amount(totals.additionsCents), netSettlementCents: amount(totals.netSettlementCents), changeCents: amount(totals.changeCents), pendingSettlementCents: amount(totals.pendingSettlementCents),
      collectedCents: { pix: amount(collected.pix), dinheiro: amount(collected.dinheiro), cartao: amount(collected.cartao) },
    },
    drivers: data.drivers.slice(0, 50).map((raw) => {
      const driver = record(raw);
      return { name: String(driver.name ?? "").slice(0, 60) || "Sem nome", deliveries: amount(driver.deliveries), feesCents: amount(driver.feesCents), payCents: amount(driver.payCents),
        dailyCents: amount(driver.dailyCents), totalCents: amount(driver.totalCents), settled: typeof driver.settled === "boolean" ? driver.settled : null };
    }),
  };
}
export const centsLabel = (value: number | null) => (value === null ? "não informado" : (value / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
