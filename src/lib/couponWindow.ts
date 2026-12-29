/** O que a vitrine pública pode oferecer agora: já começou, não venceu e tem valor. O checkout continua
 * conferindo o cadastro atual; aqui só se decide o que mostrar e por quanto tempo a borda pode guardar. */
type Dated = { value?: unknown; startsAt: number | null; expiresAt: number | null };

export function offerableNow<T extends Dated>(items: readonly T[], now: number, maxSeconds: number): { items: T[]; seconds: number } {
  const current = items.filter((item) => Number(item.value) > 0 && (item.startsAt === null || item.startsAt <= now) && (item.expiresAt === null || item.expiresAt >= now));
  // Próxima virada: um cupom começa ou o que está no ar vence (o vencimento é inclusivo).
  const turns = items.flatMap((item) => [item.startsAt, item.expiresAt === null ? null : item.expiresAt + 1]).filter((at): at is number => at !== null && at > now);
  const seconds = turns.length ? Math.min(maxSeconds, Math.floor((Math.min(...turns) - now) / 1000)) : maxSeconds;
  return { items: current, seconds };
}
