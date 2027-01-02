import "server-only";
import { departureRouteContext } from "../departureRouteContext";
import { campaignStamp } from "@/lib/integration/server/campaignStamp";
import { createHash, randomUUID } from "node:crypto";
import type { IntegrationEventEnvelope } from "../contracts";
import { adminDb } from "./admin";
import { r11SiteMessageGate, r85ContactIntentIsStale } from "./messagingR11Policy";
import { isPixOrder, pixMessageAuthority, pixPaid, validPixCopyAt } from "../pixCustomerPolicy";
import { r24MessageStateGuard } from "./r24MessageStateGuard";

export type DflMessagingEventType =
  | "order.created" | "order.production" | "order.ready" | "order.cancelled" | "order.pickup_completed" | "order.payment_confirmed" | "order.pix_copied"
  | "delivery.started" | "delivery.next_stop" | "delivery.position_changed"
  | "delivery.completed" | "delivery.failed"
  | "order.redelivery_requested" | "order.redelivery_fee_accepted" | "delivery.redelivery_decided" | "delivery.redelivery_fee_settled";

type Projection = {
  intent_id: string;
  source_event_id: string;
  source: "site" | "entregas";
  event_type: DflMessagingEventType;
  order_id: string;
  customer_phone: string;
  customer_name: string | null;
  payload: Record<string, unknown>;
};
type ClaimedRaw = { docId: string; data: Record<string, unknown> };

import { isRedeliveryMessageEvent, redeliveryMessageBlock } from "@/lib/redeliveryNotice";
const COLLECTION = "integration_notification_intents";
const BURST_COLLECTION = "integration_notification_bursts";
const COMMERCIAL_BURST_MS = 60 * 1000;
const MAX_MESSAGING_ATTEMPTS = 6;
const LOCK_TTL_MS = 5 * 60 * 1000;
const text = (v: unknown) => String(v ?? "").trim();
const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : {};

function millis(v: unknown): number | null {
  if (typeof v === "string") {
    const n = Date.parse(v);
    return Number.isFinite(n) ? n : null;
  }
  if (v && typeof v === "object" && "toMillis" in v &&
      typeof (v as {toMillis?: unknown}).toMillis === "function") {
    try { return (v as {toMillis:()=>number}).toMillis(); } catch { return null; }
  }
  return null;
}

function stableHash(value: string) {
  return createHash("sha256")
    .update(value)
    .digest("hex")
    .slice(0, 32);
}

function burstEligible(eventType: DflMessagingEventType) {
  return (
    eventType === "order.production" ||
    eventType === "order.ready"
  );
}

function burstRefFor(
  eventType: DflMessagingEventType,
  phone: string,
) {
  const normalizedPhone = phone.replace(/\D/g, "");

  if (!burstEligible(eventType) || !normalizedPhone) return null;

  const key = stableHash(`${normalizedPhone}|${eventType}`);

  return adminDb
    .collection(BURST_COLLECTION)
    .doc(`burst-v1__${key}`);
}

function commercialType(event: IntegrationEventEnvelope): DflMessagingEventType | null {
  if (event.event_type === "order.created") return "order.created";
  if (event.event_type !== "order.updated") return null;
  const payload = obj(event.payload);
  // Troca do momento do Pix repete a etapa atual: não é aviso de etapa.
  if (payload.paymentMomentOnly === true) return null;
  const n = text(payload.status).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (n.includes("producao")) return "order.production";
  if (n === "pronto") return "order.ready";

  // R9: retirada finalizada no balcão NÃO é entrega concluída.
  // A etapa de retirada já utiliza order.ready ("Pronto para retirada").
  // Não converter "retirado" em delivery.completed: esse evento pertence
  // ao Entregas e poderia acionar template/logística incorretos.
  // Um eventual aviso de "retirado" exige template próprio homologado.
  if (n === "finalizado" && text(payload.tipoEntrega) === "pickup") {
    // R24: retirada finalizada nao e conclusao de entrega; sem mensagem logistico-falsa.
    return process.env.DFL_BOT_SITE_PICKUP_COMPLETION_ENABLED==="true"?"order.pickup_completed":null;
  }

  if (n.includes("cancel")) return "order.cancelled";
  return null;
}

export async function ensureCommercialMessagingIntent(event: IntegrationEventEnvelope) {
  // R85: a Site mirror generated from a reverse kitchen stage only transports
  // the authoritative status; reversePersistence already owns the notification.
  if (event.source_system === "dfl_site" && event.event_type === "order.updated" &&
      /__reverse-kitchen-[a-f0-9]{64}$/.test(event.event_id) &&
      /^evt-v1__delivery\.(?:kitchen_preparing|kitchen_ready|pickup_ready)__/.test(event.causation_id || "")) {
    return {created:false, reason:"reverse_kitchen_mirror" as const};
  }
  if (event.source_system === "dfl_site" && event.event_type === "order.updated" &&
      /__reverse-logistics-[a-f0-9]{64}$/.test(event.event_id) &&
      /^evt-v1__delivery\.(?:out_for_delivery|completed)__/.test(event.causation_id || "")) {
    return {created:false, reason:"reverse_logistics_mirror" as const};
  }
  // PIX GOLD: a single commercial notification per order; never a checkout receipt or a stage.
  if(event.event_type==="order.payment_confirmed"&&event.source_system==="dfl_site"){
    if(process.env.DFL_BOT_PIX_CONFIRMATION_V2_ENABLED!=="true")return {created:false,reason:"pix_feature_off" as const};
    const payload=obj(event.payload),orderId=text(payload.orderId);if(!/^[A-Za-z0-9_-]{1,160}$/.test(orderId)||event.entity_id!==orderId)return {created:false,reason:"pix_invalid_identity" as const};
    const ref=adminDb.collection(COLLECTION).doc(encodeURIComponent("intent-pix-confirmed-v1__"+orderId));
    const snap=await adminDb.collection("Pedidos").doc(orderId).get();
    const order=snap.data()||{},at=text(payload.confirmedAt);
    if(!snap.exists||!pixMessageAuthority(order,at))return {created:false,reason:"pix_not_authorized" as const};
    const customer=obj(order.customerSnapshot),phone=text(customer.phoneE164)||text(customer.phone)||text(order.userPhone);
    const now=new Date().toISOString();
    try{
      await ref.create({intent_id:ref.id,intent_type:"commercial_message",source_event_id:event.event_id,source_event_type:event.event_type,source_event_occurred_at:at,messaging_event_type:"order.payment_confirmed",messaging_source:"site",messaging_eligible:true,order_id:orderId,customer_phone:phone||null,customer_name:text(customer.name)||text(order.userName)||null,total:Number(order.total)||0,status:"pending",schema_version:3,created_at:now,updated_at:now});
      return {created:true,intentId:ref.id};
    }catch(error){const code=text((error as {code?:unknown}|null)?.code).toLowerCase();if(code==="6"||code.includes("already")||code.includes("exists"))return {created:false,reason:"exists" as const,intentId:ref.id};throw error;}
  }
  // BM10-B: copying the Pix key is interaction, never a financial confirmation.
  // One reminder per order (the copy event id is already per order); off by default.
  if(event.event_type==="order.pix_key_copied"&&event.source_system==="dfl_site"){
    if(process.env.DFL_BOT_PIX_COPIED_ENABLED!=="true")return {created:false,reason:"pix_copied_feature_off" as const};
    const payload=obj(event.payload),orderId=text(payload.orderId),at=text(payload.copiedAt);
    if(!/^[A-Za-z0-9_-]{1,160}$/.test(orderId)||event.entity_id!==orderId||!validPixCopyAt(at))return {created:false,reason:"pix_copied_invalid_identity" as const};
    const snap=await adminDb.collection("Pedidos").doc(orderId).get();
    const order=snap.data()||{};
    if(!snap.exists||!isPixOrder(order)||pixPaid(order)||order.pixKeyCopiedAt!==at)return {created:false,reason:"pix_copied_not_pending" as const};
    const customer=obj(order.customerSnapshot),phone=text(customer.phoneE164)||text(customer.phone)||text(order.userPhone);
    const ref=adminDb.collection(COLLECTION).doc(encodeURIComponent("intent-pix-copied-v1__"+orderId));
    const now=new Date().toISOString();
    try{
      await ref.create({intent_id:ref.id,intent_type:"commercial_message",source_event_id:event.event_id,source_event_type:event.event_type,source_event_occurred_at:at,messaging_event_type:"order.pix_copied",messaging_source:"site",messaging_eligible:true,order_id:orderId,customer_phone:phone||null,customer_name:text(customer.name)||text(order.userName)||null,total:Number(order.total)||0,status:"pending",schema_version:3,created_at:now,updated_at:now});
      return {created:true,intentId:ref.id};
    }catch(error){const code=text((error as {code?:unknown}|null)?.code).toLowerCase();if(code==="6"||code.includes("already")||code.includes("exists"))return {created:false,reason:"exists" as const,intentId:ref.id};throw error;}
  }
  const eventType = commercialType(event);

  if (!eventType) {
    return {created:false, reason:"not_messaging_event" as const};
  }

  const payload = obj(event.payload);
  const customer = obj(payload.customerSnapshot);
  const orderId = text(payload.orderId) || text(event.entity_id);

  if (!orderId) {
    return {created:false, reason:"missing_order" as const};
  }

  const phone =
    text(customer.phoneE164) ||
    text(customer.phone) ||
    "";

  const ref = adminDb.collection(COLLECTION).doc(
    encodeURIComponent(`intent-msg-v1__${event.event_id}`)
  );

  const season = await campaignStamp(eventType, {nome:text(customer.name), pedido:orderId.slice(-8).toUpperCase()});
  const burstRef = burstRefFor(eventType, phone);
  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();

  /*
   * V30 — monotonicidade da experiência do cliente.
   * Nunca enviamos "Em produção" ou "Pronto" depois de "Entregue".
   * Esta leitura é dirigida pelo evento atual; não existe listener/polling.
   */
  if (
    eventType === "order.production" ||
    eventType === "order.ready"
  ) {
    const currentOrder =
      await adminDb
        .collection("Pedidos")
        .doc(orderId)
        .get();

    const current =
      currentOrder.exists
        ? currentOrder.data() as Record<string, unknown>
        : {};

    const terminalStatus = text(current.status).normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const pickupTerminal = text(current.tipoEntrega) === "pickup" &&
      (terminalStatus === "finalizado" || terminalStatus === "cancelado");
    const deliveryCompleted =
      current.deliveryOperationalCompleted === true ||
      Boolean(text(current.deliveryOperationalCompletedAt)) ||
      text(current.deliveryTrackingEvent) === "delivery.completed";

    // R24: rejeita um estagio obsoleto antes mesmo de enfileirar.
    // Se ainda nao ha snapshot, mantem a recuperacao existente no claim.
    const r24Reason = currentOrder.exists
      ? r24MessageStateGuard(eventType, current, event.event_type)
      : null;
    if (deliveryCompleted || pickupTerminal || r24Reason) {
      try {
        await ref.create({
          intent_id:`intent-msg-v1__${event.event_id}`,
          intent_type:"commercial_message",
          source_event_id:event.event_id,
          source_event_type:event.event_type,
        source_event_occurred_at:event.occurred_at,
          messaging_event_type:eventType,
          messaging_source:"site",
          messaging_eligible:false,
          order_id:orderId,
          customer_phone:phone || null,
          customer_name:text(customer.name)||null,
          total:Number(payload.total)||0,
          status:"suppressed",
          schema_version:3,
          monotonic_protocol:"customer-stage-v1",
          suppressed_reason:deliveryCompleted ? "commercial_stage_after_delivery_completed" : (r24Reason || "r24_pickup_terminal"),
          processed_at:now,
          created_at:now,
          updated_at:now,
        });

        return {
          created:false,
          reason:"obsolete_after_delivery_completed" as const,
          intentId:ref.id,
        };
      } catch (error) {
        const code =
          text(
            (error as {code?:unknown}|null)?.code,
          ).toLowerCase();

        if (
          code === "6" ||
          code.includes("already") ||
          code.includes("exists")
        ) {
          return {
            created:false,
            reason:"exists" as const,
            intentId:ref.id,
          };
        }

        throw error;
      }
    }
  }

  // Recebido, cancelamento e logística mantêm comportamento por pedido.
  if (!burstRef) {
    try {
      await ref.create({
        intent_id:`intent-msg-v1__${event.event_id}`,
        intent_type:"commercial_message",
        source_event_id:event.event_id,
        source_event_type:event.event_type,
        source_event_occurred_at:event.occurred_at,
        messaging_event_type:eventType,
        messaging_source:"site",
        messaging_eligible:true,...season,
        order_id:orderId,
        customer_phone:phone || null,
        customer_name:text(customer.name)||null,
        total:Number(payload.total)||0,
        status:"pending",
        schema_version:2,
        created_at:now,
        updated_at:now,
      });

      return {created:true, intentId:ref.id};
    } catch (error) {
      const code = text((error as {code?:unknown}|null)?.code).toLowerCase();

      if (
        code === "6" ||
        code.includes("already") ||
        code.includes("exists")
      ) {
        return {created:false, reason:"exists" as const, intentId:ref.id};
      }

      throw error;
    }
  }

  /*
   * Dois pedidos do mesmo telefone podem entrar em Produção/Pronto juntos.
   * Cada pedido mantém evento e status próprios, mas só um aviso do estágio
   * é enviado em uma janela de 60 segundos.
   */
  return adminDb.runTransaction(async tx => {
    const intentSnap = await tx.get(ref);

    if (intentSnap.exists) {
      return {created:false, reason:"exists" as const, intentId:ref.id};
    }

    const burstSnap = await tx.get(burstRef);
    const burstData = burstSnap.exists
      ? burstSnap.data() as Record<string, unknown>
      : {};

    const lastNotifiedAt = millis(burstData.last_notified_at);

    const insideWindow =
      lastNotifiedAt !== null &&
      nowMs - lastNotifiedAt >= 0 &&
      nowMs - lastNotifiedAt < COMMERCIAL_BURST_MS;

    if (insideWindow) {
      // Marker determinístico: retry futuro não ressuscita a mensagem.
      tx.set(ref, {
        intent_id:`intent-msg-v1__${event.event_id}`,
        intent_type:"commercial_message",
        source_event_id:event.event_id,
        source_event_type:event.event_type,
        source_event_occurred_at:event.occurred_at,
        messaging_event_type:eventType,
        messaging_source:"site",
        messaging_eligible:false,
        order_id:orderId,
        customer_phone:phone || null,
        customer_name:text(customer.name)||null,
        total:Number(payload.total)||0,
        status:"suppressed",
        schema_version:2,
        burst_protocol:"commercial-burst-v1",
        suppressed_reason:"same_recipient_same_stage_60s",
        processed_at:now,
        created_at:now,
        updated_at:now,
      });

      return {created:false, reason:"burst_coalesced" as const};
    }

    tx.set(
      burstRef,
      {
        protocol:"commercial-burst-v1",
        messaging_event_type:eventType,
        last_event_id:event.event_id,
        last_order_id:orderId,
        last_notified_at:now,
        updated_at:now,
        ...(burstSnap.exists ? {} : {created_at:now}),
      },
      {merge:true},
    );

    tx.set(ref, {
      intent_id:`intent-msg-v1__${event.event_id}`,
      intent_type:"commercial_message",
      source_event_id:event.event_id,
      source_event_type:event.event_type,
        source_event_occurred_at:event.occurred_at,
      messaging_event_type:eventType,
      messaging_source:"site",
      messaging_eligible:true,...season,
      order_id:orderId,
      customer_phone:phone || null,
      customer_name:text(customer.name)||null,
      total:Number(payload.total)||0,
      status:"pending",
      schema_version:2,
      burst_protocol:"commercial-burst-v1",
      created_at:now,
      updated_at:now,
    });

    return {created:true, intentId:ref.id};
  });
}

function reverseType(v: unknown): DflMessagingEventType | null {
  switch (text(v)) {
    case "delivery_started": return "delivery.started";
    case "delivery_next_stop": return "delivery.next_stop";
    // Mudança interna de posição continua sendo persistida para tracking,
    // mas não vira mensagem automática. Isso evita spam a cada reordenação
    // ou conclusão anterior. O aviso especial é exclusivamente next_stop.
    case "delivery_position_changed": return null;
    case "delivery_completed": return "delivery.completed";
    case "delivery_failed": return "delivery.failed";
    default: return null;
  }
}

async function hydrate(docId:string, data:Record<string,unknown>):Promise<Projection|null> {
  if (data.messaging_eligible !== true) return null;
  const source = text(data.messaging_source) === "site" ? "site" : "entregas";
  const eventType =
    (text(data.messaging_event_type) as DflMessagingEventType) || reverseType(data.intent_type);
  if (!eventType) return null;
  const orderId = text(data.order_id);
  if (!orderId) return null;

  let phone = text(data.customer_phone);
  let name = text(data.customer_name) || null;
  let total = Number(data.total) || 0;
  let order: Record<string,unknown> = {};

  // O pedido continua sendo a autoridade comercial. Hidratamos o snapshot
  // completo para a mensagem inicial usar os mesmos dados do checkout.
  const orderSnap = await adminDb.collection("Pedidos").doc(orderId).get();
  if (!orderSnap.exists) return null;
  if (orderSnap.exists) {
    order = orderSnap.data() as Record<string,unknown>;
    const customer = obj(order.customerSnapshot);
    phone = phone || text(customer.phoneE164) || text(customer.phone) || text(order.userPhone);
    name = name || text(customer.name) || text(order.userName) || null;
    total = total || Number(order.total) || 0;
  }
  if (!phone) return null;
  if(eventType==="order.payment_confirmed"&&!pixMessageAuthority(order,text(data.source_event_occurred_at)))return null;
  if(eventType==="order.pix_copied"&&(!isPixOrder(order)||pixPaid(order)||order.pixKeyCopiedAt!==text(data.source_event_occurred_at)))return null;
  // Nova tentativa: aviso de uma versão que já mudou não sai.
  if(isRedeliveryMessageEvent(eventType)&&redeliveryMessageBlock(order,data.redelivery_notice))return null;
  // Revalidar a autoridade após o claim: uma correção de contato ocorrida
  // entre as leituras não pode redirecionar ou liberar intent antigo.
  if (r85ContactIntentIsStale(data,order) || (!isRedeliveryMessageEvent(eventType) && r24MessageStateGuard(eventType, order, text(data.source_event_type))) ||
      r11SiteMessageGate({eventType,sourceEventType:text(data.source_event_type),phone,order,env:process.env})) return null;

  const delivery = obj(order.deliverySnapshot);
  const items = Array.isArray(order.itens) ? order.itens : [];
  const fulfillment = text(order.tipoEntrega) === "pickup" ? "pickup" : "delivery";

  return {
    intent_id:docId,
    source_event_id:text(data.source_event_id)||text(data.intent_id)||docId,
    source,
    event_type:eventType,
    order_id:orderId,
    customer_phone:phone,
    customer_name:name,
    payload:{
      ...(data.site_recovery_v1===true?{site_recovery_v1:true,site_consent_revision:text(data.site_consent_revision),recovery_stage_at:text(data.recovery_stage_at)}:{}),
      source_event_type:text(data.source_event_type)||null,
      ...(data.campaign_message?{campaign_message:data.campaign_message}:{}),
      ...(data.redelivery_notice?{redelivery_notice:data.redelivery_notice}:{}),
      // Saída nova do mesmo pedido: o robô precisa distingui-la da primeira para não descartá-la como repetida.
      ...(/^delivery\.(started|next_stop|failed)$/.test(eventType)&&text(order.deliveryResumedAttemptId)?{redelivery_attempt_id:text(order.deliveryResumedAttemptId)}:{}),
      source_event_occurred_at:text(data.source_event_occurred_at)||text(data.created_at)||null,
      customer_name:name,
      cancel_reason_code:text(order.cancelReasonCode)||null,
      cancel_public_message:text(order.cancelPublicMessage)||null,
      order_status:text(order.status)||null,
      ...(eventType==="order.pickup_completed"?{site_pickup_completed_v1:true}:{}),
      ...(eventType==="order.payment_confirmed"?{pix_confirmation_v1:true,pix_confirmed_at:text(order.dflPixConfirmationAt)}:{}),
      ...(eventType==="order.pix_copied"?{pix_copied_v1:true,pix_copied_at:text(order.pixKeyCopiedAt)}:{}),
      order_number:orderId.slice(-8).toUpperCase(),
      total,
      items,
      payment_method:eventType==='order.payment_confirmed'||eventType==='order.pix_copied'?'pix':text(order.metodoPagamento)||null,
      change_for:eventType==='order.payment_confirmed'||eventType==='order.pix_copied'||text(order.metodoPagamento).toLowerCase().includes('pix')?null:order.trocoPara??null,

      // Messaging V12 — fatos comerciais opcionais.
      // Mantemos aliases tolerantes sem alterar o contrato do Pedido.
      payment_status:
        text(order.paymentStatus) ||
        text(order.statusPagamento) ||
        null,
      is_paid:
        order.isPaid === true ||
        order.pago === true ||
        ["paid","pago","approved","aprovado","confirmed","confirmado"]
          .includes(
            (
              text(order.paymentStatus) ||
              text(order.statusPagamento)
            ).toLowerCase()
          ),

      scheduled:
        order.isAgendamento === true ||
        order.isScheduled === true ||
        Boolean(
          order.scheduledFor ||
          order.scheduledAt ||
          order.dataAgendamento ||
          order.agendamento
        ),

      scheduled_for:
        order.scheduledFor ??
        order.scheduledAt ??
        order.dataAgendamento ??
        (
          order.agendamento &&
          typeof order.agendamento === "object" &&
          !Array.isArray(order.agendamento)
            ? (
                order.agendamento as Record<string,unknown>
              ).scheduledFor ??
              (
                order.agendamento as Record<string,unknown>
              ).dateTime ??
              (
                order.agendamento as Record<string,unknown>
              ).dataHora ??
              null
            : null
        ),

      fulfillment,
      fulfillment_mode:fulfillment,
      observation:text(order.observacao||order.observation)||null,
      address:fulfillment === "delivery" ? {
        street:text(delivery.street),
        number:text(delivery.number),
        district:text(delivery.district),
        complement:text(delivery.complement),
        reference:text(delivery.reference),
      } : null,
      delivery_fee:Number(order.taxaEntrega)||0,
      discount:Number(order.desconto)||0,
      delivery_id:data.delivery_id??null,
      stops_ahead:data.stops_ahead??null,
      ...departureRouteContext(data),
      is_next_stop:data.is_next_stop===true,
      previous_stop_completed:data.previous_stop_completed===true,
    },
  };
}

async function claimRawCandidate(docId:string, workerId:string):Promise<ClaimedRaw|null> {
  const ref = adminDb.collection(COLLECTION).doc(docId);
  return adminDb.runTransaction(async tx => {
    const fresh = await tx.get(ref);
    if (!fresh.exists) return null;
    const data = fresh.data() as Record<string,unknown>;
    if (data.messaging_eligible !== true) return null;
    const status = text(data.status);
    const lockedAt = millis(data.locked_at);
    const stale = status === "processing" && lockedAt !== null &&
      Date.now() - lockedAt >= LOCK_TTL_MS;
    if (status !== "pending" && !stale) return null;
    // R11: atomic suppression before claiming/forwarding to the real provider.
    // Existing queued/sent messages are never replayed here.
    const orderId = text(data.order_id);
    const orderSnapshot = orderId ? await tx.get(adminDb.collection("Pedidos").doc(orderId)) : null;
    const order = orderSnapshot?.exists ? orderSnapshot.data() as Record<string,unknown> : {};
    const customer = obj(order.customerSnapshot);
    const phone = text(data.customer_phone) || text(customer.phoneE164) || text(customer.phone) || text(order.userPhone);
    const eventType = text(data.messaging_event_type) || reverseType(data.intent_type) || '';
    // R24 P0: o pedido autoritativo e revalidado DENTRO do claim transacional.
    // Mensagens antigas nao devem ser disparadas apos cancelamento, conclusao
    // ou avancos de etapa; nenhuma consulta de rede adicional e criada.
    // Retentativa tem autoridade própria: o aviso de pagamento continua válido após a entrega.
    const r24Reason = !orderSnapshot?.exists ? null : isRedeliveryMessageEvent(eventType)
      ? redeliveryMessageBlock(order, data.redelivery_notice)
      : r24MessageStateGuard(eventType, order, text(data.source_event_type));
    const reason = r24Reason || r11SiteMessageGate({eventType,sourceEventType:text(data.source_event_type),phone,order,env:process.env}) || (r85ContactIntentIsStale(data,order)?'recipient_changed_review_required':null) || (eventType==="order.payment_confirmed"&&!pixMessageAuthority(order,text(data.source_event_occurred_at))?"pix_confirmation_not_current":null);
    if (reason === 'r11_site_gate_off' || reason === 'r11_kill_switch') return null;
    if (reason) {
      tx.update(ref,{status:"suppressed",messaging_eligible:false,suppressed_reason:reason,
        processed_at:new Date().toISOString(),updated_at:new Date().toISOString(),
        locked_by:null,locked_at:null});
      return null;
    }
    // R18: nunca reanimar backlog anterior a liberacao comercial.
    if (process.env.DFL_MESSAGING_R11_SCOPE === 'consented_customers') {
      const started=Date.parse(process.env.DFL_MESSAGING_R11_ACTIVATED_AT || '');
      const created=millis(data.created_at);
      if (!Number.isFinite(started) || created === null || created < started) {
        tx.update(ref,{status:'suppressed',messaging_eligible:false,
          suppressed_reason:'predates_rollout',processed_at:new Date().toISOString(),
          updated_at:new Date().toISOString(),locked_by:null,locked_at:null});
        return null;
      }
    }
    const now = new Date().toISOString();
    tx.update(ref,{
      status:"processing", locked_by:workerId, locked_at:now,
      attempts:Number(data.attempts||0)+1, updated_at:now,
      ...(stale ? {last_error:"Lock de processamento expirado e recuperado."} : {}),
    });
    return {docId, data:{...data,status:"processing",locked_by:workerId,locked_at:now}};
  });
}

function permanentlyUnsupportedIntent(data:Record<string,unknown>) {
  if (text(data.messaging_event_type)) return false;

  const intentType = text(data.intent_type);

  return intentType === "delivery_assigned" ||
    intentType === "delivery_position_changed";
}

async function releaseUnhydratable(raw:ClaimedRaw, workerId:string) {
  const ref = adminDb.collection(COLLECTION).doc(raw.docId);

  await adminDb.runTransaction(async tx => {
    const snap = await tx.get(ref);
    if (!snap.exists) return;

    const data = snap.data() as Record<string,unknown>;
    if (data.status !== "processing" || data.locked_by !== workerId) return;

    const now = new Date().toISOString();
    const attempts = Number(data.attempts || 0);
    const unsupported = permanentlyUnsupportedIntent(data);
    const exhausted = attempts >= MAX_MESSAGING_ATTEMPTS;
    const permanent = unsupported || exhausted;

    tx.update(ref, permanent ? {
      status:"failed",
      messaging_eligible:false,
      locked_by:null,
      locked_at:null,
      updated_at:now,
      processed_at:now,
      last_error:unsupported
        ? "Intent legado sem projeção de mensagem; removido da fila de retry."
        : "Intent sem dados suficientes após o limite de tentativas; colocado em quarentena.",
    } : {
      status:"pending",
      messaging_eligible:true,
      locked_by:null,
      locked_at:null,
      updated_at:now,
      last_error:"Intent temporariamente sem dados suficientes para projeção.",
    });
  });
}

export async function claimMessagingProjectionByIntentId(intentId:string) {
  const workerId=randomUUID();
  const raw=await claimRawCandidate(intentId,workerId);
  if(!raw) return {worker_id:workerId,events:[] as Projection[]};
  const projection=await hydrate(raw.docId,raw.data);
  if(!projection){ await releaseUnhydratable(raw,workerId); return {worker_id:workerId,events:[] as Projection[]}; }
  return {worker_id:workerId,events:[projection]};
}

export async function claimMessagingProjections(limit=20) {
  const safeLimit = Math.max(1,Math.min(50,Math.trunc(limit)));
  const workerId = randomUUID();
  const collection = adminDb.collection(COLLECTION);

  // Quota Shield V2:
  // queued/finalizados nunca devem voltar ao polling.
  //
  // Consultamos por status, que é a dimensão real da fila. A elegibilidade
  // continua sendo validada atomicamente dentro de claimRawCandidate().
  //
  // Mantemos uma segunda janela pequena de "processing" exclusivamente para
  // recuperar locks abandonados após LOCK_TTL_MS.
  //
  // As consultas ficam separadas para não exigir índice composto novo.
  const [pendingSnap,processingSnap] = await Promise.all([
    collection
      .where("status","==","pending")
      .where("messaging_eligible","==",true)
      .limit(safeLimit*2)
      .get(),
    collection
      .where("status","==","processing")
      .where("messaging_eligible","==",true)
      .limit(safeLimit*2)
      .get(),
  ]);

  const claimed:Projection[] = [];
  const seen = new Set<string>();

  const candidates = [
    ...pendingSnap.docs,
    ...processingSnap.docs,
  ];

  for (const candidate of candidates) {
    if (claimed.length >= safeLimit) break;
    if (seen.has(candidate.id)) continue;
    seen.add(candidate.id);

    const raw = await claimRawCandidate(candidate.id,workerId);
    if (!raw) continue;

    const projection = await hydrate(raw.docId,raw.data);

    if (!projection) {
      await releaseUnhydratable(raw,workerId);
      continue;
    }

    claimed.push(projection);
  }

  return {worker_id:workerId,events:claimed};
}

export async function settleMessagingProjections(
  workerId:string,
  results:Array<{intent_id:string;ok:boolean;error?:string}>,
) {
  let settled=0;
  for (const result of results) {
    const ref = adminDb.collection(COLLECTION).doc(result.intent_id);
    await adminDb.runTransaction(async tx => {
      const snap = await tx.get(ref);
      if (!snap.exists) return;
      const data = snap.data() as Record<string,unknown>;
      if (data.status !== "processing" || data.locked_by !== workerId) return;
      const now = new Date().toISOString();
      const attempts = Number(data.attempts || 0);
      const exhausted = !result.ok && attempts >= MAX_MESSAGING_ATTEMPTS;

      tx.update(ref,result.ok ? {
        status:"queued",
        messaging_eligible:false,
        messaging_queued_at:now,
        processed_at:now,
        updated_at:now,
        locked_by:null,
        locked_at:null,
        last_error:null,
      } : exhausted ? {
        status:"failed",
        messaging_eligible:false,
        processed_at:now,
        updated_at:now,
        locked_by:null,
        locked_at:null,
        last_error:
          (text(result.error).slice(0,420)||"Falha no relay de mensageria.") +
          " Limite de tentativas atingido; colocado em quarentena.",
      } : {
        status:"pending",
        messaging_eligible:true,
        updated_at:now,
        locked_by:null,
        locked_at:null,
        last_error:text(result.error).slice(0,500)||"Falha no relay de mensageria.",
      });
      settled += 1;
    });
  }
  return {settled};
}
