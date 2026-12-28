/** O que falta no registro para a cozinha preparar e a entrega sair. Só lê o que foi gravado: não completa nada. */
import { adminOrderAddress } from "./adminOrderAddress";
import { composeOrder, missingComposition } from "./orderComposition";

const NO_ITEMS = "Itens não registrados", NO_ADDRESS = "Endereço de entrega não registrado";
/** Sem isto não há o que preparar nem para onde levar: confirmar com o cliente não basta, é preciso registrar. */
export const blockingGaps = (gaps: readonly string[]): string[] => gaps.filter((gap) => gap === NO_ITEMS || gap === NO_ADDRESS);
export const needsAddress = (gaps: readonly string[]) => gaps.includes(NO_ADDRESS);

export function preparationGaps(raw: unknown, now = Date.now()): string[] {
  const order = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const view = composeOrder(order), gaps: string[] = [];
  if (!view.items.length) gaps.push(NO_ITEMS);
  const source = [order.itens, order.items, order.itensObj].find(Array.isArray) as unknown[] | undefined;
  (source ?? []).forEach((entry) => { if (missingComposition(entry)) gaps.push(`${String((entry as Record<string, unknown>).name ?? (entry as Record<string, unknown>).nome ?? "Item")}: composição não registrada`); });
  for (const item of view.items) {
    const loose = item.sandwiches > 1 ? item.addons.filter((addon) => !addon.distribution || addon.distribution.unassigned > 0) : [];
    if (loose.length) gaps.push(`${item.name}: adicional sem lanche definido (${loose.map((addon) => addon.name).join(", ")})`);
  }
  if (order.tipoEntrega === "delivery" && !adminOrderAddress(order).summary) gaps.push(NO_ADDRESS);
  // Agendamento vencido há mais de um dia: o horário combinado já não vale; alguém precisa falar com o cliente.
  const scheduled = Date.parse(String(order.scheduledFor ?? ""));
  if (String(order.status ?? "").toLowerCase() === "agendado" && Number.isFinite(scheduled) && now - scheduled > 86_400_000) {
    gaps.push(`Horário agendado já passou (${new Date(scheduled).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })})`);
  }
  if (String(order.status ?? "").toLowerCase() === "agendado" && !Number.isFinite(scheduled)) gaps.push("Pedido agendado sem data e horário registrados");
  return gaps;
}

export type OrderStage = "Aceito" | "Em Produção" | "Pronto" | "Saiu para Entrega" | "Finalizado";
export const isGatedStage = (next: string): next is OrderStage => ["Aceito", "Em Produção", "Pronto", "Saiu para Entrega", "Finalizado"].includes(next);
export type StageGate = { gaps: string[]; pending: string[]; blocked: string[] };
/** Uma regra para toda transição que avança o pedido (aceite, preparo, pronto, despacho e conclusão), usada pelo
 * servidor e pela tela. `blocked` só se resolve registrando; `pending` exige conferência humana uma vez.
 * Pedido que já saiu pode ser encerrado com conferência: a entrega aconteceu e nada é inventado. */
export function stageGate(raw: unknown, next: OrderStage, now = Date.now()): StageGate {
  const order = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const gaps = preparationGaps(order, now);
  const seen = new Set([order.acceptedWithGaps, order.stageConfirmedGaps].flatMap((list) => (Array.isArray(list) ? list.map(String) : [])));
  const left = next === "Finalizado" && String(order.status ?? "") === "Saiu para Entrega";
  const blocked = left ? [] : blockingGaps(gaps);
  return { gaps, blocked, pending: gaps.filter((gap) => !blocked.includes(gap) && !seen.has(gap)) };
}
