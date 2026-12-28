/** Troca o momento do Pix a pedido do cliente, com histórico e aviso ao Entregas, numa única transação. */
import { after, NextRequest, NextResponse } from 'next/server';
import { Timestamp } from 'firebase-admin/firestore';
import { adminAuth } from '@/lib/integration/server/adminAuth';
import { adminDb } from '@/lib/integration/server/admin';
import { isAdminEmail } from '@/lib/adminAuthorization';
import { buildOrderUpdatedEvent } from '@/lib/integration/orderEvents';
import { buildOutboxRecord } from '@/lib/integration/contracts';
import { drainIntegrationOutboxEvent } from '@/lib/integration/server/relay';
import { orderDateToMillis } from '@/lib/orderCompat';
import { isPixMoment, pixMomentOf } from '@/lib/pixMoment';
import { PIX_MOMENT_REFUSALS, pixMomentRefusal } from '@/lib/pixMomentChange';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const reply = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' } });

export async function POST(req: NextRequest) {
  const bearer = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim() || '';
  let uid = '', name = '';
  try {
    const actor = await adminAuth.verifyIdToken(bearer, true);
    // Mesma autoridade da conferência do Pix: conta de teste que só avança pedidos não mexe no pagamento.
    if (!actor.email || !isAdminEmail(actor.email)) return reply({ ok: false }, 403);
    uid = actor.uid; name = String(actor.name || 'Equipe').slice(0, 80);
  } catch { return reply({ ok: false }, 401); }
  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  const orderId = body?.orderId, to = body?.to, from = body?.from ?? null;
  if (!body || Object.keys(body).some((key) => !['orderId', 'from', 'to'].includes(key)) || typeof orderId !== 'string' || !/^[A-Za-z0-9_-]{8,80}$/.test(orderId) || !isPixMoment(to) || (from !== null && !isPixMoment(from))) return reply({ ok: false, error: 'Pedido inválido.' }, 400);
  try {
    const ref = adminDb.collection('Pedidos').doc(orderId);
    const result = await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return { state: 'refused' as const, error: 'Pedido não encontrado.' };
      const order = snap.data() || {}, current = pixMomentOf(order);
      const refusal = pixMomentRefusal(order, to);
      if (refusal) return { state: 'refused' as const, error: PIX_MOMENT_REFUSALS[refusal] };
      if (current === to) return { state: 'existing' as const };
      if (current !== from) return { state: 'refused' as const, error: 'O pedido mudou. Atualize antes de trocar.' };
      const now = Timestamp.fromMillis(Math.max(Date.now(), orderDateToMillis(order.statusUpdatedAt) + 1, orderDateToMillis(order.commercialRevisedAt) + 1));
      const at = now.toDate().toISOString();
      const event = buildOrderUpdatedEvent({ orderId, order: { ...order, pixMoment: to }, status: String(order.status), occurredAt: at, occurrenceId: `pix-moment-${now.toMillis()}` });
      // Só o pagamento mudou: não é etapa do pedido e não gera mensagem ao cliente.
      const marked = { ...event, payload: { ...event.payload, paymentMomentOnly: true as const } };
      tx.update(ref, {
        pixMoment: to,
        pixMomentHistory: [...(Array.isArray(order.pixMomentHistory) ? order.pixMomentHistory : []), { from: current, to, at, byUid: uid, byName: name }],
      });
      tx.create(adminDb.collection('integration_outbox').doc(encodeURIComponent(marked.event_id)), buildOutboxRecord(marked));
      return { state: 'changed' as const, eventId: marked.event_id };
    });
    if (result.state === 'refused') return reply({ ok: false, error: result.error }, 409);
    if (result.state === 'changed') after(async () => { await drainIntegrationOutboxEvent(result.eventId).catch(() => null); });
    return reply({ ok: true, changed: result.state === 'changed', pixMoment: to });
  } catch (error) {
    console.error('[admin/orders/pix-moment]', error instanceof Error ? error.message : 'unknown');
    return reply({ ok: false, error: 'Não foi possível trocar agora.' }, 503);
  }
}
