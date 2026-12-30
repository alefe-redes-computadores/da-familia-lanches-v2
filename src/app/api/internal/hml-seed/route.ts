/** Centro de Homologação (servidor). Fail-closed: 404 fora da homologação. Nunca toca integrações, mensagens ou pagamentos. */
import { EDGE_TAGS, purgeEdge } from '@/lib/server/edgeCache';
import { NextRequest, NextResponse } from 'next/server';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { adminAuth } from '@/lib/integration/server/adminAuth';
import { adminApp, adminDb } from '@/lib/integration/server/admin';
import { isAdminEmail } from '@/lib/adminAuthorization';
import { HML_ADMINS_COLLECTION, HML_REVOKED_COLLECTION, hmlAdminActive, hmlAdminEnvironment, hmlAdminIdentity, normalizeAdminEmail } from '@/lib/hmlAdmin';
import { foreignOrigin, buildConfigDocs, buildOrders, hmlBuildEnabled, hmlSeedGate, mayResetJourney, maskEmail, validUid, HML_ACCOUNTS_COLLECTION, HML_MARK, RESET_COLLECTIONS, RESET_DOC_PATHS, FORBIDDEN_WRITE_PREFIXES, SCENARIOS } from '@/lib/hmlSeed/policy';

import { revertLegacyOrders } from '@/lib/hmlSeed/bootstrap';
import { homologationPanels } from '@/lib/hmlSeed/panel';
import { buildCatalogDocs, HML_CATALOG_COLLECTIONS, HML_CATALOG_SNAPSHOT, HML_CATALOG_STATE } from '@/lib/hmlSeed/catalog';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const headers = { 'cache-control': 'private, no-store, max-age=0', 'x-content-type-options': 'nosniff' };
const json = (v: unknown, status = 200) => NextResponse.json(v, { status, headers });
const env = () => process.env as Record<string, string | undefined>;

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
  // 1) Fora da homologação a rota não existe.
  if (!hmlBuildEnabled(env())) return json({ ok: false, error: 'NOT_FOUND' }, 404);
  // 2) Administrador autenticado (token verificado no Firebase da credencial do servidor).
  const bearer = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim() || '';
  if (!bearer) return json({ ok: false, error: 'UNAUTHORIZED' }, 401);
  // Gate completo (Firebase identificado, nenhuma integração produtiva) calculado antes de qualquer leitura no banco.
  const gate = hmlSeedGate(env(), adminProjectId());
  let adminUid = '', readOnly = false;
  try {
    const claims = await adminAuth.verifyIdToken(bearer,true);
    if (!claims.email) return json({ ok: false, error: 'UNAUTHORIZED' }, 401);
    if (!isAdminEmail(claims.email)) {
      // Conta de teste liberada pelo proprietário: só LÊ cenários e evidências; nunca prepara, apaga ou libera acesso.
      if (!gate.allowed || !hmlAdminEnvironment(env(), adminProjectId()) || !hmlAdminIdentity(claims) || !hmlAdminActive((await adminDb.collection(HML_ADMINS_COLLECTION).doc(normalizeAdminEmail(claims.email)).get()).data()) || (await adminDb.collection(HML_REVOKED_COLLECTION).doc(claims.uid).get()).exists) return json({ ok: false, error: 'UNAUTHORIZED' }, 401);
      readOnly = true;
    }
    adminUid = claims.uid;
  } catch { return json({ ok: false, error: 'UNAUTHORIZED' }, 401); }
  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  const action = body?.action;
  const actions = ['status', 'seed', 'seed-catalog', 'reset', 'register-account', 'revert-legacy'];
  if (!body || typeof action !== 'string' || !actions.includes(action)) return json({ ok: false, error: 'INVALID_REQUEST' }, 400);
  if (readOnly && action !== 'status') return json({ ok: false, error: 'UNAUTHORIZED' }, 401);
  // 3) Sem o gate, só o proprietário recebe o motivo do bloqueio.
  const version = { sha: (process.env.VERCEL_GIT_COMMIT_SHA || 'local').slice(0, 12), env: process.env.VERCEL_ENV || 'local', adminProject: adminProjectId() || null, clientProject: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || null };
  if (!gate.allowed) return action === 'status' ? json({ ok: true, ready: false, reason: gate.reason, version }) : json({ ok: false, error: 'BLOCKED', reason: gate.reason }, 403);

  const accountsSnap = await adminDb.collection(HML_ACCOUNTS_COLLECTION).get();
  const registered = new Set(accountsSnap.docs.map(d => d.id));
  const countMarked = async () => Object.fromEntries(await Promise.all(RESET_COLLECTIONS.map(async c => [c, (await adminDb.collection(c).where(HML_MARK, '==', true).count().get()).data().count])));

  const countForeign = async () => Object.fromEntries(await Promise.all(RESET_COLLECTIONS.map(async c => { const all = (await adminDb.collection(c).count().get()).data().count; const own = (await adminDb.collection(c).where(HML_MARK, '==', true).count().get()).data().count; return [c, all - own]; })));

  // Origem de cada documento sem marca (até 25 por coleção), somente leitura.
  const foreignDetails = async () => (await Promise.all(RESET_COLLECTIONS.map(async c => (await adminDb.collection(c).limit(500).get()).docs
    .filter(d => d.data()?.[HML_MARK] !== true).slice(0, 25).map(d => foreignOrigin(c, d.id, d.data(), registered))))).flat();

  if (action === 'status') {
    const scenarios = await Promise.all(SCENARIOS.map(async s => { const d = await adminDb.doc(s.path).get(); return { id: s.id, label: s.label, ready: d.exists && d.data()?.[HML_MARK] === true }; }));
    const catalog = Object.fromEntries(await Promise.all(HML_CATALOG_COLLECTIONS.map(async c => [c, (await adminDb.collection(c).count().get()).data().count])));
    const evidence = { ok: true, ready: true, readOnly, version, catalog, synthetic: await countMarked(), foreign: await countForeign(), foreignDetails: await foreignDetails(), scenarios, ...await homologationPanels(adminDb) };
    if (readOnly) return json(evidence);
    return json({ ...evidence, accounts: accountsSnap.docs.map(d => ({ uid: d.id, email: maskEmail(d.data().email) })), collections: (await adminDb.listCollections()).map(c => c.id).sort() });
  }
  if (action === 'revert-legacy') return json({ ok: true, reverted: await revertLegacyOrders() });
  if (action === 'seed-catalog') {
    // Só grava onde não há cadastro feito à mão: documento sem a marca sintética é preservado.
    const docs = buildCatalogDocs(), current = await adminDb.getAll(...docs.map(d => adminDb.doc(d.path)));
    const write = docs.filter((_, i) => !current[i].exists || current[i].data()?.[HML_MARK] === true);
    const batch = adminDb.batch();
    for (const d of write) batch.set(adminDb.doc(d.path), d.data);
    batch.delete(adminDb.doc(HML_CATALOG_SNAPSHOT));
    batch.set(adminDb.doc(HML_CATALOG_STATE), { cleared: false, [HML_MARK]: true });
    await batch.commit();
    await purgeEdge(EDGE_TAGS.catalog);
    return json({ ok: true, written: write.length, preserved: docs.length - write.length });
  }
  if (action === 'register-account') {
    const uid = body.customerUid;
    if (!validUid(uid)) return json({ ok: false, error: 'INVALID_CUSTOMER_UID' }, 400);
    let email = '';
    try { const u = await adminAuth.getUser(uid); email = u.email || ''; } catch { return json({ ok: false, error: 'ACCOUNT_NOT_FOUND_IN_HML_FIREBASE' }, 404); }
    if (!email || isAdminEmail(email)) return json({ ok: false, error: 'ACCOUNT_NOT_ELIGIBLE' }, 400);
    await adminDb.collection(HML_ACCOUNTS_COLLECTION).doc(uid).set({ uid, email, role: 'customer', [HML_MARK]: true, registeredBy: adminUid, registeredAt: FieldValue.serverTimestamp() });
    return json({ ok: true, registered: uid, email: maskEmail(email) });
  }
  const customerUid = body.customerUid;
  if (customerUid !== undefined && !validUid(customerUid)) return json({ ok: false, error: 'INVALID_CUSTOMER_UID' }, 400);
  if (customerUid && !mayResetJourney(customerUid as string, registered)) return json({ ok: false, error: 'ACCOUNT_NOT_REGISTERED' }, 403);
  const uid = (customerUid as string | undefined) || 'hml-demo-customer';
  const now = Date.now();

  if (action === 'reset') {
    let deleted = 0;
    for (const c of RESET_COLLECTIONS) {
      const snap = await adminDb.collection(c).where(HML_MARK, '==', true).get();
      for (const d of snap.docs) { await d.ref.delete(); deleted++; }
    }
    if (body.includeJourneyOrders === true && customerUid) {
      const snap = await adminDb.collection('Pedidos').where('userId', '==', uid).get();
      for (const d of snap.docs) { await d.ref.delete(); deleted++; }
    }
    if (body.reseed !== true) {
      for (const c of HML_CATALOG_COLLECTIONS) {
        const snap = await adminDb.collection(c).where(HML_MARK, '==', true).get();
        for (const d of snap.docs) { await d.ref.delete(); deleted++; }
      }
      await adminDb.doc(HML_CATALOG_SNAPSHOT).delete();
      await adminDb.doc(HML_CATALOG_STATE).set({ cleared: true, [HML_MARK]: true });
    }
    for (const p of RESET_DOC_PATHS) {
      const ref = adminDb.doc(p); const s = await ref.get();
      if (s.exists && s.data()?.[HML_MARK] === true) { await ref.delete(); deleted++; }
    }
    await purgeEdge(EDGE_TAGS.catalog);
    if (body.reseed !== true) return json({ ok: true, deleted });
  }
  const docs = [...buildConfigDocs(now), ...buildOrders(now, uid)];
  for (const d of docs) {
    if (FORBIDDEN_WRITE_PREFIXES.some(p => d.path.startsWith(p))) return json({ ok: false, error: 'FORBIDDEN_PATH' }, 500);
    const data = revive(d.data) as Record<string, unknown>;
    if (typeof data.at === 'number') { const t = Timestamp.fromMillis(data.at as number); data.data = t; data.createdAt = t; delete data.at; }
    await adminDb.doc(d.path).set(data);
  }
  await purgeEdge(EDGE_TAGS.catalog);
  return json({ ok: true, written: docs.length, synthetic: await countMarked() });
}
