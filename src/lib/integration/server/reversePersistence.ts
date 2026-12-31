import "server-only";
import { campaignStamp } from "@/lib/integration/server/campaignStamp";
import { Timestamp, type DocumentReference } from "firebase-admin/firestore";
import { adminDb } from "./admin";
import { integrationEventFingerprint, assertIntegrationReceipt } from "./receiptIntegrity";
import { buildOutboxRecord, type IntegrationEventEnvelope } from "../contracts";
import { buildOrderUpdatedEvent } from "../orderEvents";
import { integrationEventId } from "../idempotency";
import { createHash } from "node:crypto";
import { projectOrderById } from "@/lib/analytics/server/projector";
import { drainMessagingIntentFastLane } from "./messagingFastLane";
import { drainIntegrationOutboxEvent } from "./relay";
import { TRACKING_POSITION_REVISION,trackingPositionOccurredAt,trackingPositionEventId,type TrackingPositionState } from "../trackingPositionRevision";

type ReverseEventType =
  | "delivery.assigned"
  | "delivery.out_for_delivery"
  | "delivery.position_changed"
  | "delivery.next_stop"
  | "delivery.pickup_ready"
  | "delivery.kitchen_preparing"
  | "delivery.kitchen_ready"
  | "delivery.preparation_review_acknowledged"
  | "delivery.completed"
  | "delivery.failed"
  | "route.started"
  | "route.reordered"
  | "route.completed";

type ReversePayload = {
  externalOrderId: string;
  externalOrderSource: "dfl_site";
  deliveryId: string;
  routeId?: string | null;
  routeName?: string | null;
  motoboyId?: string | null;
  motoboyName?: string | null;
  stopGroupId?: string | null;
  stopPosition?: number | null;
  stopsAhead?: number | null;
  totalStops?: number | null;
  nextStop?: boolean;
  previousStopCompleted?: boolean;
  completedAt?: string | null;
  operationalCompletionSource?: "dfl_site" | "dfl_entregas" | null;
  preparationStartedAt?: string | null;
  preparationReadyAt?: string | null;
  failedReason?: string | null;
  /** Retentativa (opcional): id da tentativa frustrada, em delivery.failed. */
  attemptId?: string | null;
  /** Retentativa (opcional): tentativa superada, na saída que retoma a entrega. */
  afterAttemptId?: string | null;
  /** Retentativa (opcional): o Entregas declara que aceita o pedido do cliente por esta falha. */
  redeliveryRequest?: string | null;
  recoveryReplay?: boolean;
  commercialRevisionRef?: {revision:number;eventId:string};
  acknowledgedAt?:string;
  trackingPositionRevision?: string;
  trackingPositionState?: TrackingPositionState;
};

export type ReverseIntegrationEvent = IntegrationEventEnvelope<ReversePayload> & {
  event_type: ReverseEventType;
};

const SUPPORTED = new Set<ReverseEventType>([
  "delivery.assigned",
  "delivery.out_for_delivery",
  "delivery.position_changed",
  "delivery.next_stop",
  "delivery.pickup_ready",
  "delivery.kitchen_preparing",
  "delivery.kitchen_ready",
  "delivery.preparation_review_acknowledged",
  "delivery.completed",
  "delivery.failed",
  "route.started",
  "route.reordered",
  "route.completed",
]);

function nonEmpty(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function optionalCount(value: unknown) {
  return value == null || (Number.isInteger(value) && Number(value) >= 0);
}

type CommercialStatus = "Agendado" | "Pendente" | "Em Produção" | "Pronto" | "Saiu para Entrega" | "Finalizado" | "Cancelado";
function projectionDecision(
  before: CommercialStatus,
  target: CommercialStatus | null,
  pickup: boolean,
  isKitchenStage = false,
  kitchenHasPreparationEvidence = false,
) {
  if (
    !target ||
    before === "Cancelado" ||
    before === "Finalizado" ||
    target === before
  ) {
    return { apply: false, deferred: false, reason: "not_applicable" as const };
  }

  // R82: preparo e pronto do Entregas sao provas EXPLICITAS de cozinha,
  // jamais inferidas pela alocacao/inicio da rota. Status sempre avanca.
  if (isKitchenStage) {
    if (pickup && target !== "Em Produção") return {apply:false,deferred:false,reason:"kitchen_pickup_uses_existing_ready_flow" as const};
    if (target === "Em Produção" && (before === "Pendente" || before === "Agendado"))
      return {apply:true,deferred:false,reason:"kitchen_preparing" as const};
    if (target === "Pronto" && (before === "Em Produção" ||
        (kitchenHasPreparationEvidence && (before === "Pendente" || before === "Agendado"))))
      return {apply:true,deferred:false,reason:"kitchen_ready" as const};
    return {apply:false,deferred:false,reason:"kitchen_already_advanced_or_missing_evidence" as const};
  }

  // V85: retirada não percorre a etapa "Saiu para Entrega".
  // A baixa operacional pode encerrar o pedido diretamente, sem gerar
  // etapas comerciais intermediárias ou mensagens de "Pronto" retroativas.
  if (pickup) {
    if (target === "Pronto" && (before === "Pendente" || before === "Agendado" || before === "Em Produção")) {
      return { apply: true, deferred: false, reason: "pickup_ready" as const };
    }
    if (target === "Finalizado") {
      return { apply: true, deferred: false, reason: "pickup_completed" as const };
    }
    return { apply: false, deferred: false, reason: "pickup_ignores_delivery_tracking" as const };
  }

  // Os valores recebidos aqui já foram convertidos para CommercialStatus.
  // A projeção reversa é propositalmente mais restrita que a máquina manual:
  // logística só pode avançar as duas fronteiras que ela realmente comprova.
  if (target === "Saiu para Entrega") {
    if (before === "Pronto") return { apply:true, deferred:false, reason:"ready_to_dispatch" as const };
    if (before === "Agendado" || before === "Pendente" || before === "Em Produção")
      return { apply:true, deferred:false, reason:"delivery_dispatch_catch_up" as const };
  }

  if (before === "Saiu para Entrega" && target === "Finalizado") {
    return { apply: true, deferred: false, reason: "delivery_completed" as const };
  }

  // V30:
  // delivery.completed é prova logística terminal. Se o Admin comercial
  // ficou para trás (Pendente/Em Produção/Pronto/Saiu), fazemos catch-up
  // atômico até Finalizado. As etapas intermediárias entram apenas no
  // histórico; NÃO criam eventos/mensagens comerciais retroativas.
  if (
    target === "Finalizado" &&
    (
      before === "Agendado" ||
      before === "Pendente" ||
      before === "Em Produção" ||
      before === "Pronto"
    )
  ) {
    return {
      apply: true,
      deferred: false,
      reason: "delivery_completed_catch_up" as const,
    };
  }

  return { apply: false, deferred: true, reason: "commercial_step_pending" as const };
}
function commercialStatus(value: unknown): CommercialStatus {
  if (typeof value !== "string" || !value.trim()) return "Pendente";

  // Mesma regra semântica usada pelo cliente, inclusive remoção correta
  // dos diacríticos de "Produção". Mantida local ao módulo server-only
  // para não puxar dependências client/Firebase para o runtime Admin.
  const normalized = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

  if (normalized.includes("agend")) return "Agendado";
  if (normalized.includes("pendente")) return "Pendente";
  if (normalized.includes("producao")) return "Em Produção";
  if (normalized.includes("pronto")) return "Pronto";
  if (normalized.includes("saiu") || normalized.includes("entrega")) return "Saiu para Entrega";
  if (normalized.includes("final") || normalized.includes("conclu") || normalized.includes("entregue")) return "Finalizado";
  if (normalized.includes("cancel")) return "Cancelado";
  return "Pendente";
}
function projectedStatus(type: ReverseEventType): CommercialStatus | null {
  // Autoridade comercial x logística:
  // alocação, reordenação, posição, próxima parada e início da rota
  // atualizam tracking, mas NÃO significam que este pedido saiu para entrega.
  // Somente o evento explícito da própria entrega cruza essa fronteira.
  if (type === "delivery.out_for_delivery") return "Saiu para Entrega";
  if (type === "delivery.pickup_ready") return "Pronto";
  if (type === "delivery.kitchen_preparing") return "Em Produção";
  if (type === "delivery.kitchen_ready") return "Pronto";
  if (type === "delivery.completed") return "Finalizado";
  return null;
}
function rewardCode(userId:string,milestone:number){return `DFL${userId.replace(/[^a-z0-9]/gi,"").slice(0,5).toUpperCase()}${String(milestone).padStart(2,"0")}`;}
function positive(value:unknown,fallback:number,min=0){const n=Number(value);return Number.isFinite(n)&&n>=min?n:fallback;}

export function assertReverseIntegrationEvent(
  event: IntegrationEventEnvelope,
): asserts event is ReverseIntegrationEvent {
  if (event.source_system !== "dfl_entregas") throw new Error("source_system reverso inválido.");
  if (!SUPPORTED.has(event.event_type as ReverseEventType)) throw new Error(`event_type reverso não suportado: ${event.event_type}`);
  if (!event.payload || typeof event.payload !== "object") throw new Error("Payload reverso ausente.");

  const p = event.payload as Record<string, unknown>;
  if (!nonEmpty(p.externalOrderId)) throw new Error("externalOrderId ausente.");
  if (p.externalOrderSource !== "dfl_site") throw new Error("externalOrderSource inválido.");
  if (!nonEmpty(p.deliveryId)) throw new Error("deliveryId ausente.");
  if(p.trackingPositionRevision!==undefined||p.trackingPositionState!==undefined){
    const revision=p.trackingPositionRevision,state=p.trackingPositionState;
    if(typeof revision!=="string"||!TRACKING_POSITION_REVISION.test(revision)||
      !["unassigned","assigned","active","closed"].includes(String(state))||
      event.event_type!=="delivery.position_changed"||event.entity_type!=="delivery"||
      event.entity_id!==p.deliveryId||event.correlation_id!==p.externalOrderId||
      event.event_id!==trackingPositionEventId(String(p.deliveryId),revision)||
      event.occurred_at!==trackingPositionOccurredAt(revision)||
      (state==="unassigned"?p.routeId!==null:!nonEmpty(p.routeId))||
      (state==="active"?
        (!Number.isSafeInteger(p.stopPosition)||Number(p.stopPosition)<=0||
         !Number.isSafeInteger(p.totalStops)||Number(p.totalStops)<Number(p.stopPosition)||
         !Number.isSafeInteger(p.stopsAhead)||Number(p.stopsAhead)<0||Number(p.stopsAhead)>=Number(p.totalStops)||
         p.nextStop!==(p.stopsAhead===0)):
        (p.stopPosition!==null||p.stopsAhead!==null||p.totalStops!==null||p.nextStop!==false)))
      throw Error("TRACKING_POSITION_CONTRACT_INVALID");
  }
  // A etapa deve coincidir exatamente com a data gravada pelo Entregas.
  if (event.event_type === "delivery.kitchen_preparing" || event.event_type === "delivery.kitchen_ready") {
    const proof = event.event_type === "delivery.kitchen_preparing" ? p.preparationStartedAt : p.preparationReadyAt;
    if (typeof proof !== "string" || !Number.isFinite(Date.parse(proof)) || proof !== event.occurred_at)
      throw new Error("Etapa de cozinha sem prova persistida compativel.");
    if (event.event_type === "delivery.kitchen_ready" && p.preparationStartedAt != null &&
        (typeof p.preparationStartedAt !== "string" || !Number.isFinite(Date.parse(p.preparationStartedAt)) ||
        Date.parse(p.preparationStartedAt) > Date.parse(proof)))
      throw new Error("Ordem temporal da cozinha invalida.");
  }
  if(event.event_type==="delivery.preparation_review_acknowledged"){
    const ref=p.commercialRevisionRef as Record<string,unknown>|undefined;
    if(!ref||typeof ref!=="object"||!Number.isSafeInteger(ref.revision)||Number(ref.revision)<1||
      typeof ref.eventId!=="string"||!ref.eventId.startsWith("evt-v1__order.updated__"+encodeURIComponent(p.externalOrderId)+"__commercial-")||
      event.causation_id!==ref.eventId||event.entity_type!=="delivery"||event.entity_id!==p.deliveryId||
      p.deliveryId!=="site-order-v1__"+encodeURIComponent(p.externalOrderId.trim())||event.correlation_id!==p.externalOrderId||
      event.event_id!==integrationEventId({event_type:event.event_type,entity_id:p.deliveryId,occurrence_id:"revision-"+ref.revision})||
      p.acknowledgedAt!==event.occurred_at||!Number.isFinite(Date.parse(event.occurred_at)))throw Error("REVISION_ACK_INVALID");
  }
  if (!optionalCount(p.stopPosition) || !optionalCount(p.stopsAhead) || !optionalCount(p.totalStops)) {
    throw new Error("Contadores de parada inválidos.");
  }
}

function physicalCompletionMatches(event: ReverseIntegrationEvent,order: Record<string,unknown>,incomingTime:number) {
  const p=event.payload;
  const failedAt = typeof order.deliveryFailedAt === "string" ? Date.parse(order.deliveryFailedAt) : NaN;
  const staleAfterReturn = Number.isFinite(failedAt) && incomingTime <= failedAt;
  const failedAttemptId = nonEmpty(order.deliveryFailedAttemptId) ? String(order.deliveryFailedAttemptId).trim() : "";
  const attemptMatches = !failedAttemptId || (nonEmpty(p.afterAttemptId) && String(p.afterAttemptId).trim() === failedAttemptId);
  return event.event_type === "delivery.completed" &&
    !staleAfterReturn &&
    attemptMatches &&
    event.entity_id === p.deliveryId && (!nonEmpty(order.deliveryId) || order.deliveryId === p.deliveryId) &&
    p.operationalCompletionSource !== "dfl_site" && nonEmpty(p.completedAt) &&
    Date.parse(p.completedAt) === incomingTime && incomingTime <= Date.now()+30_000;
}
function confirmedTerminal(event:ReverseIntegrationEvent,order:Record<string,unknown>) {
  return physicalCompletionMatches(event,order,Date.parse(event.occurred_at)) &&
    commercialStatus(order.status)==="Finalizado" && order.deliveryOperationalCompleted===true &&
    nonEmpty(order.deliveryOperationalCompletedAt) &&
    Date.parse(order.deliveryOperationalCompletedAt)===Date.parse(event.occurred_at);
}
function eventClock(event: ReverseIntegrationEvent) {
  const time = Date.parse(event.occurred_at);
  if (!Number.isFinite(time)) throw new Error("occurred_at reverso inválido.");
  return { iso: new Date(time).toISOString(), time };
}

export async function consumeDflEntregasEvent(event: ReverseIntegrationEvent) {
  if(event.event_type==="delivery.preparation_review_acknowledged"||event.payload.trackingPositionRevision!==undefined||event.payload.trackingPositionState!==undefined)assertReverseIntegrationEvent(event);
  const fingerprint=integrationEventFingerprint(event);
  const inboxRef = adminDb.collection("integration_inbox").doc(encodeURIComponent(event.event_id));
  const orderRef = adminDb.collection("Pedidos").doc(event.payload.externalOrderId);
  const now = new Date().toISOString();
  let loyaltySeed:{userId:string;total:number;completed:number;cancelled:number}|null=null;
  if(event.event_type==="delivery.completed"){
    const preview=await orderRef.get(),previewOrder=preview.data()||{},userId=String(previewOrder.userId??"").trim();
    if(userId && !["Finalizado","Cancelado"].includes(commercialStatus(previewOrder.status))){
      const summary=await adminDb.doc(`Usuarios/${userId}/Loyalty/state`).get(),known=summary.data()||{};
      if(known.initialized===true){
        loyaltySeed={userId,total:Math.max(0,Number(known.totalOrders)||0),completed:Math.max(0,Number(known.completedOrders)||0),cancelled:Math.max(0,Number(known.cancelledOrders)||0)};
      }else{
        const orders=adminDb.collection("Pedidos").where("userId","==",userId);
        const[total,completed,cancelled]=await Promise.all([orders.count().get(),orders.where("status","in",["Finalizado","Entregue"]).count().get(),orders.where("status","==","Cancelado").count().get()]);
        loyaltySeed={userId,total:total.data().count,completed:completed.data().count,cancelled:cancelled.data().count};
      }
    }
  }

  const result = await adminDb.runTransaction(async (tx) => {
    const [inboxSnap, orderSnap] = await Promise.all([tx.get(inboxRef), tx.get(orderRef)]);

    if (inboxSnap.exists) {
      assertIntegrationReceipt(event,inboxSnap.data(),"order",event.payload.externalOrderId,fingerprint);
      if(!orderSnap.exists||orderSnap.data()?.sourceSystem!=="dfl_site")throw Error("INTEGRATION_EVENT_CONFLICT");
      return { already_processed: true, orderId: event.payload.externalOrderId, applied: false, stale_ignored: false,
        terminal_confirmed: orderSnap.exists && confirmedTerminal(event,orderSnap.data()||{}) };
    }
    if (!orderSnap.exists) throw new Error("Pedido do Site não encontrado para evento reverso.");

    const order = orderSnap.data() || {};
    if (String(order.sourceSystem || "") !== "dfl_site") throw new Error("Pedido não pertence ao contrato dfl_site.");

    // Kitchen ACK is not a tracking, payment or commercial status event.
    // Only the exact current commercial revision can be acknowledged.
    if(event.event_type==="delivery.preparation_review_acknowledged"){
      const p=event.payload,ref=p.commercialRevisionRef!;
      const current=Number(order.commercialRevision??0);
      if(ref.revision>current)throw Error("REVISION_ACK_NOT_YET_KNOWN");
      if(ref.revision===current&&order.commercialRevisionEventId!==ref.eventId)throw Error("INTEGRATION_EVENT_CONFLICT");
      const applied=ref.revision===current&&commercialStatus(order.status)!=="Cancelado"&&
        (!nonEmpty(order.deliveryId)||order.deliveryId===p.deliveryId);
      if(applied){
        const revisedAt=typeof order.commercialRevisedAt?.toMillis==="function"?order.commercialRevisedAt.toMillis():Date.parse(String(order.commercialRevisedAt??""));
        if(!Number.isFinite(revisedAt)||Date.parse(event.occurred_at)<revisedAt||Date.parse(event.occurred_at)>Date.now()+30_000)throw Error("REVISION_ACK_INVALID");
        tx.update(orderRef,{commercialRevisionAcknowledgement:{revision:ref.revision,eventId:ref.eventId,
          receiptId:event.event_id,deliveryId:p.deliveryId,acknowledgedAt:p.acknowledgedAt}});
      }
      tx.set(inboxRef,{event_id:event.event_id,event_type:event.event_type,source_system:event.source_system,
        entity_type:event.entity_type,entity_id:event.entity_id,schema_version:event.schema_version,event_fingerprint_v1:fingerprint,
        received_at:now,processed_at:now,status:"processed",local_entity_type:"order",local_entity_id:p.externalOrderId,
        processing_outcome:applied?"applied":"ignored_stale",updated_at:now});
      return {already_processed:false,orderId:p.externalOrderId,applied,stale_ignored:!applied,terminal_confirmed:false,
        messaging_intent_doc_id:null,mirror_event_id:null,commercial_status_changed:false};
    }

    // Independent, exact Firestore observation clock for geometry only.
    // Commercial stage, kitchen, payment and physical terminal proofs retain
    // their existing authorities. Never create a notification from this snapshot.
    const positionRevision=event.payload.trackingPositionRevision;
    if(positionRevision!==undefined){
      const p=event.payload,state=p.trackingPositionState!;
      const known=order.deliveryTrackingPositionRevision;
      if(known!=null&&(typeof known!=="string"||!TRACKING_POSITION_REVISION.test(known)))throw Error("TRACKING_POSITION_CHECKPOINT_CONFLICT");
      const status=commercialStatus(order.status);
      const eligible=(!nonEmpty(order.deliveryId)||order.deliveryId===p.deliveryId)&&
        order.tipoEntrega!=="pickup"&&status!=="Finalizado"&&status!=="Cancelado"&&
        order.deliveryOperationalCompleted!==true&&!nonEmpty(order.deliveryOperationalCompletedAt)&&
        order.deliveryTrackingEvent!=="delivery.completed"&&order.deliveryTrackingEvent!=="delivery.failed"&&
        Date.parse(event.occurred_at)<=Date.now()+30_000;
      const applied=eligible&&(!known||positionRevision>known);
      if(applied)tx.update(orderRef,{
        deliveryTrackingPositionRevision:positionRevision,deliveryTrackingPositionState:state,
        deliveryTrackingPositionEventId:event.event_id,deliveryTrackingUpdatedAt:now,
        deliveryTrackingEvent:state==="active"?"delivery.position_changed":state==="closed"?"route.completed":"delivery.assigned",
        deliveryId:p.deliveryId,deliveryRouteId:p.routeId??null,deliveryRouteName:p.routeName??null,
        deliveryMotoboyId:p.motoboyId??null,deliveryMotoboyName:p.motoboyName??null,
        deliveryStopGroupId:p.stopGroupId??null,deliveryStopPosition:p.stopPosition??null,
        deliveryStopsAhead:p.stopsAhead??null,deliveryTotalStops:p.totalStops??null,deliveryIsNextStop:p.nextStop===true,
      });
      tx.set(inboxRef,{
        event_id:event.event_id,event_type:event.event_type,source_system:event.source_system,
        entity_type:event.entity_type,entity_id:event.entity_id,schema_version:event.schema_version,
        event_fingerprint_v1:fingerprint,received_at:now,processed_at:now,status:"processed",
        local_entity_type:"order",local_entity_id:p.externalOrderId,updated_at:now,
        processing_outcome:applied?"applied":"ignored_stale",tracking_position_revision:positionRevision,
      });
      return {already_processed:false,orderId:p.externalOrderId,applied,stale_ignored:!applied,terminal_confirmed:false,
        messaging_intent_doc_id:null,mirror_event_id:null,commercial_status_changed:false};
    }

    const incoming = eventClock(event);
    const currentIso =
      typeof order.deliveryTrackingLastEventAt === "string"
        ? order.deliveryTrackingLastEventAt
        : "";
    const currentTime = currentIso ? Date.parse(currentIso) : Number.NaN;
    const currentEventId =
      typeof order.deliveryTrackingLastEventId === "string"
        ? order.deliveryTrackingLastEventId
        : "";

    const winsByClock =
      !Number.isFinite(currentTime) ||
      incoming.time > currentTime ||
      (incoming.time === currentTime && event.event_id.localeCompare(currentEventId) > 0);

    // Conclusão logística é terminal para o tracking desta entrega.
    // Evento tardio de posição/próxima parada não pode ressuscitá-la.
    const operationalAlreadyCompleted =
      order.deliveryOperationalCompleted === true ||
      nonEmpty(order.deliveryOperationalCompletedAt) ||
      order.deliveryTrackingEvent === "delivery.completed";
    const trackingResurrection =
      operationalAlreadyCompleted && event.event_type !== "delivery.completed";
    const isKitchenStage = event.event_type === "delivery.kitchen_preparing" ||
      event.event_type === "delivery.kitchen_ready";
    // O relogio de rastreamento e o da cozinha sao distintos: um evento de
    // preparo atrasado nao pode apagar a localizacao ou ressuscitar pedido.
    const beforeStatus = commercialStatus(order.status);
    const pickup = order.tipoEntrega === "pickup";
    const p = event.payload;
    // R18: physical terminal proof outranks a later position/route snapshot.
    const sameDelivery = (!nonEmpty(order.deliveryId) || order.deliveryId === p.deliveryId)
      && event.entity_id === p.deliveryId;
    const terminalEvent = event.event_type === "delivery.completed";
    const completionProof = physicalCompletionMatches(event,order,incoming.time);
    const terminalFirst = completionProof && !operationalAlreadyCompleted && beforeStatus !== "Cancelado";
    const terminalMetadataMissing = completionProof && operationalAlreadyCompleted &&
      !nonEmpty(order.deliveryOperationalCompletedAt) && beforeStatus !== "Cancelado";
    const terminalSame = completionProof && operationalAlreadyCompleted &&
      nonEmpty(order.deliveryOperationalCompletedAt) &&
      Date.parse(order.deliveryOperationalCompletedAt) === incoming.time;
    const terminalCatchUp = completionProof && beforeStatus !== "Cancelado" &&
      beforeStatus !== "Finalizado" && (terminalFirst || terminalMetadataMissing || terminalSame);
    const dispatchEvent = event.event_type === "delivery.out_for_delivery";
    // Retentativa: a saída que declara a tentativa superada vale pela identidade,
    // não só pelo relógio nem pela rota antiga (autoridade de posição).
    const failedNow = order.deliveryTrackingEvent === "delivery.failed";
    const resumes = dispatchEvent && nonEmpty(p.afterAttemptId) && p.afterAttemptId !== order.deliveryResumedAttemptId &&
      sameDelivery && !pickup && !trackingResurrection && beforeStatus !== "Cancelado" && beforeStatus !== "Finalizado" &&
      incoming.time <= Date.now()+30_000 &&
      (failedNow ? p.afterAttemptId === order.deliveryFailedAttemptId : winsByClock);
    const hasPositionAuthority=typeof order.deliveryTrackingPositionRevision==="string"&&TRACKING_POSITION_REVISION.test(order.deliveryTrackingPositionRevision);
    const positionRouteMatches=!hasPositionAuthority||order.deliveryRouteId===p.routeId;
    const preservePositionBase=hasPositionAuthority&&!terminalEvent&&event.event_type!=="delivery.failed";
    const dispatchCatchUp = dispatchEvent && sameDelivery && (positionRouteMatches || resumes) &&
      !pickup && !operationalAlreadyCompleted && beforeStatus !== "Cancelado" &&
      beforeStatus !== "Finalizado" && beforeStatus !== "Saiu para Entrega" &&
      (!nonEmpty(order.deliveryRouteId) || order.deliveryRouteId === p.routeId) &&
      (!failedNow || resumes) && incoming.time <= Date.now()+30_000;
    // A position is evidence for this physical delivery, never a substitute for assignment.
    const positionEvent=event.event_type==="delivery.position_changed"||event.event_type==="delivery.next_stop";
    const positionAuthority=!positionEvent||(sameDelivery&&!pickup&&Boolean(p.routeId)&&incoming.time<=Date.now()+30_000&&
      (!hasPositionAuthority||(event.event_type==="delivery.next_stop"&&positionRouteMatches&&order.deliveryIsNextStop===true)));
    // Falha de tentativa já superada não volta a valer.
    const supersededFailure = event.event_type === "delivery.failed" && nonEmpty(p.attemptId) &&
      p.attemptId === order.deliveryResumedAttemptId;
    // Posição, próxima parada e fim de rota não apagam uma ocorrência aberta.
    // Com tentativa identificada, só a retomada (ou a conclusão) sai da falha. Sem identidade na
    // saída (Entregas revertido), uma rota diferente e mais nova ainda libera.
    const legacyNewRoute = dispatchEvent && !nonEmpty(p.afterAttemptId) && p.routeId !== order.deliveryTrackingLastEventRouteId;
    const keepsFailure = failedNow && (positionEvent || event.event_type === "route.completed" ||
      (nonEmpty(order.deliveryFailedAttemptId) && !terminalEvent && event.event_type !== "delivery.failed" && !legacyNewRoute));
    const trackingWins = resumes || (!supersededFailure && !keepsFailure &&
      !isKitchenStage && beforeStatus !== "Cancelado" && positionAuthority &&
      (!hasPositionAuthority||sameDelivery) &&
      (event.event_type!=="delivery.failed"||positionRouteMatches) &&
      (terminalEvent ? (terminalFirst || terminalMetadataMissing) : (winsByClock && !trackingResurrection &&
        (!dispatchEvent || (sameDelivery && !pickup && positionRouteMatches && incoming.time <= Date.now()+30_000)))));
    const preservePosition = preservePositionBase && !resumes;
    const wins = beforeStatus !== "Cancelado" && (isKitchenStage
      ? !operationalAlreadyCompleted
      : trackingWins || terminalCatchUp || dispatchCatchUp);
    const targetStatus = wins ? projectedStatus(event.event_type) : null;
    const prepProof = typeof p.preparationStartedAt === "string" && Number.isFinite(Date.parse(p.preparationStartedAt)) &&
      Date.parse(p.preparationStartedAt) <= incoming.time;
    const projection = projectionDecision(beforeStatus, targetStatus, pickup, isKitchenStage, prepProof);
    const statusChanged = projection.apply;
    const projectionDeferred = Boolean(wins && projection.deferred);

    // Release a scheduled slot exactly once, in the same transaction.
    const slotId = statusChanged && beforeStatus === "Agendado" &&
      typeof order.scheduledFor === "string" && !order.scheduleSlotReleasedAt
      ? order.scheduledFor.replace(/\D/g,"").slice(0,12) : "";
    const scheduleRef = /^\d{12}$/.test(slotId) ? adminDb.collection("schedule_slots").doc(slotId) : null;
    const scheduleSnap = scheduleRef ? await tx.get(scheduleRef) : null;
    let rewardWrite: { ref: DocumentReference; data: Record<string, unknown> } | null = null;
    let loyaltyWrite:{ref:DocumentReference;data:Record<string,unknown>}|null=null;
    if (statusChanged && targetStatus === "Finalizado") {
      const userId=String(order.userId??"").trim();
      if(userId&&loyaltySeed&&loyaltySeed.userId===userId){
        const summaryRef=adminDb.doc(`Usuarios/${userId}/Loyalty/state`),summarySnap=await tx.get(summaryRef),summary=summarySnap.data()||{};
        const base=summary.initialized===true?{total:Math.max(0,Number(summary.totalOrders)||0),completed:Math.max(0,Number(summary.completedOrders)||0),cancelled:Math.max(0,Number(summary.cancelledOrders)||0)}:loyaltySeed;
        const completed=base.completed+1;
        loyaltyWrite={ref:summaryRef,data:{version:2,initialized:true,totalOrders:Math.max(base.total,1),completedOrders:completed,cancelledOrders:base.cancelled,lastOrderId:event.payload.externalOrderId,lastCompletedOrderId:event.payload.externalOrderId,updatedAt:Timestamp.fromMillis(incoming.time)}};
        const configRef=adminDb.collection("RecompensasConfig").doc("loyalty");
        const configSnap=await tx.get(configRef); const cfg=configSnap.exists?(configSnap.data()||{}):{};
        if(configSnap.exists&&cfg.active===true){
          const every=Math.max(1,Math.floor(positive(cfg.everyOrders,5,1)));
          if(completed>0&&completed%every===0){
            const milestone=completed/every; const ref=adminDb.collection("Usuarios").doc(userId).collection("RecompensasRecebidas").doc(`loyalty-${milestone}`);
            const old=await tx.get(ref);
            if(!old.exists){
              const days=Math.max(0,Math.floor(positive(cfg.expiresDays,30,0)));
              rewardWrite={ref,data:{campaignId:"loyalty",code:rewardCode(userId,milestone),title:String(cfg.title??"Fidelidade Da Família"),description:String(cfg.description??"Benefício liberado por pedidos finalizados."),discountType:cfg.discountType==="percent"?"percent":"fixed",discountValue:positive(cfg.discountValue,10,.01),minOrder:positive(cfg.minOrder,0),milestone,completedOrdersAtAward:completed,used:false,usedOrderId:null,usedAt:null,earnedAt:Timestamp.fromMillis(incoming.time),expiresAt:days?Timestamp.fromMillis(Date.now()+days*86400000):null}};
            }
          }
        }
      }
    }

    if (wins && (!isKitchenStage || statusChanged)) {
      const p = event.payload;
      tx.update(orderRef, {
        // Etapa de cozinha nao e evento de posicao da entrega.
        ...(trackingWins ? {
        ...(!preservePosition?{deliveryTrackingEvent:event.event_type}:{}),
        deliveryTrackingLastEventAt: incoming.iso,
        deliveryTrackingLastEventId: event.event_id,
        deliveryTrackingLastEventType: event.event_type,
        ...(["delivery.out_for_delivery","delivery.failed","delivery.completed"].includes(event.event_type) ? {
          deliveryLogisticsHistory: [
            ...(Array.isArray(order.deliveryLogisticsHistory) ? order.deliveryLogisticsHistory.filter((entry: {eventId?: string})=>entry.eventId!==event.event_id) : []),
            {eventId:event.event_id,type:event.event_type,at:incoming.iso,attemptId:p.attemptId??null,afterAttemptId:p.afterAttemptId??null,routeId:p.routeId??null}
          ]
        } : {}),
        deliveryTrackingLastEventRouteId: p.routeId ?? null,
        deliveryTrackingUpdatedAt: now,
        ...(!preservePosition?{
        deliveryId: p.deliveryId,
        deliveryRouteId: p.routeId ?? null,
        deliveryRouteName: p.routeName ?? null,
        deliveryMotoboyId: p.motoboyId ?? null,
        deliveryMotoboyName: p.motoboyName ?? null,
        deliveryStopGroupId: p.stopGroupId ?? null,
        deliveryStopPosition: p.stopPosition ?? null,
        deliveryStopsAhead: p.stopsAhead ?? null,
        deliveryTotalStops: p.totalStops ?? null,
        deliveryIsNextStop: p.nextStop === true,
        }:{}),
        deliveryCompletedAt: p.completedAt ?? null,
        deliveryFailedReason: p.failedReason ?? null,
        ...(event.event_type === "delivery.failed" ? {deliveryFailedAttemptId: p.attemptId ?? null, deliveryRedeliveryContract: p.redeliveryRequest === "redelivery_request_v1" ? p.redeliveryRequest : null} : {}),
        ...(resumes ? {deliveryResumedAttemptId: p.afterAttemptId, deliveryFailedAttemptId: null} : {}),
        deliveryOperationalCompleted: event.event_type === "delivery.completed" ? true : (order.deliveryOperationalCompleted === true),
        deliveryOperationalCompletedAt: event.event_type === "delivery.completed" ? (p.completedAt ?? incoming.iso) : (order.deliveryOperationalCompletedAt ?? null),
        deliveryCommercialProjectionPending: projectionDeferred,
        deliveryCommercialProjectionTarget: projectionDeferred ? targetStatus : null,
        deliveryCommercialProjectionEventId: projectionDeferred ? event.event_id : null,
        deliveryCommercialProjectionEventType: projectionDeferred ? event.event_type : null,
        deliveryCommercialProjectionAt: projectionDeferred ? Timestamp.fromMillis(incoming.time) : null,
        } : {}),
        ...(statusChanged && targetStatus ? {
          deliveryCommercialProjectionPending: false,
          deliveryCommercialProjectionTarget: null,
          deliveryCommercialProjectionEventId: null,
          deliveryCommercialProjectionEventType: null,
          deliveryCommercialProjectionAt: null,
          deliveryCommercialCatchUp: projection.reason === "delivery_completed_catch_up" ||
            projection.reason === "delivery_dispatch_catch_up",
          ...(scheduleRef ? {scheduleSlotReleasedAt:Timestamp.fromMillis(incoming.time),scheduleSlotReleasedBy:"reverse_status_transition"} : {}),
          status: targetStatus,
          statusUpdatedAt: Timestamp.fromMillis(incoming.time),
          statusHistory: [
            ...(Array.isArray(order.statusHistory) ? order.statusHistory : []),
            // Se o Site perdeu o preparo mas o evento "Pronto" contem prova
            // de preparo anterior, recuperar apenas historico SILENCIOSO.
            ...(isKitchenStage && targetStatus === "Pronto" && prepProof &&
              (beforeStatus === "Pendente" || beforeStatus === "Agendado")
              ? [{status:"Em Produção",at:Timestamp.fromMillis(Date.parse(String(p.preparationStartedAt))),
                  source:"dfl_entregas",sourceEventId:event.event_id,silentCatchUp:true}] : []),
            ...((targetStatus === "Finalizado" || targetStatus === "Saiu para Entrega")
              ? (() => {
                  const recovered: CommercialStatus[] = [];

                  if (
                    beforeStatus === "Agendado" ||
                    beforeStatus === "Pendente"
                  ) {
                    recovered.push("Em Produção");
                  }

                  if (
                    beforeStatus === "Agendado" ||
                    beforeStatus === "Pendente" ||
                    beforeStatus === "Em Produção"
                  ) {
                    recovered.push("Pronto");
                  }

                  if (
                    !pickup && targetStatus === "Finalizado" &&
                    beforeStatus !== "Saiu para Entrega" &&
                    beforeStatus !== "Finalizado"
                  ) {
                    recovered.push("Saiu para Entrega");
                  }

                  return recovered.map((status) => {
                    const raw = status === "Em Produção" ? p.preparationStartedAt :
                      status === "Pronto" ? p.preparationReadyAt : null;
                    const at = typeof raw === "string" ? Date.parse(raw) : NaN;
                    const hasProof = Number.isFinite(at) && at <= incoming.time;
                    return {
                      status,
                      // Unknown times are recorded at the proof of catch-up,
                      // not fabricated as earlier kitchen timestamps.
                      at: Timestamp.fromMillis(hasProof ? at : incoming.time),
                      source: "dfl_entregas",
                      sourceEventId: event.event_id,
                      ...(targetStatus === "Finalizado" ? {recoveredFromCompleted: true} : {recoveredFromDispatch:true}),
                      inferredStage: !hasProof,
                      silentCatchUp: true,
                    };
                  });
                })()
              : []),
            {
              status: targetStatus,
              at: Timestamp.fromMillis(incoming.time),
              source: "dfl_entregas",
              sourceEventId: event.event_id,
              ...(targetStatus === "Finalizado"
                ? { logisticsTerminal: true }
                : {}),
            },
          ],
          statusProjectionSource: "dfl_entregas", statusProjectionEventId:event.event_id, statusProjectionEventType:event.event_type, statusProjectionAt:Timestamp.fromMillis(incoming.time),
        } : {}),
      });
      if(scheduleRef) tx.set(scheduleRef,{reserved:Math.max(0,(Number(scheduleSnap?.data()?.reserved)||0)-1),updatedAt:Timestamp.fromMillis(incoming.time)},{merge:true});
      if(rewardWrite) tx.set(rewardWrite.ref, rewardWrite.data);
      if(loyaltyWrite) tx.set(loyaltyWrite.ref,loyaltyWrite.data,{merge:true});
    }

    // Return the authoritative commercial snapshot through the existing outbox.
    // The causal ID marks a transport-only mirror, not a second message intent.
    let mirrorEventId: string | null = null;
    if (statusChanged && targetStatus && (isKitchenStage || event.event_type === "delivery.pickup_ready" ||
        dispatchEvent || terminalEvent)) {
      const occurrenceId = (isKitchenStage || event.event_type === "delivery.pickup_ready" ? "reverse-kitchen-" : "reverse-logistics-") + createHash("sha256").update(event.event_id).digest("hex");
      const mirror = buildOrderUpdatedEvent({
        orderId: event.payload.externalOrderId, order, status: targetStatus,
        occurredAt: incoming.iso, occurrenceId,
      });
      mirrorEventId=mirror.event_id;
      tx.create(adminDb.collection("integration_outbox").doc(encodeURIComponent(mirror.event_id)),
        buildOutboxRecord({...mirror, causation_id:event.event_id},now));
    }

    let messagingIntentDocId:string|null=null;
    if (wins && (isKitchenStage || (terminalEvent ? terminalFirst : trackingWins))) {
      // assigned/position_changed continuam atualizando tracking,
      // mas não criam intent de mensagem: não possuem projeção automática.
      // A primeira parada já nasce como nextStop=true no início da rota.
      // Projetamos uma única mensagem de proximidade em vez de mandar o aviso
      // genérico de saída e depender da conclusão de uma parada anterior.
      const intentType = isKitchenStage && statusChanged
        ? "commercial_message"
        : event.event_type === "delivery.out_for_delivery"
        ? (event.payload.nextStop === true ? "delivery_next_stop" : "delivery_started")
        : event.event_type === "delivery.next_stop" ? "delivery_next_stop"
        : event.event_type === "delivery.pickup_ready" && pickup && statusChanged ? "pickup_ready"
        : event.event_type === "delivery.completed" && pickup && statusChanged && process.env.DFL_BOT_SITE_PICKUP_COMPLETION_ENABLED==="true" ? "pickup_completed"
        : event.event_type === "delivery.completed" && !pickup ? "delivery_completed"
        : event.event_type === "delivery.failed" ? "delivery_failed"
        : null;
      // Transicoes antigas ainda atualizam status, mas nao disparam mensagens
      // retroativas. O worker continua verificando opt-in e status atual.
      if (intentType && event.payload.recoveryReplay !== true &&
          (!(isKitchenStage || intentType === "pickup_ready") || (Date.now() - incoming.time <= 10*60_000 && incoming.time <= Date.now()+30_000))) {
        const intentId = encodeURIComponent(`intent-v1__${event.event_id}`);
        messagingIntentDocId=intentId;
        // CP03: mensagem sazonal da etapa, fixada na criação do aviso.
        const stage = intentType === "delivery_started" || (intentType === "delivery_next_stop" && event.event_type === "delivery.out_for_delivery") ? "delivery.started"
          : intentType === "delivery_completed" ? "delivery.completed"
          : intentType === "pickup_completed" ? "order.pickup_completed"
          : intentType === "pickup_ready" ? "order.ready"
          : intentType === "commercial_message" ? (event.event_type === "delivery.kitchen_preparing" ? "order.production" : "order.ready")
          : "";
        const season = await campaignStamp(stage, {
          nome: String((order.customerSnapshot as Record<string,unknown>|undefined)?.name ?? order.userName ?? ""),
          pedido: String(event.payload.externalOrderId ?? "").slice(-8).toUpperCase(),
        });
        tx.set(adminDb.collection("integration_notification_intents").doc(intentId), {
          intent_id: `intent-v1__${event.event_id}`,
          intent_type: intentType,
          ...(intentType === "pickup_completed" ? { messaging_event_type: "order.pickup_completed", messaging_source: "site" } : {}),
          ...(intentType === "pickup_ready" ? { messaging_event_type: "order.ready", messaging_source: "site" } : {}),
          ...(intentType === "commercial_message" ? {
            messaging_event_type: event.event_type === "delivery.kitchen_preparing" ? "order.production" : "order.ready",
            messaging_source: "site",
          } : {}),
          source_event_id: event.event_id,
          source_event_type: event.event_type,
          source_event_occurred_at: event.occurred_at,
          customer_phone: String((order.customerSnapshot as Record<string,unknown>|undefined)?.phoneE164 || (order.customerSnapshot as Record<string,unknown>|undefined)?.phone || order.userPhone || '').trim() || null,
          ...season,
          order_id: event.payload.externalOrderId,
          delivery_id: event.payload.deliveryId,
          stops_ahead: event.payload.stopsAhead ?? null,
          // Snapshot do evento autoritativo, nunca da posição atual no retry.
          planned_stop: event.payload.stopPosition ?? null,
          total_stops: event.payload.totalStops ?? null,
          is_next_stop: event.payload.nextStop === true,
          previous_stop_completed: event.payload.previousStopCompleted === true,
          status: "pending",
          messaging_eligible: true,
          schema_version: 1,
          created_at: now,
          updated_at: now,
        });
      }
    }

    tx.set(inboxRef, {
      event_id: event.event_id,
      event_type: event.event_type,
      source_system: event.source_system,
      entity_type: event.entity_type,
      entity_id: event.entity_id,
      schema_version: event.schema_version,
      event_fingerprint_v1:fingerprint,
      received_at: now,
      processed_at: now,
      status: "processed",
      local_entity_type: "order",
      local_entity_id: event.payload.externalOrderId,
      processing_outcome: wins ? "applied" : (trackingResurrection ? "ignored_after_delivery_completed" : "ignored_stale"),
      incoming_event_at: incoming.iso,
      commercial_status_before: beforeStatus,
      commercial_status_after: statusChanged ? targetStatus : beforeStatus,
      commercial_status_changed: statusChanged,
      commercial_projection_deferred: projectionDeferred,
      commercial_projection_target: projectionDeferred ? targetStatus : null,
      commercial_projection_decision: projection.reason,
      commercial_projection_pickup: pickup,
      reward_awarded: Boolean(rewardWrite),
      ...(currentIso ? { previous_event_at: currentIso } : {}),
      ...(currentEventId ? { previous_event_id: currentEventId } : {}),
      updated_at: now,
    });

    return {
      already_processed: false,
      terminal_confirmed: completionProof && beforeStatus!=="Cancelado" &&
        (terminalFirst || terminalMetadataMissing || terminalSame) &&
        (statusChanged ? targetStatus : beforeStatus)==="Finalizado",
      orderId: event.payload.externalOrderId,
      applied: wins,
      stale_ignored: !wins,
      commercial_status_changed: statusChanged,
      commercial_status: statusChanged ? targetStatus : beforeStatus,
      commercial_projection_deferred: projectionDeferred,
      commercial_projection_target: projectionDeferred ? targetStatus : null,
      commercial_projection_decision: projection.reason,
      reward_awarded: Boolean(rewardWrite),
      messaging_intent_doc_id: messagingIntentDocId,
      mirror_event_id: mirrorEventId,
    };
  });
  // Directed mirror relay in parallel with the existing effects; its durable
  // outbox remains pending on failure and never changes the committed stage.
  const mirrorLane = !result.already_processed && result.mirror_event_id
    ? drainIntegrationOutboxEvent(result.mirror_event_id).catch(() => undefined)
    : Promise.resolve();
  try {
  if (!result.already_processed && result.applied && event.event_type!=="delivery.preparation_review_acknowledged" && event.payload.trackingPositionRevision===undefined) {
    await projectOrderById(event.payload.externalOrderId, event.event_id);
  }
  if (!result.already_processed && result.messaging_intent_doc_id) {
    const fastLane=await drainMessagingIntentFastLane(result.messaging_intent_doc_id);
    if(fastLane.attempted&&!fastLane.queued) console.warn("[integration/reverse] fast-lane falhou; fallback preservado",{eventId:event.event_id,reason:fastLane.reason});
  }
  } finally { await mirrorLane; }
  return result;
}
