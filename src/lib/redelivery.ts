/** Nova tentativa de entrega (D01/D02): o cliente pede, a loja decide, cobrança só com aceite. Regras puras.
 * Só existe quando o Entregas declara `redelivery_request_v1` na falha; nada muda no endereço, no total nem no pagamento. */
export const REDELIVERY_CONTRACT = "redelivery_request_v1";
/** Novas solicitações de retentativa ficam bloqueadas até habilitação explícita no servidor. */
export const redeliveryRequestsEnabled = (env: Record<string, string | undefined> = typeof process !== "undefined" ? process.env : {}) =>
  env.DFL_SITE_TRACKING_REDELIVERY_ENABLED === "1";

export type Redelivery = {
  attemptId: string; version: number; status: "requested" | "confirmed" | "declined" | "refused";
  feeCents: number | null; feeState: "none" | "proposed" | "accepted" | "paid";
  requestedAt: string; decidedAt?: string | null;
  /** A loja confirmou que o ponto enviado nesta versão é o destino em uso. Ausente = não confirmado. */
  locationConfirmedAt?: string | null; acceptedAt?: string | null; paidAt?: string | null;
  note?: string; reference?: string; location?: { lat: number; lng: number };
  /** Campos que o cliente apagou nesta tentativa e não voltou a preencher. */
  cleared?: RedeliveryField[];
};
export type RedeliveryField = "note" | "reference" | "location";
export type RedeliveryState = "offer" | "waiting" | "confirmed" | "fee_pending" | "fee_accepted" | "fee_paid" | "declined" | "refused";
/** `sent`: o que o cliente já informou e ainda pode ajustar (só enquanto pode completar o recado). */
export type RedeliveryView = { state: RedeliveryState; version: number; feeCents: number | null; sent?: { note: string; reference: string; located: boolean }; locationConfirmed?: true };

type Order = Record<string, unknown>;
const text = (value: unknown, max: number) => typeof value === "string" ? value.replace(/[<>\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";
const attempt = (order: Order) => text(order.deliveryFailedAttemptId, 160);

export function currentRedelivery(order: Order): Redelivery | null {
  const value = order.redelivery as Redelivery | undefined;
  return value && typeof value === "object" && value.attemptId === attempt(order) && attempt(order) ? value : null;
}

/** O que o cliente pode ver e fazer agora; null = nada (sem falha, sem capacidade ou pedido encerrado). */
export function redeliveryView(order: Order): RedeliveryView | null {
  if (order.deliveryTrackingEvent !== "delivery.failed" || order.deliveryRedeliveryContract !== REDELIVERY_CONTRACT || !attempt(order)) return null;
  if (/cancel|finaliz/i.test(text(order.status, 40))) return null;
  const current = currentRedelivery(order);
  if (!current) return { state: "offer", version: 0, feeCents: null };
  const state: RedeliveryState = current.status === "requested" ? "waiting" : current.status === "declined" ? "declined" : current.status === "refused" ? "refused"
    : current.feeState === "proposed" ? "fee_pending" : current.feeState === "accepted" ? "fee_accepted" : current.feeState === "paid" ? "fee_paid" : "confirmed";
  const editable = (state === "waiting" || state === "declined") && (current.note || current.reference || current.location);
  const located = current.status === "confirmed" && Boolean(current.locationConfirmedAt);
  return { state, version: current.version, feeCents: current.feeCents, ...(located ? { locationConfirmed: true as const } : {}), ...(editable ? { sent: { note: current.note ?? "", reference: current.reference ?? "", located: Boolean(current.location) } } : {}) };
}

export type RedeliveryInput = { note?: unknown; reference?: unknown; location?: unknown };
/** Campo omitido mantém o que já foi informado nesta tentativa; texto vazio (ou localização nula) remove.
 * Repetir o mesmo conteúdo enquanto a loja não responde não cria versão nem novo envio (devolve null). */
export function requestRedelivery(order: Order, input: RedeliveryInput, now: string): Redelivery | null {
  const view = redeliveryView(order);
  // Enquanto a loja não responde, o cliente pode completar o recado; cobrança proposta ou confirmação não são reabertas.
  if (!view || !["offer", "waiting", "declined"].includes(view.state)) throw Error("REDELIVERY_UNAVAILABLE");
  const previous = currentRedelivery(order);
  const note = input.note === undefined ? previous?.note ?? "" : text(input.note, 240);
  const reference = input.reference === undefined ? previous?.reference ?? "" : text(input.reference, 160);
  const place = (input.location === undefined ? previous?.location : input.location) as { lat?: unknown; lng?: unknown } | null | undefined;
  const located = typeof place?.lat === "number" && typeof place?.lng === "number" && Math.abs(place.lat) <= 90 && Math.abs(place.lng) <= 180;
  if ((view.state === "waiting" || view.state === "declined") && previous && note === (previous.note ?? "") && reference === (previous.reference ?? "")
    && (located ? previous.location?.lat === place!.lat && previous.location?.lng === place!.lng : !previous.location)) return null;
  // A remoção acompanha os envios seguintes: um envio perdido no caminho não ressuscita o que foi apagado.
  const has = { note: Boolean(note), reference: Boolean(reference), location: located };
  const cleared = (["note", "reference", "location"] as const).filter((field) => !has[field] && Boolean(previous?.[field] || previous?.cleared?.includes(field)));
  return {
    attemptId: attempt(order), version: (previous?.version ?? 0) + 1, status: "requested", feeCents: null, feeState: "none", requestedAt: now,
    ...(note ? { note } : {}), ...(reference ? { reference } : {}), ...(located ? { location: { lat: place!.lat as number, lng: place!.lng as number } } : {}),
    ...(cleared.length ? { cleared } : {}),
  };
}

/** Contrato com o Entregas: campo ausente mantém; vazio, nulo ou `clear` remove. Só o que o cliente apagou vai vazio:
 * o que ele nunca preencheu fica de fora, para não apagar o que a loja anotou à mão (ligação ou WhatsApp). */
export const redeliveryRequestPayload = (next: Redelivery) => {
  const removed = (field: RedeliveryField) => Boolean(next.cleared?.includes(field));
  return { attemptId: next.attemptId, version: next.version,
    ...(next.note || removed("note") ? { note: next.note ?? "" } : {}),
    ...(next.reference || removed("reference") ? { reference: next.reference ?? "" } : {}),
    ...(next.location || removed("location") ? { location: next.location ?? null } : {}),
    ...(next.cleared?.length ? { clear: next.cleared } : {}) };
};

/** Aceite do valor exato que o cliente viu; qualquer divergência recusa. */
export function acceptRedeliveryFee(order: Order, input: { version?: unknown; feeCents?: unknown }, now: string): Redelivery | null {
  const current = currentRedelivery(order), view = redeliveryView(order);
  if (!current || !view || input.version !== current.version || input.feeCents !== current.feeCents) throw Error("REDELIVERY_CONFLICT");
  if (view.state === "fee_accepted" || view.state === "fee_paid") return null;
  if (view.state !== "fee_pending") throw Error("REDELIVERY_CONFLICT");
  return { ...current, feeState: "accepted", acceptedAt: now };
}

/** Decisão da loja vinda do Entregas. Antiga, de outra tentativa ou repetida não altera nada. */
export function applyRedeliveryDecision(order: Order, payload: Record<string, unknown>, at: string): Redelivery | null {
  const current = currentRedelivery(order);
  if (!current || payload.attemptId !== current.attemptId || payload.version !== current.version) return null;
  const decision = payload.decision;
  if (decision !== "confirmed" && decision !== "adjusted" && decision !== "declined") throw Error("REDELIVERY_DECISION_INVALID");
  const fee = decision === "adjusted" ? payload.feeCents : null;
  if (decision === "adjusted" && (!Number.isInteger(fee) || (fee as number) < 1)) throw Error("REDELIVERY_DECISION_INVALID");
  // Só vale para quem mandou um ponto nesta versão; texto que não é data é ignorado.
  const sentAt = payload.locationConfirmedAt;
  const locationConfirmedAt = decision !== "declined" && current.location && typeof sentAt === "string" && Number.isFinite(Date.parse(sentAt)) ? sentAt : null;
  const onlyLocation = Boolean(locationConfirmedAt && !current.locationConfirmedAt && current.status === "confirmed" && (fee ?? null) === current.feeCents && current.decidedAt && Date.parse(at) >= Date.parse(current.decidedAt));
  if (onlyLocation) return { ...current, locationConfirmedAt };
  if (current.decidedAt && Date.parse(at) <= Date.parse(current.decidedAt)) return null;
  // Valor já aceito pelo cliente não é reaberto pelo reenvio da mesma proposta.
  if (current.feeState === "accepted" && fee === current.feeCents) return null;
  // Taxa já recebida não volta a ser cobrada; só a recusa da loja ainda muda a situação.
  if (current.feeState === "paid" && decision !== "declined") return null;
  return { ...current, status: decision === "declined" ? "declined" : "confirmed", feeCents: (fee as number | null) ?? null, feeState: fee ? "proposed" : "none", decidedAt: at, acceptedAt: null, locationConfirmedAt };
}

/** O Entregas confirma que recebeu a taxa aceita. Vale depois que o pedido volta para a rua ou é entregue;
 * tentativa ou versão antiga e repetição não alteram nada; valor diferente do aceito é recusado. */
export function applyRedeliveryFeeSettlement(order: Order, payload: Record<string, unknown>, at: string): Redelivery | null {
  const current = order.redelivery as Redelivery | undefined;
  if (!current || payload.attemptId !== current.attemptId || payload.version !== current.version) return null;
  if (current.feeState === "paid" && payload.feeCents === current.feeCents) return null;
  if (current.feeState !== "accepted" || payload.feeCents !== current.feeCents) throw Error("REDELIVERY_SETTLEMENT_INVALID");
  return { ...current, feeState: "paid", paidAt: at };
}

/** A taxa da tentativa em curso já foi recebida. */
export function resumedRedeliveryPaid(order: Order): boolean {
  const value = order.redelivery as Redelivery | undefined, resumed = text(order.deliveryResumedAttemptId, 160);
  return Boolean(value && resumed && value.attemptId === resumed && value.feeState === "paid" && value.feeCents);
}

// Recusas que repetir o envio não muda. Outros erros (rede, 5xx, demais 400) continuam na fila.
const REFUSAL = /HTTP (409|400): (REDELIVERY_ATTEMPT_CONFLICT|REDELIVERY_FEE_CONFLICT|REDELIVERY_ALREADY_PRICED|REDELIVERY_REQUEST_DISABLED|INTEGRATION_EVENT_CONFLICT)\b/;
export const isRedeliveryRefusal = (error: string) => REFUSAL.test(error);
/** Só derruba o que foi enviado: outra tentativa, versão mais nova ou já recusado ficam como estão. */
export function refuseRedelivery(order: Order, sent: { attemptId?: unknown; version?: unknown }): Redelivery | null {
  const current = currentRedelivery(order);
  if (!current || sent.attemptId !== current.attemptId || sent.version !== current.version || current.status === "refused") return null;
  return { ...current, status: "refused" };
}

/** Depois que o pedido volta para a rua: taxa aceita (centavos), 0 = confirmada sem cobrança, null = o Site não sabe. */
export function resumedRedeliveryCharge(order: Order): number | null {
  const value = order.redelivery as Redelivery | undefined, resumed = text(order.deliveryResumedAttemptId, 160);
  if (!value || !resumed || value.attemptId !== resumed || value.status !== "confirmed") return null;
  return (value.feeState === "accepted" || value.feeState === "paid") && value.feeCents ? value.feeCents : value.feeState === "none" ? 0 : null;
}

const money = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
/** Linguagem do cliente; nenhuma promessa antes de a loja confirmar. */
export function redeliveryCopy(view: RedeliveryView): { title: string; text: string } {
  switch (view.state) {
    case "offer": return { title: "Quer pedir uma nova tentativa?", text: "A loja confirma se é possível. Seu endereço e seu pagamento não mudam." };
    case "waiting": return { title: "Solicitação recebida", text: "Aguardando confirmação da loja." };
    case "confirmed": return { title: "Nova tentativa confirmada", text: "Sem cobrança extra. Quando sair de novo, aparece aqui." };
    case "fee_pending": return { title: "A loja pode tentar de novo", text: `Essa nova tentativa tem taxa de ${money(view.feeCents ?? 0)}. Ela só sai se você aceitar.` };
    case "fee_accepted": return { title: "Nova tentativa confirmada", text: `Taxa de ${money(view.feeCents ?? 0)} aceita. O valor do pedido não muda.` };
    case "fee_paid": return { title: "Taxa da nova tentativa paga", text: `Recebemos ${money(view.feeCents ?? 0)}. Nada mais a pagar por ela.` };
    case "declined": return { title: "A loja não conseguiu confirmar", text: "Fale com a loja para combinar outra forma." };
    case "refused": return { title: "Não deu para registrar pelo Site", text: "Fale com a loja para combinar a nova tentativa. Nada foi cobrado por aqui." };
  }
}
