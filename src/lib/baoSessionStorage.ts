/** Regras puras da conversa guardada na aba: o que entra, por quanto tempo vale e para quem volta. */
export const BAO_SESSION_MINUTES = 120;
const MAX_TURNS = 20;
const KEPT = ["turns", "ordersAsked"] as const;

export function serializeBaoSession(values: Record<string, unknown>, owner: string, now: number): string | null {
  const turns = values.turns;
  if (!Array.isArray(turns) || !turns.length) return null;
  const kept = Object.fromEntries(KEPT.flatMap((key) => values[key] === undefined ? [] : [[key, key === "turns" ? turns.slice(-MAX_TURNS) : values[key]]]));
  return JSON.stringify({ v: 1, owner, savedAt: now, values: kept });
}

/** Só devolve para o mesmo dono (conversa de visitante também segue para quem entrar na conta) e dentro do prazo. */
export function restoreBaoSession(raw: string | null, owner: string, now: number): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw) as { v?: unknown; owner?: unknown; savedAt?: unknown; values?: Record<string, unknown> };
    if (saved?.v !== 1 || (saved.owner !== owner && saved.owner !== "guest")) return null;
    if (typeof saved.savedAt !== "number" || now - saved.savedAt > BAO_SESSION_MINUTES * 60_000 || saved.savedAt > now + 60_000) return null;
    const turns = saved.values?.turns;
    if (!Array.isArray(turns) || !turns.every((turn) => turn && typeof turn === "object" && typeof turn.id === "number" && typeof turn.kind === "string" && typeof turn.text === "string" && turn.ctx && Array.isArray(turn.ctx.terms) && Array.isArray(turn.ctx.excluded))) return null;
    return Object.fromEntries(KEPT.flatMap((key) => saved.values?.[key] === undefined ? [] : [[key, saved.values[key]]]));
  } catch { return null; }
}
