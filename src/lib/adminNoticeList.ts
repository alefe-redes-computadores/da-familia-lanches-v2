/**
 * DV07 (desenho 21): lista de avisos do painel, montada SOMENTE com os pedidos que a tela ja carregou.
 * Nao existe registro de avisos antigos: a lista mostra o que precisa de acao AGORA e some quando o pedido anda.
 * Nenhuma leitura nova, nenhuma escrita.
 */
import { ageLabel, isAwaitingCommercialAcceptance, operationalAttention, orderAgeMinutes, type AdminOrder } from "./adminOrders";
import { isOverdueScheduledOrder } from "./scheduledOrderFocus";
import { orderTabForStatus, type OrderTab } from "./adminGlobalSearch";
import { normalizarStatus } from "./orderUtils";

export type NoticeKind = "atrasado" | "agendado" | "atencao" | "novo";
export type NoticeFilter = "todos" | "atencao" | "novos";
export type AdminNotice = { key: string; orderId: string; tab: OrderTab; kind: NoticeKind; title: string; detail: string; when: string; minutes: number | null };

const RANK: Record<NoticeKind, number> = { atrasado: 0, agendado: 1, atencao: 2, novo: 3 };
export const NOTICE_KIND_LABEL: Record<NoticeKind, string> = { atrasado: "Urgente", agendado: "Agendado atrasado", atencao: "Atenção", novo: "Novo" };
export const MAX_NOTICES = 50;
/** Pedido aberto há mais de um dia não é urgência de cozinha: é registro parado, que pede baixa. */
const STALE_MINUTES = 24 * 60;

const shortId = (id: string) => `#${String(id).slice(-8).toUpperCase()}`;
const nameOf = (o: AdminOrder) => String(o.userName || o.customerSnapshot?.name || "Cliente").trim() || "Cliente";

export function buildAdminNotices(orders: ReadonlyArray<AdminOrder>, now: number = Date.now()): AdminNotice[] {
  const out: AdminNotice[] = [];
  for (const order of orders) {
    const status = normalizarStatus(order.status as string);
    if (status === "Finalizado" || status === "Cancelado") continue;
    const base = { orderId: String(order.id), tab: orderTabForStatus(status), title: `${shortId(String(order.id))} · ${nameOf(order)}`, when: ageLabel(order, now), minutes: orderAgeMinutes(order, now) };
    const overdue = isOverdueScheduledOrder(status, order.scheduledFor, now);
    // Para agendado, o relógio começa no horário marcado, não no dia em que foi feito.
    const waited = overdue ? (now - Date.parse(String(order.scheduledFor))) / 60000 : order.scheduledFor ? 0 : base.minutes ?? 0;
    if (waited > STALE_MINUTES) {
      out.push({ ...base, key: `${order.id}:parado`, kind: "atencao", detail: "Parado há mais de um dia. Confira o que aconteceu e finalize ou cancele." });
      continue;
    }
    if (overdue) {
      out.push({ ...base, key: `${order.id}:agendado`, kind: "agendado", detail: "Chegou a hora do pedido agendado e ele ainda não entrou em preparo." });
      continue;
    }
    const attention = operationalAttention(order, now);
    if (attention) { out.push({ ...base, key: `${order.id}:atencao`, kind: attention.level === "high" ? "atrasado" : "atencao", detail: attention.label }); continue; }
    if (isAwaitingCommercialAcceptance(order)) out.push({ ...base, key: `${order.id}:novo`, kind: "novo", detail: "Novo pedido aguardando aceite." });
  }
  const stale = (n: AdminNotice) => Number(n.key.endsWith(":parado"));
  return out.sort((a, b) => stale(a) - stale(b) || RANK[a.kind] - RANK[b.kind] || (b.minutes ?? 0) - (a.minutes ?? 0) || a.key.localeCompare(b.key));
}

/** Uma conta só para o sino, o filtro "Atenção", a central de avisos e a Saúde da operação. */
export function attentionOrderIds(orders: ReadonlyArray<AdminOrder>, now: number = Date.now()): Set<string> {
  return new Set(filterNotices(buildAdminNotices(orders, now), "atencao").map((notice) => notice.orderId));
}

export function filterNotices(list: ReadonlyArray<AdminNotice>, filter: NoticeFilter): AdminNotice[] {
  if (filter === "novos") return list.filter((n) => n.kind === "novo");
  if (filter === "atencao") return list.filter((n) => n.kind !== "novo");
  return [...list];
}
