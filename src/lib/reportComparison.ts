/** Compara só dias já encerrados e explica a diferença pelas duas contas que a compõem: número de pedidos e
 * valor médio. Não atribui causa (promoção, clima etc.): os dados não dizem isso. */
export type ReportDay = { dateKey: string; sales: number; revenue: number };
export type ReportComparison = { title: string; change: number; detail: string };

const money = (v: number) => Math.abs(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }).replace(/\u00a0/g, " ");
const back = (today: string, days: number) => new Date(Date.parse(`${today}T12:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);

export function compareReportPeriod(days: readonly ReportDay[], period: string, today: string): ReportComparison | null {
  const window = period === "yesterday" ? { size: 1, gap: 7, title: "Ontem contra o mesmo dia da semana anterior" }
    : period === "7d" ? { size: 7, gap: 7, title: "Últimos 7 dias encerrados contra os 7 anteriores" } : null;
  if (!window) return null; // hoje ainda está correndo; 30 dias pediria 60 dias de dados
  const sum = (end: number) => days.filter((d) => d.dateKey <= back(today, end) && d.dateKey > back(today, end + window.size))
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
  return { title: window.title, change, detail: `${head}: ${parts.join(" e ")}.` };
}
