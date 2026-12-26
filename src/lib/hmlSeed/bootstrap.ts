import 'server-only';
import { Timestamp } from 'firebase-admin/firestore';
import { adminApp, adminDb } from '@/lib/integration/server/admin';
import { buildCatalogDocs, hmlCatalogCorrections, HML_CATALOG_SNAPSHOT, HML_CATALOG_STATE } from './catalog';
import { buildOrders, hmlBuildEnabled, hmlSeedGate, HML_MARK } from './policy';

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

const CORRECTIONS_VERSION = 2;
let corrected = false;

/** Ajusta o cardápio fictício que já estava publicado (cartazes com contato real, preço do Bão). Só documentos
 * marcados como fictícios e só enquanto o campo ainda tem o valor antigo: edição feita no Admin fica. */
export async function correctHmlCatalog(): Promise<boolean> {
  if (corrected || !hmlCatalogBootstrapAllowed()) return false;
  const changed = await adminDb.runTransaction(async (tx) => {
    const stateRef = adminDb.doc(HML_CATALOG_STATE);
    const state = await tx.get(stateRef);
    if (Number(state.data()?.corrections) >= CORRECTIONS_VERSION) return false;
    const fixes = hmlCatalogCorrections();
    const current = await tx.getAll(...fixes.map((fix) => adminDb.doc(fix.path)));
    let touched = false;
    fixes.forEach((fix, i) => {
      const data = current[i].data();
      if (data?.[HML_MARK] !== true || data[fix.field] !== fix.from) return;
      tx.update(current[i].ref, { [fix.field]: fix.to, ...(fix.field === 'image' ? { thumbImage: '' } : {}) });
      touched = true;
    });
    tx.set(stateRef, { corrections: CORRECTIONS_VERSION }, { merge: true });
    if (touched) tx.delete(adminDb.doc(HML_CATALOG_SNAPSHOT));
    return touched;
  });
  corrected = true;
  return changed;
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
