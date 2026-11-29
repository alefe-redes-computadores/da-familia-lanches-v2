/** R85 / Brasil — normalização para exibição e checkout, sem inferir DDD ou número. */
export function phoneLocalDigitsBR(value: string | null | undefined): string {
  const digits = String(value ?? '').replace(/\D/g, '');
  // País 55 somente quando existe DDD + 8/9 dígitos depois dele.
  // Um número local de 11 dígitos iniciado por 55 pode ter DDD 55 legítimo.
  const explicitlyInternational = /^\s*\+\s*55/.test(String(value ?? ''));
  const local = digits.startsWith('55') &&
    (explicitlyInternational || digits.length === 12 || digits.length === 13)
    ? digits.slice(2)
    : digits;
  return local.slice(0, 11);
}
