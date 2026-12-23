/** Regras puras da conversa guardada no aparelho: o que entra, por quanto tempo vale e para quem volta. */
export const BAO_GUEST_MINUTES = 120;
export const BAO_ACCOUNT_MINUTES = 24 * 60;
const MAX_TURNS = 20;
const MAX_CHARS = 60_000;
const KEPT = ["turns", "ordersAsked"] as const;

export const baoTtlMinutes = (owner: string) => owner === "guest" ? BAO_GUEST_MINUTES : BAO_ACCOUNT_MINUTES;
/** Telefone, CPF, cartão, CEP e e-mail digitados na conversa não precisam ficar no aparelho. */
export const redactPersonal = (text: string) => text
  .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "[e-mail]")
  .replace(/\d(?:[\s().-]?\d){7,}/g, "[número]");

export function serializeBaoSession(values: Record<string, unknown>, owner: string, now: number): string | null {
  const turns = values.turns;
  if (!Array.isArray(turns) || !turns.length) return null;
  const clean = turns.slice(-MAX_TURNS).map((turn) => turn && typeof turn.text === "string" ? { ...turn, text: redactPersonal(turn.text) } : turn);
  const kept = Object.fromEntries(KEPT.flatMap((key) => values[key] === undefined ? [] : [[key, key === "turns" ? clean : values[key]]]));
  const raw = JSON.stringify({ v: 1, owner, savedAt: now, values: kept }, (_key, value) => typeof value === "string" ? redactPersonal(value) : value);
  return raw.length > MAX_CHARS ? null : raw;
}

/** Só devolve para o mesmo dono (conversa de visitante também segue para quem entrar na conta) e dentro do prazo. */
export function restoreBaoSession(raw: string | null, owner: string, now: number): Record<string, unknown> | null {
  if (!raw || raw.length > MAX_CHARS) return null;
  try {
    const saved = JSON.parse(raw) as { v?: unknown; owner?: unknown; savedAt?: unknown; values?: Record<string, unknown> };
    if (saved?.v !== 1 || typeof saved.owner !== "string" || (saved.owner !== owner && saved.owner !== "guest")) return null;
    if (typeof saved.savedAt !== "number" || now - saved.savedAt > baoTtlMinutes(saved.owner) * 60_000 || saved.savedAt > now + 60_000) return null;
    const turns = saved.values?.turns;
    if (!Array.isArray(turns) || !turns.every((turn) => turn && typeof turn === "object" && typeof turn.id === "number" && typeof turn.kind === "string" && typeof turn.text === "string" && turn.ctx && Array.isArray(turn.ctx.terms) && Array.isArray(turn.ctx.excluded))) return null;
    return Object.fromEntries(KEPT.flatMap((key) => saved.values?.[key] === undefined ? [] : [[key, saved.values[key]]]));
  } catch { return null; }
}
