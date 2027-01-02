/** Compara só dias já encerrados e explica a diferença pelas duas contas que a compõem: número de pedidos e
 * valor médio. Não atribui causa (promoção, clima etc.): os dados não dizem isso. */
export type ReportDay = { dateKey: string; sales: number; revenue: number; products?: Record<string, number> };
export type ReportComparison = { title: string; change: number; detail: string };

const money = (v: number) => Math.abs(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }).replace(/\u00a0/g, " ");
const back = (today: string, days: number) => new Date(Date.parse(`${today}T12:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);

/** Unidades por produto entre duas janelas; só diferença de 2 ou mais, para não chamar ruído de tendência. */
function movers(now: readonly ReportDay[], before: readonly ReportDay[]): string {
  const diff = new Map<string, number>();
  for (const [rows, sign] of [[now, 1], [before, -1]] as const) for (const day of rows) for (const [name, units] of Object.entries(day.products ?? {})) diff.set(name, (diff.get(name) ?? 0) + sign * Number(units || 0));
  const sorted = [...diff].sort((a, b) => b[1] - a[1]), up = sorted[0], down = sorted[sorted.length - 1];
  return [up && up[1] >= 2 ? ` Mais subiu: ${up[0]} (+${up[1]} un.).` : "", down && down[1] <= -2 ? ` Mais caiu: ${down[0]} (−${-down[1]} un.).` : ""].join("");
}

export function compareReportPeriod(days: readonly ReportDay[], period: string, today: string): ReportComparison | null {
  const window = period === "yesterday" ? { size: 1, gap: 7, title: "Ontem contra o mesmo dia da semana anterior" }
    : period === "7d" ? { size: 7, gap: 7, title: "Últimos 7 dias encerrados contra os 7 anteriores" }
    : period === "30d" ? { size: 30, gap: 30, title: "Últimos 30 dias encerrados contra os 30 anteriores" } : null;
  if (!window) return null; // hoje ainda está correndo
  // 30 dias só compara com histórico que cubra a janela anterior: metade de um mês não é mês.
  if (period === "30d" && !days.some((d) => d.dateKey <= back(today, 57))) return null;
  const slice = (end: number) => days.filter((d) => d.dateKey <= back(today, end) && d.dateKey > back(today, end + window.size));
  const sum = (end: number) => slice(end)
    .reduce((t, d) => ({ sales: t.sales + d.sales, revenue: t.revenue + d.revenue }), { sales: 0, revenue: 0 });
  const now = sum(1), before = sum(1 + window.gap);
  if (!now.sales || !before.sales) return null;
  const change = (now.revenue - before.revenue) / before.revenue;
  const orders = now.sales - before.sales, ticket = now.revenue / now.sales - before.revenue / before.sales;
  const parts = [
    orders ? `${Math.abs(orders)} ${Math.abs(orders) === 1 ? "pedido" : "pedidos"} a ${orders > 0 ? "mais" : "menos"}` : "mesmo número de pedidos",
    Math.abs(ticket) >= 0.01 ? `valor médio ${money(ticket)} ${ticket > 0 ? "maior" : "menor"}` : "mesmo valor médio",
  ];
  const diff = now.revenue - before.revenue;
  const head = Math.abs(diff) < 0.01 ? "Faturamento igual" : `${money(diff)} ${diff > 0 ? "a mais" : "a menos"} (${diff > 0 ? "+" : "−"}${Math.round(Math.abs(change) * 100)}%)`;
  return { title: window.title, change, detail: `${head}: ${parts.join(" e ")}.${movers(slice(1), slice(1 + window.gap))}` };
}
