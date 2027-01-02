/** Autoridade proprietária principal confirmada. */
export const OWNER_ADMIN_EMAIL = "alefejohsefe@gmail.com";

/**
 * Contas administrativas legadas mantidas até confirmação expressa do proprietário
 * para revogação. Não adicionar novas contas diretamente fora desta fonte canônica.
 */
export const LEGACY_ADMIN_EMAILS = [
  "kalebhstanley650@gmail.com",
  "contato@dafamilialanches.com.br",
  "carols2maite@gmail.com",
  "degustbolosnopote@gmail.com",
  "viniciusrdefreitas@gmail.com",
] as const;

export const ADMIN_EMAILS = [
  OWNER_ADMIN_EMAIL,
  ...LEGACY_ADMIN_EMAILS,
] as const;

export function isOwnerAdminEmail(email: unknown): boolean {
  return String(email ?? "").trim().toLowerCase() === OWNER_ADMIN_EMAIL;
}

export function isAdminEmail(email: unknown): boolean {
  const normalized = String(email ?? "").trim().toLowerCase();
  return ADMIN_EMAILS.some((item) => item === normalized);
}
