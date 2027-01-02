/** A loja registra que o comprovante chegou (vem por WhatsApp; o sistema não enxerga a conversa). Nunca marca como pago. */
import { NextRequest, NextResponse } from 'next/server';
import { adminAuth } from '@/lib/integration/server/adminAuth';
import { adminDb } from '@/lib/integration/server/admin';
import { isAdminEmail } from '@/lib/adminAuthorization';
import { isPixOrder, pixPaid, validPixCopyAt } from '@/lib/integration/pixCustomerPolicy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const reply = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' } });

export async function POST(req: NextRequest) {
  const bearer = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim() || '';
  let uid = '', name = '';
  try {
    const actor = await adminAuth.verifyIdToken(bearer, true);
    // Grava dado: só administrador permanente (a conta de teste da homologação não registra).
    if (!actor.email || !isAdminEmail(actor.email)) return reply({ ok: false }, 403);
    uid = actor.uid; name = String(actor.name || 'Equipe').slice(0, 80);
  } catch { return reply({ ok: false }, 401); }
  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  const orderId = body?.orderId;
  if (!body || Object.keys(body).some((key) => key !== 'orderId') || typeof orderId !== 'string' || !/^[A-Za-z0-9_-]{8,80}$/.test(orderId)) return reply({ ok: false, error: 'Pedido inválido.' }, 400);
  try {
    const ref = adminDb.collection('Pedidos').doc(orderId);
    const result = await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(ref), order = snap.data() || {};
      if (!snap.exists || !isPixOrder(order)) return { state: 'refused' as const, error: 'Este pedido não é Pix.' };
      if (validPixCopyAt(order.pixProofReceivedAt)) return { state: 'existing' as const, at: String(order.pixProofReceivedAt) };
      if (pixPaid(order)) return { state: 'refused' as const, error: 'O Pix deste pedido já está confirmado.' };
      const at = new Date().toISOString();
      tx.update(ref, { pixProofReceivedAt: at, pixProofReceivedBy: { uid, name } });
      return { state: 'recorded' as const, at };
    });
    if (result.state === 'refused') return reply({ ok: false, error: result.error }, 409);
    return reply({ ok: true, changed: result.state === 'recorded', pixProofReceivedAt: result.at });
  } catch (error) {
    console.error('[admin/orders/pix-proof]', error instanceof Error ? error.message : 'unknown');
    return reply({ ok: false, error: 'Não foi possível registrar agora.' }, 503);
  }
}
