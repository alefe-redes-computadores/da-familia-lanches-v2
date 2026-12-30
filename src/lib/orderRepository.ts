import { sendAdminAction, within } from "@/lib/adminOrderRequest";
import { getDoc, getDocFromServer,
  collection,
  doc,
  runTransaction,
  serverTimestamp,
  Timestamp,
  type DocumentReference,
} from "firebase/firestore";
import { cancellationPublicMessage, type OrderCancellationReasonCode } from "@/lib/orderCancellation";
import { auth, db } from "@/lib/firebase";
import { couponAvailability, couponDiscount, normalizeCoupon } from "@/lib/coupons";
import { normalizeReward, rewardDiscount, rewardIsExpired, type RewardGrantPlan } from "@/lib/rewards";
import { canTransitionOrderStatus } from "@/lib/orderStatus";
import { currentStatus } from "@/lib/fulfillment";
import { isGatedStage } from "@/lib/preparationGaps";
import { normalizarStatus } from "@/lib/orderUtils";
import { orderDateToMillis } from "@/lib/orderCompat";
import { scheduleSlotId } from "@/lib/schedulingConfig";
import { ensureIntegrationEventInTransaction } from "@/lib/integration/firestore";
import {
  buildOrderCreatedEvent,
  buildOrderUpdatedEvent,
} from "@/lib/integration/orderEvents";

export type CheckoutDiscount = {
  code: string;
  rewardId?: string | null;
  expectedDiscount: number;
};

export type CreateCustomerOrderInput = {
  userId: string | null;
  order: Record<string, unknown>;
  subtotal: number;
  discount?: CheckoutDiscount | null;
};

const cents = (value: number) => Math.round(value * 100);

export async function createCustomerOrder(input: CreateCustomerOrderInput) {
  const user = auth.currentUser;
  if ((user?.uid??null)!==input.userId) throw new Error("AUTH_REQUIRED");
  const token = user ? await user.getIdToken() : "";
  if((auth.currentUser?.uid??null)!==input.userId)throw new Error("AUTH_REQUIRED");

  const controller = new AbortController();
  const timeout = window.setTimeout(
    () => controller.abort(),
    20_000,
  );

  try {
    const response = await fetch("/api/orders", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(input),
      signal: controller.signal,
    });

    const payload = await response
      .json()
      .catch(() => ({})) as {
        ok?: boolean;
        id?: string;
        pixKey?: string;
        error?: string;
      };

    if (!response.ok || !payload.ok || !payload.id) {
      throw new Error(payload.error || "ORDER_FAILED");
    }

    return { id: payload.id, pixKey: payload.pixKey };
  } catch (error) {
    if (
      error instanceof DOMException &&
      error.name === "AbortError"
    ) {
      throw new Error("ORDER_TIMEOUT");
    }

    if (
      error instanceof TypeError &&
      /fetch|network|failed/i.test(error.message)
    ) {
      throw new Error("ORDER_NETWORK");
    }

    throw error;
  } finally {
    window.clearTimeout(timeout);
  }
}

async function relayOrderStatusEvent(
  eventId: string,
) {
  try {
    const user = auth.currentUser;
    if (!user) return;

    const token = await user.getIdToken();
    const controller = new AbortController();

    const timer = window.setTimeout(
      () => controller.abort(),
      5000,
    );

    try {
      await fetch("/api/admin/orders/relay", {
          method: "POST",
          headers: {
            "content-type":
              "application/json",
            authorization:
              `Bearer ${token}`,
          },
          body: JSON.stringify({
            eventId,
          }),
          signal: controller.signal,
          keepalive: true,
        },
      );
    } finally {
      window.clearTimeout(timer);
    }
  } catch (error) {
    console.warn(
      "[orders/status] fast-lane indisponível; fallback preservado",
      error,
    );
  }
}

async function savedStage(orderId: string): Promise<string | null> {
  const saved = currentStatus((await getDocFromServer(doc(db, "Pedidos", orderId))).data() ?? {});
  return typeof saved === "string" ? normalizarStatus(saved) : null;
}

export async function updateOrderStatus(input: {
  orderId: string;
  nextStatus: string;
  pickup?: boolean;
  resolution?: { confirmed?: boolean; address?: string; registros?: Record<string, string>; scheduledFor?: string };
  rewardPlan?: RewardGrantPlan | null;
  cancellation?: {
    reasonCode: OrderCancellationReasonCode;
    reasonLabel: string;
    note?: string;
    publicNote?: string;
    itemProductIds?: string[];
  } | null;
}) {
  // R23: somente o servidor pode atestar aceite e criar a fila atomica.
  const accept = async () => {
    const user = auth.currentUser;
    if (!user) throw new Error("AUTH_REQUIRED");
    const { httpOk, data, retried } = await sendAdminAction({
      path: "/api/admin/orders/accept",
      body: JSON.stringify({ orderId: input.orderId, ...input.resolution }),
      timeoutMs: 10000,
      token: (force) => user.getIdToken(force),
      confirm: () => savedStage(input.orderId),
      expected: "Aceito",
    });
    if (data?.error === "ORDER_INCOMPLETE") throw new Error(`Falta conferir antes de aceitar: ${(data.gaps ?? []).join("; ") || "o registro está incompleto"}.`);
    if (!httpOk || data?.ok !== true || typeof data.status !== "string") {
      throw new Error(data?.error || "ACCEPTANCE_UNAVAILABLE");
    }
    return { changed: retried || data.changed === true, status: data.status, rewardAwarded: false };
  };
  if (input.nextStatus === "Aceito") return accept();
  // Preparo, pronto, despacho e conclusão: só o servidor avança o pedido, depois de conferir o registro.
  const advance = normalizarStatus(input.nextStatus);
  if (isGatedStage(advance)) {
    // Iniciar o preparo de um pedido ainda não aceito registra o aceite antes (mesma conferência).
    if (advance === "Em Produção") {
      // Sem leitura a tempo, segue: o servidor recusa o que não estiver aceito.
      const before = (await within(getDoc(doc(db, "Pedidos", input.orderId)), 5000, "ORDER_READ_TIMEOUT").catch(() => null))?.data();
      if (before && !before.acceptedAt && ["Pendente", "Agendado"].includes(normalizarStatus(String(before.status ?? "")))) await accept();
    }
    const user = auth.currentUser;
    if (!user) throw new Error("AUTH_REQUIRED");
    const { httpOk, data, retried } = await sendAdminAction({
      path: "/api/admin/orders/stage",
      body: JSON.stringify({ orderId: input.orderId, nextStatus: advance, ...input.resolution, ...(input.rewardPlan ? { rewardPlan: input.rewardPlan } : {}) }),
      timeoutMs: 15000,
      token: (force) => user.getIdToken(force),
      confirm: () => savedStage(input.orderId),
      expected: advance,
    });
    if (data?.error === "ORDER_INCOMPLETE") throw new Error(`Falta conferir antes de avançar: ${(data.gaps ?? []).join("; ") || "o registro está incompleto"}.`);
    if (data?.error === "ORDER_STATUS_CONFLICT") throw new Error(`ORDER_STATUS_CONFLICT:${data.current ?? ""}->${advance}`);
    if (!httpOk || data?.ok !== true || typeof data.status !== "string") throw new Error(data?.error || "STAGE_UNAVAILABLE");
    return { changed: retried || data.changed === true, status: data.status, rewardAwarded: data.rewardAwarded === true };
  }

  const orderRef = doc(db, "Pedidos", input.orderId);
  const result = await within(runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(orderRef);
    if (!snapshot.exists()) throw new Error("ORDER_NOT_FOUND");

    const orderData = snapshot.data();
    // A commercial edit may have committed while this transaction was waiting.
    // Produce the status event strictly after the latest authoritative revision.
    const now=Timestamp.fromMillis(Math.max(Date.now(),orderDateToMillis(orderData.statusUpdatedAt)+1,orderDateToMillis(orderData.commercialRevisedAt)+1));
    const occurredAt=now.toDate().toISOString();
    const saved = currentStatus(orderData);
    const current = normalizarStatus(typeof saved === "string" ? saved : undefined);
    const next = normalizarStatus(input.nextStatus);
    // R23: aceite confirmado pelo servidor antes de chegar a esta transaction.
    const cancellation = next === "Cancelado" ? input.cancellation : null;
    const cancellationPatch = cancellation ? {
      cancelReasonCode: cancellation.reasonCode,
      cancelReasonLabel: cancellation.reasonLabel,
      cancelPublicMessage: [cancellationPublicMessage(cancellation.reasonCode), cancellation.publicNote?.trim()].filter(Boolean).join(" ").slice(0, 500),
      cancelNote: cancellation.note?.trim() || null,
      cancelItemProductIds: cancellation.itemProductIds || [],
      cancelledAt: occurredAt,
      cancelledBy: "admin",
    } : {};

    // Idempotência primeiro: se outro dispositivo/integração já colocou
    // exatamente no estado solicitado, a ação é sucesso sem nova escrita.
    if (current === next) {
      return {
        changed: false,
        status: current,
        rewardAwarded: false,
      };
    }

    if (!canTransitionOrderStatus(current, next, input.pickup === true)) {
      throw new Error(
        `ORDER_STATUS_CONFLICT:${current}->${next}`,
      );
    }

    let scheduleSlotRef: ReturnType<typeof doc> | null = null;
    let scheduleReserved = 0;
    const leavingSchedule = current === "Agendado" && next !== "Agendado";

    if (
      leavingSchedule &&
      typeof orderData.scheduledFor === "string" &&
      orderData.scheduledFor &&
      !orderData.scheduleSlotReleasedAt
    ) {
      scheduleSlotRef = doc(
        db,
        "schedule_slots",
        scheduleSlotId(orderData.scheduledFor),
      );
      const scheduleSnapshot = await transaction.get(scheduleSlotRef);
      scheduleReserved = scheduleSnapshot.exists()
        ? Math.max(0, Number(scheduleSnapshot.data().reserved) || 0)
        : 0;
    }

    let summaryRef: ReturnType<typeof doc> | null = null;
    let summaryCounts: {total:number;completed:number;cancelled:number}|null = null;

    if (next === "Cancelado" && input.rewardPlan) {
      if (
        input.rewardPlan.userId !==
        String(orderData.userId ?? "")
      ) {
        throw new Error("REWARD_USER_MISMATCH");
      }

      summaryRef=doc(db,"Usuarios",input.rewardPlan.userId,"Loyalty","state");
      const summarySnapshot=await transaction.get(summaryRef);
      const stored=summarySnapshot.data()??{};
      const base=stored.initialized===true
        ? {total:Math.max(0,Number(stored.totalOrders)||0),completed:Math.max(0,Number(stored.completedOrders)||0),cancelled:Math.max(0,Number(stored.cancelledOrders)||0)}
        : input.rewardPlan.seed;
      summaryCounts={total:Math.max(base.total,1),completed:base.completed,cancelled:base.cancelled+1};
    }

    const history =
      Array.isArray(orderData.statusHistory)
        ? orderData.statusHistory
        : [];

    const event = buildOrderUpdatedEvent({
      orderId: input.orderId,
      order: { ...orderData, ...cancellationPatch },
      status: next,
      occurredAt,
      occurrenceId:
        `status-${now.toMillis()}`,
    });

    await ensureIntegrationEventInTransaction(
      transaction,
      event,
    );

    const deferredTarget =
      typeof orderData.deliveryCommercialProjectionTarget === "string"
        ? normalizarStatus(orderData.deliveryCommercialProjectionTarget)
        : null;
    const clearsDeferredProjection =
      orderData.deliveryCommercialProjectionPending === true &&
      deferredTarget === next;

    transaction.update(orderRef, {
      ...cancellationPatch,
      status: next,
      statusUpdatedAt: now,
      statusHistory: [
        ...history,
        { status: next, at: now },
      ],
      ...(scheduleSlotRef ? {
        scheduleSlotReleasedAt: now,
        scheduleSlotReleasedBy: "admin_status_transition",
      } : {}),
      ...(clearsDeferredProjection ? {
        deliveryCommercialProjectionPending: false,
        deliveryCommercialProjectionTarget: null,
        deliveryCommercialProjectionEventId: null,
        deliveryCommercialProjectionEventType: null,
        deliveryCommercialProjectionAt: null,
      } : {}),
    });

    if (scheduleSlotRef) {
      transaction.set(
        scheduleSlotRef,
        {
          reserved: Math.max(0, scheduleReserved - 1),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    }

    if(summaryRef&&summaryCounts){
      transaction.set(summaryRef,{version:2,initialized:true,totalOrders:summaryCounts.total,completedOrders:summaryCounts.completed,cancelledOrders:summaryCounts.cancelled,lastOrderId:input.orderId,updatedAt:serverTimestamp()},{merge:true});
    }

    return {
      changed: true,
      status: next,
      rewardAwarded: false,
      eventId: event.event_id,
    };
  }), 20000, "Sem confirmação da gravação. Confira o cartão antes de tocar de novo.");

  if (
    result.changed &&
    "eventId" in result &&
    result.eventId
  ) {
    // Status + outbox já estão gravados. O fast-lane só acelera
    // a integração e não deve segurar a resposta do botão.
    void relayOrderStatusEvent(
      result.eventId,
    );
  }

  return result;
}


/** Reagendar e cancelar passam pelo servidor: a regra do banco não deixa o cliente gravar no pedido. */
async function customerSchedule(userId: string, body: Record<string, unknown>) {
  const user = auth.currentUser;
  if (!user || user.uid !== userId) throw new Error("AUTH_REQUIRED");
  const send = async () => {
    const response = await fetch("/api/customer/orders/schedule", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${await user.getIdToken()}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
      cache: "no-store",
    });
    const data = await response.json().catch(() => null) as { ok?: boolean; changed?: boolean; error?: string } | null;
    return { response, data };
  };
  // Repetir é seguro: cancelar o já cancelado e reagendar para o mesmo horário não mudam nada.
  let result = await send().catch(() => null);
  if (!result || result.response.status >= 500) result = await send().catch(() => null);
  if (!result) throw new Error("SCHEDULE_UNAVAILABLE");
  if (!result.response.ok || result.data?.ok !== true) throw new Error(result.data?.error || "SCHEDULE_UNAVAILABLE");
  return { changed: result.data.changed === true };
}

export async function rescheduleCustomerOrder(input: {
  orderId: string;
  userId: string;
  scheduledFor: string;
  scheduledLabel: string;
}) {
  return customerSchedule(input.userId, { action: "reschedule", orderId: input.orderId, scheduledFor: input.scheduledFor, scheduledLabel: input.scheduledLabel });
}

export async function cancelCustomerScheduledOrder(input: {
  orderId: string;
  userId: string;
}) {
  return customerSchedule(input.userId, { action: "cancel", orderId: input.orderId });
}
