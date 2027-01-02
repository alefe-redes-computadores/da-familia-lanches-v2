import type { OrderScheduleSlot } from "@/lib/orderScheduling";

export type ScheduleDay = { date: string; weekday: string; day: string; month: string; title: string; available: number; slots: OrderScheduleSlot[] };

const format = (date: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("pt-BR", { ...options, timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`)).replace(".", "");
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Agrupa as vagas devolvidas pelo servidor por dia; não cria, remove nem presume horário. */
export function scheduleDays(slots: readonly OrderScheduleSlot[]): ScheduleDay[] {
  const byDate = new Map<string, OrderScheduleSlot[]>();
  for (const slot of slots) byDate.set(slot.date, [...(byDate.get(slot.date) ?? []), slot]);
  return [...byDate].map(([date, list]) => ({
    date, slots: list, available: list.filter((s) => !s.disabled).length,
    weekday: capital(format(date, { weekday: "short" })), day: format(date, { day: "numeric" }), month: capital(format(date, { month: "short" })),
    title: capital(format(date, { weekday: "long", day: "numeric", month: "long" })),
  }));
}
/** Dia aberto: o escolhido, senão o do horário marcado, senão o primeiro com vaga. */
export function openScheduleDay(days: readonly ScheduleDay[], picked: string, selected: string): ScheduleDay | undefined {
  return days.find((d) => d.date === picked) ?? days.find((d) => d.slots.some((s) => s.value === selected)) ?? days.find((d) => d.available > 0) ?? days[0];
}
