/** Seed/reset sintético da HOMOLOGAÇÃO. Fail-closed: 404 fora da homologação. Nunca toca integrações, mensagens ou pagamentos. */
import { NextRequest, NextResponse } from 'next/server';
import { Timestamp } from 'firebase-admin/firestore';
import { adminAuth } from '@/lib/integration/server/adminAuth';
import { adminApp, adminDb } from '@/lib/integration/server/admin';
import { isAdminEmail } from '@/lib/adminAuthorization';
import { buildConfigDocs, buildOrders, hmlSeedGate, validUid, HML_MARK, RESET_COLLECTIONS, RESET_DOC_PATHS, FORBIDDEN_WRITE_PREFIXES } from '@/lib/hmlSeed/policy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const headers = { 'cache-control': 'private, no-store, max-age=0', 'x-content-type-options': 'nosniff' };
const json = (v: unknown, status = 200) => NextResponse.json(v, { status, headers });

const revive = (v: unknown): unknown => {
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    const o = v as Record<string, unknown>;
    if (typeof o.__ms === 'number') return Timestamp.fromMillis(o.__ms);
    return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, revive(x)]));
  }
  return Array.isArray(v) ? v.map(revive) : v;
};

function adminProjectId(): string | undefined {
  try { const id = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '{}').project_id; if (typeof id === 'string' && id) return id; } catch { /* sem credencial legível */ }
  return adminApp.options.projectId;
}

export async function POST(req: NextRequest) {
  // 1) Gate de ambiente ANTES de qualquer outra coisa: fora da homologação a rota não existe.
  const gate = hmlSeedGate(process.env as Record<string, string | undefined>, adminProjectId());
  if (!gate.allowed) return json({ ok: false, error: 'NOT_FOUND' }, 404);
  // 2) Administrador autenticado.
  const bearer = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim() || '';
  if (!bearer) return json({ ok: false, error: 'UNAUTHORIZED' }, 401);
  try {
    const claims = await adminAuth.verifyIdToken(bearer);
    if (!claims.email || !isAdminEmail(claims.email)) return json({ ok: false, error: 'UNAUTHORIZED' }, 401);
  } catch { return json({ ok: false, error: 'UNAUTHORIZED' }, 401); }
  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  const action = body?.action;
  if (!body || (action !== 'seed' && action !== 'reset' && action !== 'status')) return json({ ok: false, error: 'INVALID_REQUEST' }, 400);
  const customerUid = body.customerUid;
  if (customerUid !== undefined && !validUid(customerUid)) return json({ ok: false, error: 'INVALID_CUSTOMER_UID' }, 400);
  const uid = (customerUid as string | undefined) || 'hml-demo-customer';
  const now = Date.now();

  const countMarked = async () => Object.fromEntries(await Promise.all(RESET_COLLECTIONS.map(async c => [c, (await adminDb.collection(c).where(HML_MARK, '==', true).count().get()).data().count])));
  if (action === 'status') return json({ ok: true, synthetic: await countMarked() });

  if (action === 'reset' || body.reseed === true) {
    let deleted = 0;
    for (const c of RESET_COLLECTIONS) {
      const snap = await adminDb.collection(c).where(HML_MARK, '==', true).get();
      for (const d of snap.docs) { await d.ref.delete(); deleted++; }
    }
    // Pedidos feitos pelo Muse na jornada: somente os da conta de teste informada.
    if (body.includeJourneyOrders === true && customerUid) {
      const snap = await adminDb.collection('Pedidos').where('userId', '==', uid).get();
      for (const d of snap.docs) { await d.ref.delete(); deleted++; }
    }
    for (const p of RESET_DOC_PATHS) {
      const ref = adminDb.doc(p); const s = await ref.get();
      if (s.exists && s.data()?.[HML_MARK] === true) { await ref.delete(); deleted++; }
    }
    if (action === 'reset' && body.reseed !== true) return json({ ok: true, deleted });
  }
  const docs = [...buildConfigDocs(now), ...buildOrders(now, uid)];
  for (const d of docs) {
    if (FORBIDDEN_WRITE_PREFIXES.some(p => d.path.startsWith(p))) return json({ ok: false, error: 'FORBIDDEN_PATH' }, 500);
    const data = revive(d.data) as Record<string, unknown>;
    if (typeof data.at === 'number') { const t = Timestamp.fromMillis(data.at as number); data.data = t; data.createdAt = t; delete data.at; }
    await adminDb.doc(d.path).set(data);
  }
  return json({ ok: true, written: docs.length, synthetic: await countMarked() });
}
