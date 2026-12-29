/** O que falta no registro para a cozinha preparar e a entrega sair. Só lê o que foi gravado: não completa nada. */
import { fulfillmentOf } from "./fulfillment";
import { pixMomentOf } from "./pixMoment";
import { pixPaid } from "./integration/pixCustomerPolicy";
import { adminOrderAddress } from "./adminOrderAddress";
import { composeOrder, missingComposition } from "./orderComposition";

export const PIX_UNCONFIRMED = "Pix antecipado ainda não confirmado";
/** Pedido antigo sem a escolha: não se presume nem se trava; alguém confirma com o cliente antes de sair. */
export const PIX_MOMENT_UNKNOWN = "Pix sem momento informado: confirme se o cliente paga antes ou ao receber";
const NO_ITEMS = "Itens não registrados", NO_ADDRESS = "Endereço de entrega não registrado";
/** Tudo que falta para preparar ou entregar precisa ser registrado: marcar "já conferi" não vale como informação. */
export const blockingGaps = (gaps: readonly string[]): string[] => [...gaps];
export const needsAddress = (gaps: readonly string[]) => gaps.includes(NO_ADDRESS);

type Row = Record<string, unknown>;
const ITEM_KEYS = ["itens", "items", "itensObj"] as const;
const itemsKey = (order: Row) => ITEM_KEYS.find((key) => Array.isArray(order[key]));
const itemsOf = (order: Row): Row[] => { const key = itemsKey(order); return key ? order[key] as Row[] : []; };
const recorded = (item: unknown) => Boolean(String((item as { registroOperacional?: { texto?: unknown } } | null)?.registroOperacional?.texto ?? "").trim());
const itemName = (item: Row) => String(item.name ?? item.nome ?? "Item");
const isScheduled = (order: Row) => String(order.status ?? "").toLowerCase() === "agendado";
const looseAddons = (view: ReturnType<typeof composeOrder>["items"][number]) => view.sandwiches > 1 ? view.addons.filter((addon) => !addon.distribution || addon.distribution.unassigned > 0) : [];
/** Agendamento sem data, ou vencido há mais de um dia: o horário combinado já não vale. */
const scheduleGap = (order: Row, now: number): string => {
  if (!isScheduled(order)) return "";
  const scheduled = Date.parse(String(order.scheduledFor ?? ""));
  if (!Number.isFinite(scheduled)) return "Pedido agendado sem data e horário registrados";
  return now - scheduled > 86_400_000 ? `Horário agendado já passou (${new Date(scheduled).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })})` : "";
};

/** Campos que a loja precisa preencher: as linhas sem conteúdo definido e o horário do agendamento. */
export function missingRecords(raw: unknown, now = Date.now()): { items: { index: number; name: string }[]; schedule: boolean } {
  const order = (raw && typeof raw === "object" ? raw : {}) as Row;
  const view = composeOrder(order);
  const items = itemsOf(order).flatMap((entry, index) => !recorded(entry) && (missingComposition(entry) || (view.items[index] && looseAddons(view.items[index]).length)) ? [{ index, name: itemName(entry) }] : []);
  return { items, schedule: Boolean(scheduleGap(order, now)) };
}

/** O que a loja informou, conferido no servidor. Só preenche o que está faltando; o que o cliente gravou não muda. */
export function applyRecords(raw: unknown, input: { registros?: unknown; scheduledFor?: unknown }, by: string, at: string, now = Date.now()): Row | null {
  const order = (raw && typeof raw === "object" ? raw : {}) as Row;
  const missing = missingRecords(order, now), key = itemsKey(order), patch: Row = {};
  const given = (input.registros && typeof input.registros === "object" ? input.registros : {}) as Row;
  const texts = new Map(missing.items.flatMap(({ index }) => {
    const value = given[String(index)];
    const text = typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, 300) : "";
    return text.length >= 3 ? [[index, text] as const] : [];
  }));
  if (key && texts.size) patch[key] = itemsOf(order).map((entry, index) => texts.has(index) ? { ...entry, registroOperacional: { texto: texts.get(index), por: by, em: at } } : entry);
  const when = typeof input.scheduledFor === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input.scheduledFor) ? `${input.scheduledFor}:00-03:00` : "";
  if (missing.schedule && Date.parse(when) > now) Object.assign(patch, { scheduledFor: when, scheduledLabel: `${when.slice(8, 10)}/${when.slice(5, 7)} às ${when.slice(11, 16)}`, scheduleRegisteredBy: by, scheduleUpdatedAt: at });
  return Object.keys(patch).length ? patch : null;
}

export function preparationGaps(raw: unknown, now = Date.now()): string[] {
  const order = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const view = composeOrder(order), gaps: string[] = [];
  if (!view.items.length) gaps.push(NO_ITEMS);
  itemsOf(order).forEach((entry) => { if (!recorded(entry) && missingComposition(entry)) gaps.push(`${itemName(entry)}: composição não registrada`); });
  view.items.forEach((item, index) => {
    const loose = recorded(itemsOf(order)[index]) ? [] : looseAddons(item);
    if (loose.length) gaps.push(`${item.name}: adicional sem lanche definido (${loose.map((addon) => addon.name).join(", ")})`);
  });
  if (fulfillmentOf(order.tipoEntrega) === "delivery" && !adminOrderAddress(order).summary) gaps.push(NO_ADDRESS);
  const late = scheduleGap(order, now);
  if (late) gaps.push(late);
  return gaps;
}

/** Vale do aceite à conclusão, até alguém conferir uma vez: aceitar ou concluir sem olhar era o que o parecer apontou. */
export function pixMomentPending(raw: unknown): boolean {
  const order = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const seen = [order.acceptedWithGaps, order.stageConfirmedGaps].some((list) => Array.isArray(list) && list.includes(PIX_MOMENT_UNKNOWN));
  return !seen && /^pix$/i.test(String(order.metodoPagamento ?? "").trim()) && pixMomentOf(order) === null && !pixPaid(order);
}

export type OrderStage = "Aceito" | "Em Produção" | "Pronto" | "Saiu para Entrega" | "Finalizado";
export const isGatedStage = (next: string): next is OrderStage => ["Aceito", "Em Produção", "Pronto", "Saiu para Entrega", "Finalizado"].includes(next);
export type StageGate = { gaps: string[]; pending: string[]; blocked: string[] };
/** Uma regra para toda transição que avança o pedido (aceite, preparo, pronto, despacho e conclusão), usada pelo
 * servidor e pela tela. `blocked` só se resolve registrando; `pending` exige conferência humana uma vez e só existe
 * depois que o pedido já saiu.
 * Pedido que já saiu pode ser encerrado com conferência: a entrega aconteceu e nada é inventado. */
export function stageGate(raw: unknown, next: OrderStage, now = Date.now()): StageGate {
  const order = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const gaps = preparationGaps(order, now);
  const seen = new Set([order.acceptedWithGaps, order.stageConfirmedGaps].flatMap((list) => (Array.isArray(list) ? list.map(String) : [])));
  const left = next === "Finalizado" && String(order.status ?? "") === "Saiu para Entrega";
  const blocked = left ? [] : blockingGaps(gaps);
  // Pix antecipado só sai confirmado (despacho; na retirada, a entrega ao cliente). Pix na entrega sai pendente.
  const leaving = next === (fulfillmentOf(order.tipoEntrega) === "pickup" ? "Finalizado" : "Saiu para Entrega");
  if (leaving && !left && pixMomentOf(order) === "antecipado" && !pixPaid(order)) blocked.push(PIX_UNCONFIRMED);
  if (pixMomentPending(order)) gaps.push(PIX_MOMENT_UNKNOWN);
  return { gaps, blocked, pending: gaps.filter((gap) => !blocked.includes(gap) && !seen.has(gap)) };
}
