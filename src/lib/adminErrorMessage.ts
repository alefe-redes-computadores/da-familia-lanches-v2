/** O Admin nunca mostra código interno nem erro em inglês: a frase própria passa; o resto vira linguagem de loja. */
export function adminErrorMessage(error: unknown, fallback: string): string {
  const text = error instanceof Error ? error.message.trim() : "";
  const code = String((error as { code?: unknown } | null)?.code ?? "");
  if (/permission-denied|insufficient permissions|PERMISSION/i.test(`${code} ${text}`)) return "Seu acesso não permite esta ação agora. Entre novamente no Admin.";
  if (/failed to fetch|networkerror|network request|load failed|unavailable|offline|timeout/i.test(`${code} ${text}`)) return "Sem conexão agora. Confira a internet e tente de novo.";
  // Só é nossa a frase em português: tem espaço, começa em maiúscula e não é um identificador.
  // Sem ponto final, só passa com acento: "Quota exceeded for project" não é frase nossa.
  const own = /^[A-ZÀ-Ú][^_{}<>]*\s[^_{}<>]*$/.test(text) && /[.!?]$|[áàâãéêíóôõúç]/i.test(text) && !/\b(error|invalid|failed|undefined|null|cannot|unexpected)\b/i.test(text);
  return own ? text : fallback;
}
