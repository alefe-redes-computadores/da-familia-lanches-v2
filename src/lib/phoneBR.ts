/** R85 / Brasil — normalização para exibição e checkout, sem inferir DDD ou número. */
export function phoneLocalDigitsBR(value: string | null | undefined): string {
  const digits = String(value ?? '').replace(/\D/g, '');
  // País 55 somente quando existe DDD + 8/9 dígitos depois dele.
  // Um número local de 11 dígitos iniciado por 55 pode ter DDD 55 legítimo.
  const explicitlyInternational = /^\s*\+\s*55/.test(String(value ?? ''));
  const nationalMask = /^\s*\(/.test(String(value ?? ''));
  const local = digits.startsWith('55') &&
    (explicitlyInternational || (!nationalMask && (digits.length === 12 || digits.length === 13)))
    ? digits.slice(2)
    : digits;
  return local;
}

/** Validação de fronteira: rejeita país diferente, dígitos a mais e dados ambíguos. */
export function phoneCanonicalE164BR(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const raw=value.trim();
  if (!/^(?:\+\s*55\s*)?[\d\s().-]+$/.test(raw)) return null;
  const digits=phoneLocalDigitsBR(raw);
  if (!/^[1-9][0-9][2-9][0-9]{7,8}$/.test(digits)) return null;
  if (/^(\d)\1{7,}$/.test(digits.slice(2))) return null;
  return '+55'+digits;
}
