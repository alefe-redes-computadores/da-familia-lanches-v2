import { NextRequest, NextResponse } from 'next/server';
import { adminDb } from '@/lib/integration/server/admin';
import { adminAuth } from '@/lib/integration/server/adminAuth';
import { isAdminEmail } from '@/lib/adminAuthorization';
import { projectOrderById } from '@/lib/analytics/server/projector';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Monta o resumo de vendas a partir dos pedidos recentes, sob pedido do Admin. A projeção é idempotente.
 *  Grava, por isso só administrador permanente (a conta de teste da homologação não). */
export async function POST(req: NextRequest) {
  const bearer = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim() || '';
  try {
    const claims = bearer ? await adminAuth.verifyIdToken(bearer, true) : null;
    if (!claims?.email || !isAdminEmail(claims.email)) return NextResponse.json({ ok: false, error: 'OWNER_ONLY' }, { status: 403 });
  } catch { return NextResponse.json({ ok: false, error: 'UNAUTHORIZED' }, { status: 401 }); }
  try {
    const recent = await adminDb.collection('Pedidos').orderBy('data', 'desc').limit(150).get();
    let processed = 0, failed = 0;
    for (const order of recent.docs) {
      try { await projectOrderById(order.id, 'admin-refresh'); processed += 1; } catch { failed += 1; }
    }
    return NextResponse.json({ ok: true, processed, failed }, { headers: { 'cache-control': 'private, no-store' } });
  } catch { return NextResponse.json({ ok: false, error: 'REFRESH_UNAVAILABLE' }, { status: 503 }); }
}
