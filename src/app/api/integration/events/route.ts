import { notifyCustomerPickupReady } from "@/lib/customerPush/server";
import { after, NextRequest, NextResponse } from "next/server";
import { isIntegrationEventEnvelope } from "@/lib/integration/contracts";
import { assertSignedIntegrationRequest } from "@/lib/integration/server/signature";
import {
  assertReverseIntegrationEvent,
  consumeDflEntregasEvent,
} from "@/lib/integration/server/reversePersistence";
import { consumePixConfirmation } from "@/lib/integration/server/pixConfirmation";
import { consumeRedeliveryDecision } from "@/lib/integration/server/redelivery";
import { consumeContactCorrection } from "@/lib/integration/server/contactCorrection";
import { projectEntregasNativeDeliveryEvent } from "@/lib/analytics/server/projector";
import { errorCode,finishRouteTrace,startRouteTrace } from "@/lib/server/observability";
import { recoverDueOutboxLater } from "@/lib/integration/server/relay";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function failure(error: unknown, status = 400) {
  const message = error instanceof Error ? error.message : "Falha de integração reversa.";
  console.error("[integration/reverse-inbound]", message);
  return NextResponse.json({ ok: false, error: message.slice(0, 300) }, { status });
}

export async function POST(request: NextRequest) {
  const trace=startRouteTrace("integration.events.inbound");
  try {
    const body = await request.text();
    if (!body || body.length > 512_000) return failure(new Error("Payload vazio ou grande demais."), 413);

    const event = JSON.parse(body) as unknown;
    if (!isIntegrationEventEnvelope(event)) return failure(new Error("Envelope de integração inválido."), 400);

    assertSignedIntegrationRequest({
      body,
      timestamp: request.headers.get("x-dfl-timestamp"),
      signature: request.headers.get("x-dfl-signature"),
      eventId: request.headers.get("x-dfl-event-id"),
      expectedEventId: event.event_id,
    });
    // O Entregas acabou de falar com o Site: depois da resposta, recupera o que ficou pendente (no máximo 1 vez por minuto).
    recoverDueOutboxLater();

    if(event.event_type==="delivery.payment_confirmed"){
      const result=await consumePixConfirmation(event);
      return NextResponse.json({ok:true,accepted:true,...result},{status:result.already_processed?200:201,headers:{"cache-control":"private, no-store","x-dfl-event-id":event.event_id}});
    }
    if(event.event_type==="delivery.contact_correction_requested"){
      const result=await consumeContactCorrection(event);
      finishRouteTrace(trace,"ok",{eventType:event.event_type,alreadyProcessed:result.already_processed,status:result.already_processed?200:201});
      return NextResponse.json({ok:true,accepted:true,...result},{status:result.already_processed?200:201,headers:{"cache-control":"private, no-store","x-dfl-event-id":event.event_id}});
    }
    if(event.event_type==="delivery.redelivery_decided"){
      const result=await consumeRedeliveryDecision(event);
      after(()=>notifyCustomerPickupReady(String(event.payload.externalOrderId)).catch(()=>console.warn("[customer-push] redelivery deferred")));
      finishRouteTrace(trace,"ok",{eventType:event.event_type,alreadyProcessed:result.already_processed,status:result.already_processed?200:201});
      return NextResponse.json({ok:true,accepted:true,...result},{status:result.already_processed?200:201,headers:{"cache-control":"private, no-store","x-dfl-event-id":event.event_id}});
    }
    if(event.event_type==="delivery.redelivery_fee_settled"){
      const result=await consumeRedeliveryDecision(event);
      finishRouteTrace(trace,"ok",{eventType:event.event_type,alreadyProcessed:result.already_processed,status:result.already_processed?200:201});
      return NextResponse.json({ok:true,accepted:true,...result},{status:result.already_processed?200:201,headers:{"cache-control":"private, no-store","x-dfl-event-id":event.event_id}});
    }
    const payload = event.payload && typeof event.payload === "object" && !Array.isArray(event.payload) ? event.payload as Record<string, unknown> : {};
    if (event.source_system === "dfl_entregas" && event.entity_type === "delivery" && payload.analyticsNativeDelivery === true) {
      const result = await projectEntregasNativeDeliveryEvent(event);
      finishRouteTrace(trace,"ok",{eventType:event.event_type,analytics:true,status:201});
      return NextResponse.json({ ok:true, accepted:true, analytics:"native_delivery", ...result }, { status:201,headers:{"x-dfl-trace-id":trace.id,"x-dfl-event-id":event.event_id,"cache-control":"private, no-store"} });
    }
    assertReverseIntegrationEvent(event);
    const result = await consumeDflEntregasEvent(event);
    if(event.event_type!=="delivery.preparation_review_acknowledged")after(()=>notifyCustomerPickupReady(event.payload.externalOrderId).catch(()=>console.warn("[customer-push] reverse deferred")));
    finishRouteTrace(trace,"ok",{eventType:event.event_type,alreadyProcessed:result.already_processed,status:result.already_processed?200:201});
    return NextResponse.json(
      { ok: true, accepted: true, ...result },
      { status: result.already_processed ? 200 : 201,headers:{"x-dfl-trace-id":trace.id,"x-dfl-event-id":event.event_id,"cache-control":"private, no-store"} },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    finishRouteTrace(trace,"error",{errorCode:errorCode(error),authentication:/assinatura|timestamp|SIGNING_SECRET|Cabeçalhos/i.test(message)});
    return failure(error, message==="INTEGRATION_EVENT_CONFLICT"?409:/assinatura|timestamp|SIGNING_SECRET|Cabeçalhos/i.test(message) ? 401 : 400);
  }
}
