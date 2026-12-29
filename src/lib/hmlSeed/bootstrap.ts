import 'server-only';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { adminApp, adminDb } from '@/lib/integration/server/admin';
import { LEGACY_BACKUPS, LEGACY_STATE, LEGACY_TARGETS, LEGACY_VERSION, legacyPatch } from './legacy';
import { buildCatalogDocs, hmlCatalogCorrections, HML_CAMPAIGN_PRODUCTS, HML_CATALOG_SNAPSHOT, HML_CATALOG_STATE } from './catalog';
import { agedFutureCoupon, buildOrders, hmlBuildEnabled, hmlSeedGate, HML_MARK } from './policy';
import { couponMillis } from "@/lib/couponPolicy";

export const hmlAdminProjectId = (): string | undefined => {
  try { const id = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '{}').project_id; if (typeof id === 'string' && id) return id; } catch { /* sem credencial legível */ }
  return adminApp.options.projectId;
};

/** Só existe na homologação isolada (mesmo gate do seed). Em produção devolve false sem tocar no banco. */
export const hmlCatalogBootstrapAllowed = () => {
  const env = process.env as Record<string, string | undefined>;
  return hmlBuildEnabled(env) && hmlSeedGate(env, hmlAdminProjectId()).allowed;
};

/** Homologação sem nenhum produto: publica o cardápio fictício. Idempotente; nunca sobrescreve um cadastro. */
export async function ensureHmlCatalog(): Promise<boolean> {
  if (!hmlCatalogBootstrapAllowed()) return false;
  const published = await adminDb.runTransaction(async (tx) => {
    const state = await tx.get(adminDb.doc(HML_CATALOG_STATE));
    if (state.data()?.cleared === true) return false;
    if (!(await tx.get(adminDb.collection('CatalogoProdutos').limit(1))).empty) return false;
    const docs = buildCatalogDocs();
    const current = await tx.getAll(...docs.map((d) => adminDb.doc(d.path)));
    docs.forEach((d, i) => { if (!current[i].exists) tx.set(adminDb.doc(d.path), d.data); });
    tx.delete(adminDb.doc(HML_CATALOG_SNAPSHOT));
    return true;
  });
  if (published) await repairSyntheticOrders();
  return published;
}

const CORRECTIONS_VERSION = 4;
let corrected = false;

/** Ajusta o cardápio fictício que já estava publicado (cartazes com contato real, preço do Bão). Só documentos
 * marcados como fictícios e só enquanto o campo ainda tem o valor antigo: edição feita no Admin fica. */
export async function correctHmlCatalog(): Promise<boolean> {
  // Mesmo gancho da leitura do cardápio; uma falha aqui não impede o resto.
  await adaptLegacyOrders().catch((error) => console.warn('[hml] adequação dos pedidos antigos falhou:', error instanceof Error ? error.message : error));
  if (corrected || !hmlCatalogBootstrapAllowed()) return false;
  const changed = await adminDb.runTransaction(async (tx) => {
    const stateRef = adminDb.doc(HML_CATALOG_STATE);
    const state = await tx.get(stateRef);
    if (Number(state.data()?.corrections) >= CORRECTIONS_VERSION) return false;
    const fixes = hmlCatalogCorrections();
    const current = await tx.getAll(...fixes.map((fix) => adminDb.doc(fix.path)));
    const campaign = new Set(HML_CAMPAIGN_PRODUCTS.map((p) => `CatalogoProdutos/${p.id}`));
    const offers = buildCatalogDocs().filter((d) => campaign.has(d.path));
    const saved = await tx.getAll(...offers.map((d) => adminDb.doc(d.path)));
    const future = await tx.get(adminDb.doc('Cupons/HMLFUTURO'));
    const renewedStart = agedFutureCoupon(future.data(), couponMillis(future.data()?.inicio), Date.now());
    let touched = false;
    // Só num cardápio fictício já publicado, e só o que ainda não existe.
    if (state.exists && state.data()?.cleared !== true) offers.forEach((d, i) => { if (!saved[i].exists) { tx.create(adminDb.doc(d.path), d.data); touched = true; } });
    fixes.forEach((fix, i) => {
      const data = current[i].data();
      if (data?.[HML_MARK] !== true || data[fix.field] !== fix.from) return;
      tx.update(current[i].ref, { [fix.field]: fix.to, ...(fix.field === 'image' ? { thumbImage: '' } : {}) });
      touched = true;
    });
    // Leitura antes das escritas: a transação exige essa ordem.
    if (renewedStart !== null) tx.update(future.ref, { inicio: Timestamp.fromMillis(renewedStart), inicioAnterior: future.data()?.inicio ?? null });
    tx.set(stateRef, { corrections: CORRECTIONS_VERSION }, { merge: true });
    if (touched) tx.delete(adminDb.doc(HML_CATALOG_SNAPSHOT));
    return touched;
  });
  corrected = true;
  return changed;
}

let adapted = false;

/** Adequação única dos pedidos fictícios antigos. A cópia integral do original é gravada na mesma transação,
 * nunca é sobrescrita, e o que foi desfeito não volta a ser aplicado. */
export async function adaptLegacyOrders(): Promise<void> {
  if (adapted || !hmlCatalogBootstrapAllowed()) return;
  await adminDb.runTransaction(async (tx) => {
    const stateRef = adminDb.doc(LEGACY_STATE);
    const state = (await tx.get(stateRef)).data();
    if (state?.reverted === true || Number(state?.version) >= LEGACY_VERSION) return;
    const refs = LEGACY_TARGETS.map((id) => adminDb.doc(`Pedidos/${id}`));
    const orders = await tx.getAll(...refs);
    const copies = await tx.getAll(...LEGACY_TARGETS.map((id) => adminDb.doc(`${LEGACY_BACKUPS}/${id}`)));
    const changed: string[] = [];
    orders.forEach((order, i) => {
      const patch = legacyPatch(order.data());
      if (!patch) return;
      if (!copies[i].exists) tx.create(copies[i].ref, { original: order.data(), savedAt: Timestamp.now(), [HML_MARK]: true });
      tx.update(order.ref, patch);
      changed.push(LEGACY_TARGETS[i]);
    });
    tx.set(stateRef, { version: LEGACY_VERSION, changed, appliedAt: Timestamp.now(), [HML_MARK]: true });
  });
  adapted = true;
}

/** Desfaz só o que a adequação acrescentou; as cópias ficam guardadas como evidência. */
export async function revertLegacyOrders(): Promise<string[]> {
  if (!hmlCatalogBootstrapAllowed()) return [];
  return adminDb.runTransaction(async (tx) => {
    const stateRef = adminDb.doc(LEGACY_STATE);
    const changed = ((await tx.get(stateRef)).data()?.changed ?? []) as string[];
    const orders = changed.length ? await tx.getAll(...changed.map((id) => adminDb.doc(`Pedidos/${id}`))) : [];
    const reverted = orders.filter((order) => order.data()?.sourceSystem === 'dfl_site');
    reverted.forEach((order) => tx.update(order.ref, { sourceSystem: FieldValue.delete() }));
    tx.set(stateRef, { reverted: true, revertedAt: Timestamp.now() }, { merge: true });
    return reverted.map((order) => order.id);
  });
}

/** Pedidos fictícios gravados com a grafia antiga passam à canônica, com datas novas. Só documentos marcados; o dono do pedido é mantido. */
async function repairSyntheticOrders() {
  const now = Date.now();
  for (const order of buildOrders(now, 'hml-demo-customer')) {
    const ref = adminDb.doc(order.path);
    const saved = (await ref.get()).data();
    if (saved?.[HML_MARK] !== true || !['Entrega', 'Retirada'].includes(saved.tipoEntrega)) continue;
    const { userId: _demo, at, ...data } = order.data as Record<string, unknown>;
    const time = Timestamp.fromMillis(at as number);
    await ref.set({ ...saved, ...data, data: time, createdAt: time });
  }
}
