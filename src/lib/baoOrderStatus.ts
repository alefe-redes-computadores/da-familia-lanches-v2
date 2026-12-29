import { pixMomentOf, pixOnDeliveryLabel } from "./pixMoment";
import { deliveryTrackingPresentation } from "@/lib/deliveryTracking";
import { baoPhrase, baoStatusKey, type BaoVoiceStyle } from "@/lib/baoTone";
import { statusTitle, statusDescription, nextCustomerMessage } from "@/lib/orderStatus";
import { normalizarStatus } from "@/lib/orderUtils";
import { isPixOrder, pixPaid } from "@/lib/integration/pixCustomerPolicy";
import { paymentLabel } from "@/lib/orderCompat";
import { cancellationDisplay } from "@/lib/orderCancellation";

/** Acompanhamento de pedido e pagamento dentro da conversa do Bão.
 * Usa SOMENTE os pedidos da própria conta logada, já confirmados pelo servidor. Nunca inventa estado de pagamento, confirmação
 * ou previsão de entrega: o que o pedido não informa é dito como limitação, em linguagem natural. */
const plain = (value: string) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export type BaoOrderQuestion = { kind: "status" | "payment" | "details"; asksEta: boolean;
  /** Número dito pelo cliente ou pergunta sobre cancelamento: procura também no histórico. */
  code?: string; cancelled?: boolean };
export function parseBaoOrderQuestion(text: string): BaoOrderQuestion | null {
  const said = plain(String(text ?? "").slice(0, 240)).replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  if (!said) return null;
  const asksEta = /\b(previsao|quanto tempo|quando chega|que horas chega|demora|falta muito|chega quando)\b/.test(said);
  // "Formas de pagamento", "aceita Pix", "como pagar" são perguntas gerais, não sobre o pedido da pessoa.
  if (/\b(formas? de pagamento|aceita|aceitam|como pagar|como posso pagar|posso pagar)\b/.test(said)) return null;
  const payment = /\b(meu |o )?(pix|pagamento)\b.{0,40}\b(confirmad\w*|caiu|foi (?:confirmad\w*|recebid\w*|aprovad\w*)|pago|aprovad\w*|recebid\w*|compensou)\b/.test(said)
    || /\b(?:ja )?(?:caiu|compensou) (?:o |meu )?(?:pix|pagamento)\b/.test(said)
    || /\b(?:meu )?(?:pix|pagamento) (?:ja )?(?:caiu|compensou|foi)\b/.test(said);
  if (payment) return { kind: "payment", asksEta };
  if (/\bo que (?:foi que )?(?:eu |que eu )?(?:pedi|comprei)\b|\b(?:itens|resumo|detalhes) do (?:meu )?(?:ultimo )?pedido\b|\bquanto (?:deu|ficou|foi) (?:o )?meu pedido\b|\bmeu ultimo pedido\b/.test(said)) return { kind: "details", asksEta };
  const code = /\bpedido (?:de )?(?:numero |n |num )?(?:hml )?(\d{3,12}[a-z0-9]*)\b/.exec(said)?.[1];
  const cancelled = /\bcancel\w*/.test(said) && /\b(por ?que|motivo|foi cancelad\w*|cancelaram)\b/.test(said);
  if (code) return { kind: "status", asksEta, code, ...(cancelled ? { cancelled } : {}) };
  if (cancelled) return { kind: "status", asksEta, cancelled };
  const status = /\b(cade|onde (?:esta|ta|anda)|como (?:esta|ta|anda)|status|acompanhar|rastrear|andamento)\b.{0,30}\bpedido\b/.test(said)
    || /\bmeu pedido (?:ja )?(?:saiu|chegou|ficou pronto|esta pronto|ta pronto|foi aceito|foi confirmado|esta a caminho|esta sendo feito)\b/.test(said)
    || /\b(?:previsao|quanto tempo|quando chega|demora).{0,25}\b(?:meu )?pedido\b/.test(said)
    || /\b(?:meu )?pedido\b.{0,25}\b(?:previsao|demora|quando chega|quanto tempo)\b/.test(said);
  // Perguntas sobre a entrega em si (motoboy, paradas, próxima parada) também são sobre o pedido da pessoa.
  const delivery = /\b(cade|onde (?:esta|ta|anda)|ja saiu|esta chegando|ta chegando)\b.{0,20}\b(motoboy|entregador|minha entrega|meu lanche)\b/.test(said)
    || /\b(motoboy|entregador|minha entrega|meu lanche)\b.{0,20}\b(ja saiu|saiu|esta chegando|ta chegando|a caminho|chegou)\b/.test(said)
    || /\bquantas (?:paradas|entregas) (?:faltam|tem|antes)\b|\b(?:sou|eu sou) (?:o |a )?proxim[oa]\b/.test(said);
  if (delivery) return { kind: "status", asksEta };
  return status ? { kind: "status", asksEta } : null;
}

export type BaoOrderSource = { loading: boolean; stale: boolean; error: string; orders: readonly Record<string, any>[] };
export type BaoOrderCard = { code: string; status: string; state: "active" | "done" | "cancelled"; updated: string;
  items: { quantity: number; name: string; total: number | null }[]; fee: number | null; discount: number | null; total: number | null;
  payment: { ok: boolean; title: string; detail: string } };
export type BaoOrderAnswer = { title: string; text: string; lines: string[]; state: "waiting" | "limited" | "empty" | "found"; showOrders: boolean; card?: BaoOrderCard };

const amount = (value: unknown) => { const number = typeof value === "number" ? value : Number.NaN; return Number.isFinite(number) && number >= 0 ? number : null; };
const millis = (value: unknown) => {
  const at = value && typeof (value as { toMillis?: unknown }).toMillis === "function" ? (value as { toMillis: () => number }).toMillis() : typeof value === "string" || typeof value === "number" ? new Date(value).getTime() : Number.NaN;
  return Number.isFinite(at) && at > 0 ? at : null;
};
const hourLabel = (value: unknown) => { const at = millis(value); return at === null ? "" : new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }).format(new Date(at)).replace(":", "h"); };

/** Cartão do pedido (andamento, detalhes e pagamento): só o que está gravado no pedido. */
export function baoOrderCard(order: Record<string, any>): BaoOrderCard {
  const pickup = order.tipoEntrega === "pickup", status = normalizarStatus(order.status), updated = hourLabel(order.statusUpdatedAt ?? order.updatedAt);
  const paid = isPixOrder(order) && pixPaid(order), paidAt = hourLabel(order.paidAt ?? order.pixConfirmedAt);
  const label = paymentLabel(order.metodoPagamento);
  return {
    code: String(order.id ?? "").slice(-8).toUpperCase(), status: statusTitle(order.status, pickup),
    state: status === "Cancelado" ? "cancelled" : status === "Finalizado" ? "done" : "active",
    updated: updated ? `Atualização às ${updated}` : "",
    items: (Array.isArray(order.itens) ? order.itens : []).slice(0, 30).map((item: any) => { const quantity = Math.max(1, Math.trunc(Number(item?.quantity) || 1)), price = amount(item?.price);
      return { quantity, name: String(item?.name ?? "Item"), total: price === null ? null : price * quantity }; }),
    fee: pickup ? null : amount(order.taxaEntrega), discount: amount(order.desconto) || null, total: amount(order.total),
    // O cartão resume; a explicação completa fica na frase da resposta, sem repetir.
    payment: status === "Cancelado" ? { ok: false, title: "Sem pagamento a acompanhar", detail: "Pedido cancelado" }
      : paid ? { ok: true, title: "Pix confirmado", detail: paidAt ? `Pagamento registrado às ${paidAt}` : "Pagamento registrado no pedido" }
      : isPixOrder(order) && pixMomentOf(order) === "entrega" ? { ok: false, title: pixOnDeliveryLabel(pickup), detail: "Pague pelo QR Code ao receber" }
      : isPixOrder(order) ? { ok: false, title: "Pix ainda não confirmado", detail: "Aguardando a confirmação no pedido" }
      : { ok: false, title: label === "NÃO INFORMADO" ? "Forma não registrada" : `Escolhido: ${label.charAt(0) + label.slice(1).toLowerCase()}`, detail: "Não confirma recebimento" },
  };
}

const scheduledLabel = (order: Record<string, any>) => {
  const at = typeof order.scheduledFor === "string" ? Date.parse(order.scheduledFor) : Number.NaN;
  return Number.isFinite(at)
    ? new Intl.DateTimeFormat("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }).format(new Date(at)).replace(".", "")
    : "";
};
export function baoOrderPaymentLine(order: Record<string, any>) {
  const status = normalizarStatus(order.status);
  if (status === "Cancelado") return "Pedido cancelado: nenhum pagamento a acompanhar por aqui.";
  if (isPixOrder(order) && !pixPaid(order) && pixMomentOf(order) === "entrega") return `${pixOnDeliveryLabel(order.tipoEntrega === "pickup")}: você paga pelo QR Code ao receber. Ainda não há pagamento registrado. Se preferir, dá para antecipar em Meus pedidos.`;
  if (isPixOrder(order)) return pixPaid(order) ? "Pix: pagamento confirmado no pedido." : "Pix: o pagamento ainda não consta como confirmado. Não considere pago até a confirmação aparecer no pedido.";
  const label = paymentLabel(order.metodoPagamento);
  return label === "NÃO INFORMADO" ? "A forma de pagamento não está registrada neste pedido." : `Forma escolhida: ${label.charAt(0) + label.slice(1).toLowerCase()}. É só a escolha feita no pedido: não confirma recebimento.`;
}
export function describeBaoOrders(question: BaoOrderQuestion, source: BaoOrderSource, voice?: BaoVoiceStyle, seed = 0): BaoOrderAnswer {
  // A voz configurada só troca a redação da etapa; a etapa em si vem do pedido.
  const stage = (status: unknown, pickup: boolean) => { const key = baoStatusKey(normalizarStatus(status as string), pickup); return voice && key ? baoPhrase(key, voice, seed) : statusDescription(status as string, pickup); };
  if (source.loading) return { state: "waiting", title: "Conferindo seus pedidos…", text: "Só um instante.", lines: [], showOrders: false };
  if (source.error || source.stale) return { state: "limited", title: "Não consegui confirmar seus pedidos agora", showOrders: true, lines: [],
    text: "Sem essa confirmação eu prefiro não dizer em que etapa está, nem se o pagamento caiu. Abra Meus Pedidos para ver a situação atualizada ou fale com a equipe." };
  if (question.code || question.cancelled) {
    const key = (order: Record<string, any>) => plain(String(order.id ?? "")).replace(/[^a-z0-9]/g, "");
    const found = question.code
      ? source.orders.filter((order) => key(order).endsWith(question.code!))
      : source.orders.filter((order) => normalizarStatus(order.status) === "Cancelado").slice(0, 1);
    if (found.length !== 1) return { state: "empty", showOrders: true, lines: [], title: question.code ? `Não achei o pedido ${question.code.toUpperCase()}` : "Não encontrei pedido cancelado",
      text: "Procurei nos pedidos carregados da sua conta. Confira o número em Meus Pedidos e se entrou com a mesma conta." };
    const order = found[0], pickup = order.tipoEntrega === "pickup", status = normalizarStatus(order.status);
    const reason = cancellationDisplay(order).text;
    const track = pickup || status === "Cancelado" ? null : deliveryTrackingPresentation(order);
    if (track?.visible) return { state: "found", showOrders: true, title: `Pedido ${String(order.id).slice(-8).toUpperCase()}: ${track.title.replace(/ ✓$/, "").toLowerCase()}`,
      text: [track.description, track.detail].filter(Boolean).join(" "), lines: [baoOrderPaymentLine(order)], card: baoOrderCard(order) };
    return { state: "found", showOrders: true, title: `Pedido ${String(order.id).slice(-8).toUpperCase()}: ${statusTitle(order.status, pickup).toLowerCase()}`,
      text: status === "Cancelado" ? reason : stage(order.status, pickup), lines: [baoOrderPaymentLine(order)], card: baoOrderCard(order) };
  }
  const active = source.orders.filter((order) => !["Finalizado", "Cancelado"].includes(normalizarStatus(order.status)));
  if (question.kind === "details") {
    const order = active[0] ?? source.orders[0];
    if (!order) return { state: "empty", title: "Não encontrei pedido na sua conta", showOrders: true, lines: [], text: "Confira se entrou com a mesma conta usada no pedido." };
    return { state: "found", showOrders: true, lines: [], title: "Seu último pedido", text: "Estes são os itens que constam no pedido.", card: baoOrderCard(order) };
  }
  if (!active.length) return { state: "empty", title: "Não encontrei pedido em andamento", showOrders: true, lines: [],
    text: "Na sua conta não há pedido aberto agora. Pedidos anteriores ficam em Meus Pedidos. Se você acabou de pedir e ele não aparece, confira se entrou com a mesma conta." };
  const shown = active.slice(0, 3);
  const lines: string[] = [];
  for (const order of shown) {
    const pickup = order.tipoEntrega === "pickup";
    const code = String(order.id ?? "").slice(-8).toUpperCase();
    const when = normalizarStatus(order.status) === "Agendado" ? scheduledLabel(order) : "";
    const title = statusTitle(order.status, pickup);
    const head = `${shown.length > 1 && code ? `Pedido ${code}: ` : ""}${title}${when ? ` para ${when}` : ""}${pickup && !/retirada/i.test(title) ? " · retirada" : ""}.`;
    // O que o Entregas registrou vale mais que a etapa comercial, e é a mesma leitura da tela de pedidos.
    const track = pickup || question.kind === "payment" ? null : deliveryTrackingPresentation(order);
    if (track?.visible) {
      const prefix = shown.length > 1 && code ? `Pedido ${code}: ` : "";
      // Ocorrência aberta: sem repetir a etapa comercial, que diria o contrário.
      const lead = track.tone === "issue" || track.tone === "done" ? prefix : `${head} `;
      lines.push(`${lead}${track.tone === "issue" ? "" : `${track.title.replace(/ ✓$/, "")}. `}${[track.description, track.detail].filter(Boolean).join(" ")}`);
      continue;
    }
    const next = nextCustomerMessage(order.status, pickup);
    lines.push(question.kind === "payment" ? `${head} ${baoOrderPaymentLine(order)}` : `${head} ${stage(order.status, pickup)}${next ? " " + next : ""}`);
  }
  if (active.length > shown.length) lines.push(`Há mais ${active.length - shown.length} em andamento em Meus Pedidos.`);
  if (question.asksEta && !active.some((order) => normalizarStatus(order.status) === "Agendado")) lines.push("Previsão de chegada: o site ainda não tem um horário confirmado para informar. Quando houver, aparece no pedido.");
  return { state: "found", showOrders: true, lines, card: baoOrderCard(active[0]), title: question.kind === "payment" ? "Pagamento do seu pedido" : active.length > 1 ? "Seus pedidos em andamento" : "Seu pedido", text: "Conforme o que consta agora na sua conta." };
}
