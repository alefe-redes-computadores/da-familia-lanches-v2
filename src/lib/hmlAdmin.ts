// Contas de teste com acesso ao Admin — SOMENTE na homologação. Sem imports de servidor: testável.
// Autoridade: documento hml_admins/{e-mail} no Firebase de homologação, escrito só pelo proprietário e revogável a qualquer momento.
// Em produção nada muda: a lista permanente de administradores continua sendo a única.
import { HML_FIREBASE_PROJECT_ID, hasProductiveIntegration } from "@/lib/hmlSeed/policy";

export const HML_ADMINS_COLLECTION = "hml_admins";
/** Bloqueio imediato por UID, o mesmo do Entregas: documento existente = sem acesso. */
export const HML_REVOKED_COLLECTION = "hml_revoked_uids";
export const normalizeAdminEmail = (email: unknown) => String(email ?? "").trim().toLowerCase();

/** O servidor está mesmo na homologação isolada? Falha fechado. */
export function hmlAdminEnvironment(env: Record<string, string | undefined>, adminProjectId: string | undefined): boolean {
  return Boolean(env.NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION)
    && env.NEXT_PUBLIC_FIREBASE_PROJECT_ID === HML_FIREBASE_PROJECT_ID
    && adminProjectId === HML_FIREBASE_PROJECT_ID
    && !hasProductiveIntegration(env);
}

export type AdminClaims = { email?: string; email_verified?: boolean; firebase?: { sign_in_provider?: string } };
/** Identidade exigida: Google, com e-mail verificado. */
export const hmlAdminIdentity = (claims: AdminClaims) =>
  claims.email_verified === true && claims.firebase?.sign_in_provider === "google.com" && normalizeAdminEmail(claims.email).includes("@");
export const hmlAdminActive = (data: unknown) => Boolean(data && typeof data === "object" && (data as { active?: unknown }).active === true);
