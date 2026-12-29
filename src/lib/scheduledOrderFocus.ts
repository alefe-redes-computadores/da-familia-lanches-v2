/** Passado este tempo do horário combinado, o agendamento venceu: a cozinha só avança com um novo horário.
 * Cobre o atraso dentro do mesmo atendimento sem deixar o pedido de um dia ser preparado no outro. */
export const SCHEDULE_EXPIRY_MS = 6 * 60 * 60 * 1000;
export function isExpiredSchedule(scheduledFor: unknown, now: number): boolean {
  const stamp = typeof scheduledFor === "string" ? Date.parse(scheduledFor) : Number.NaN;
  return Number.isFinite(stamp) && now - stamp > SCHEDULE_EXPIRY_MS;
}

/** V89 R3 — somente apresentação; não muda status nem consulta backend. */
export function isOverdueScheduledOrder(status: string, scheduledFor: unknown, now: number): boolean {
  if (status !== "Agendado" || typeof scheduledFor !== "string" || !Number.isFinite(now)) return false;
  const stamp = Date.parse(scheduledFor);
  return Number.isFinite(stamp) && stamp <= now;
}
