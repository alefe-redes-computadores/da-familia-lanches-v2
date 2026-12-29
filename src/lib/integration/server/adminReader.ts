import "server-only";
import { adminApp, adminDb } from "./admin";
import { isAdminEmail } from "@/lib/adminAuthorization";
import { HML_ADMINS_COLLECTION, HML_REVOKED_COLLECTION, hmlAdminActive, hmlAdminEnvironment, hmlAdminIdentity, normalizeAdminEmail, type AdminClaims } from "@/lib/hmlAdmin";

function adminProjectId(): string | undefined {
  try { const id = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "{}").project_id; if (id) return String(id); } catch { /* cai no app */ }
  return adminApp.options.projectId;
}

/**
 * Pode AVANÇAR pedidos (aceite e etapas): administradores permanentes, ou conta de teste liberada na homologação
 * (decisão do dono em 28/12/2026). Vale só para `orders/accept` e `orders/stage`; em produção é só a lista permanente.
 */
export const isOrderOperator = (claims: AdminClaims & { uid?: string }) => isAdminReader(claims);

/**
 * Pode CONFERIR e TROCAR o momento do Pix: administradores permanentes, ou conta de teste liberada na homologação
 * (mandato do dono em 29/12/2026, "autoridade Pix restrita ao ambiente HML"). Em produção é só a lista permanente.
 * A conta de teste nunca dispara aviso ao cliente.
 */
export const isPixOperator = (claims: AdminClaims & { uid?: string }) => isAdminReader(claims);

/**
 * Pode LER superfícies do Admin: administradores permanentes, ou conta de teste liberada na homologação.
 * Use somente em leituras. Rotas que gravam ou têm efeito externo continuam exigindo `isAdminEmail`.
 */
export async function isAdminReader(claims: AdminClaims & { uid?: string }): Promise<boolean> {
  if (isAdminEmail(claims.email)) return true;
  if (!hmlAdminEnvironment(process.env as Record<string, string | undefined>, adminProjectId()) || !hmlAdminIdentity(claims)) return false;
  const snap = await adminDb.doc(`${HML_ADMINS_COLLECTION}/${normalizeAdminEmail(claims.email)}`).get();
  if (!hmlAdminActive(snap.data()) || !claims.uid) return false;
  return !(await adminDb.doc(`${HML_REVOKED_COLLECTION}/${claims.uid}`).get()).exists;
}
