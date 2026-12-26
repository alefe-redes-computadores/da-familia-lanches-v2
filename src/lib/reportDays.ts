/**
 * Autoridade dos relatórios: o resumo gravado pode estar atrasado ou incompleto. Ele nunca apaga pedidos
 * concluídos que o próprio Admin já carregou; quando não dá para somar sem risco de contar duas vezes, avisa.
 */
export type ReportDay = {
  dateKey: string; sales: number; revenue: number; subtotal: number; deliveryFees: number; discounts: number;
  delivery: number; pickup: number; scheduled: number; immediate: number; logisticsCompleted: number;
  payments: Record<string, number>; products: Record<string, number>; origins: Record<string, number>;
};
const NUMBERS = ["sales", "revenue", "subtotal", "deliveryFees", "discounts", "delivery", "pickup", "scheduled", "immediate", "logisticsCompleted"] as const;
const MAPS = ["payments", "products", "origins"] as const;

function sum<T extends ReportDay>(a: T, b: T): T {
  const out = { ...a };
  for (const key of NUMBERS) out[key] = (Number(a[key]) || 0) + (Number(b[key]) || 0);
  for (const key of MAPS) {
    const map: Record<string, number> = { ...(a[key] || {}) };
    for (const [name, value] of Object.entries(b[key] || {})) map[name] = (map[name] || 0) + Number(value);
    out[key] = map;
  }
  return out;
}

export function mergeReportDays<T extends ReportDay>(saved: T[], loaded: T[]): { days: T[]; partialDates: string[] } {
  const byDate = new Map(saved.map((day) => [day.dateKey, day]));
  const partialDates: string[] = [];
  for (const live of loaded) {
    const day = byDate.get(live.dateKey);
    if (!day) { byDate.set(live.dateKey, live); continue; }
    const savedSite = Number(day.origins?.site) || 0;
    if (savedSite >= live.sales) continue;
    if (savedSite === 0) byDate.set(live.dateKey, sum(day, live));
    else if (day.sales === savedSite) byDate.set(live.dateKey, { ...day, ...live });
    else partialDates.push(live.dateKey);
  }
  return { days: [...byDate.values()].sort((a, b) => b.dateKey.localeCompare(a.dateKey)), partialDates };
}
