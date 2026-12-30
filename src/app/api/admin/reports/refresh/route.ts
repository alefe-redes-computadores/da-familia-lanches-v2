import { NextRequest, NextResponse } from 'next/server';
import { FieldPath } from 'firebase-admin/firestore';
import { adminDb } from '@/lib/integration/server/admin';
import { adminAuth } from '@/lib/integration/server/adminAuth';
import { isAdminEmail } from '@/lib/adminAuthorization';
import { projectOrderById } from '@/lib/analytics/server/projector';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;
const PAGE = 100;

/** Monta o resumo de vendas a partir de todos os pedidos, sob pedido do Admin. A projeção é idempotente.
 *  Grava, por isso só administrador permanente (a conta de teste da homologação não). */
export async function POST(req: NextRequest) {
  const bearer = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim() || '';
  try {
    const claims = bearer ? await adminAuth.verifyIdToken(bearer, true) : null;
    if (!claims?.email || !isAdminEmail(claims.email)) return NextResponse.json({ ok: false, error: 'OWNER_ONLY' }, { status: 403 });
  } catch { return NextResponse.json({ ok: false, error: 'UNAUTHORIZED' }, { status: 401 }); }
  // Todo o histórico, em páginas: o Admin repete com o cursor até acabar.
  const body = await req.json().catch(() => null) as { cursor?: unknown } | null;
  const cursor = typeof body?.cursor === 'string' && /^[A-Za-z0-9_-]{1,120}$/.test(body.cursor) ? body.cursor : '';
  try {
    let query = adminDb.collection('Pedidos').orderBy(FieldPath.documentId()).limit(PAGE);
    if (cursor) query = query.startAfter(cursor);
    const page = await query.get();
    let processed = 0, failed = 0;
    for (const order of page.docs) {
      try { await projectOrderById(order.id, 'admin-refresh'); processed += 1; } catch { failed += 1; }
    }
    const nextCursor = page.size === PAGE ? page.docs[page.docs.length - 1].id : null;
    return NextResponse.json({ ok: true, processed, failed, nextCursor }, { headers: { 'cache-control': 'private, no-store' } });
  } catch { return NextResponse.json({ ok: false, error: 'REFRESH_UNAVAILABLE' }, { status: 503 }); }
}
