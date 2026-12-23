import 'server-only';
import { adminApp, adminDb } from '@/lib/integration/server/admin';
import { buildCatalogDocs, HML_CATALOG_SNAPSHOT, HML_CATALOG_STATE } from './catalog';
import { hmlBuildEnabled, hmlSeedGate } from './policy';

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
  return adminDb.runTransaction(async (tx) => {
    const state = await tx.get(adminDb.doc(HML_CATALOG_STATE));
    if (state.data()?.cleared === true) return false;
    if (!(await tx.get(adminDb.collection('CatalogoProdutos').limit(1))).empty) return false;
    const docs = buildCatalogDocs();
    const current = await tx.getAll(...docs.map((d) => adminDb.doc(d.path)));
    docs.forEach((d, i) => { if (!current[i].exists) tx.set(adminDb.doc(d.path), d.data); });
    tx.delete(adminDb.doc(HML_CATALOG_SNAPSHOT));
    return true;
  });
}
