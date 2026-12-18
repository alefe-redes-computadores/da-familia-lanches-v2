// DC06: perfil do visitante so com EVIDENCIA guardada no proprio aparelho (dias distintos de visita).
// Nada aqui identifica a pessoa, vai para o servidor ou decide preco/desconto: so reduz estimulos repetidos.
export type VisitorKind = "new" | "recurring" | "inactive" | "unknown";
export const VISITOR_KEY = "dfl-visitor-v1";
const DAY_MS = 86400000;
export const RECURRING_MIN_DAYS = 2;
export const RECURRING_WINDOW_DAYS = 30;
export const INACTIVE_AFTER_DAYS = 30;
const MAX_DAYS = 60;

const dayOf = (ms: number) => new Date(ms - 3 * 3600000).toISOString().slice(0, 10); // dia em Brasilia

function readDays(): string[] | null {
  try {
    const raw = JSON.parse(localStorage.getItem(VISITOR_KEY) || "null") as { days?: unknown } | null;
    if (!raw || !Array.isArray(raw.days)) return raw === null ? [] : null;
    return raw.days.filter((d): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)).slice(-MAX_DAYS);
  } catch { return null; }
}

export function recordVisit(now: number = Date.now()) {
  try {
    const days = readDays() ?? [];
    const today = dayOf(now);
    if (days[days.length - 1] === today) return;
    localStorage.setItem(VISITOR_KEY, JSON.stringify({ days: [...days, today].slice(-MAX_DAYS) }));
  } catch { /* sem armazenamento: perfil desconhecido */ }
}

// Pura: classifica a partir dos dias registrados ANTES da visita de hoje.
export function classifyVisitor(days: string[] | null, now: number = Date.now()): VisitorKind {
  if (days === null) return "unknown";
  const today = dayOf(now);
  const past = days.filter((d) => d < today);
  if (past.length === 0) return "new";
  const age = (d: string) => Math.floor((Date.parse(today) - Date.parse(d)) / DAY_MS);
  if (age(past[past.length - 1]) > INACTIVE_AFTER_DAYS) return "inactive";
  const recent = new Set(days.filter((d) => age(d) <= RECURRING_WINDOW_DAYS));
  return recent.size >= RECURRING_MIN_DAYS ? "recurring" : "new";
}

// Le o perfil e so entao registra a visita de hoje (a classificacao vale para esta visita).
export function visitorKindAndRecord(now: number = Date.now()): VisitorKind {
  const kind = classifyVisitor(readDays(), now);
  recordVisit(now);
  return kind;
}

// Uma classificacao por carregamento de pagina, compartilhada por quem precisar (e registra a visita uma unica vez).
let pageKind: VisitorKind | null = null;
export function currentVisitorKind(): VisitorKind {
  if (typeof window === "undefined") return "unknown";
  if (pageKind === null) pageKind = visitorKindAndRecord();
  return pageKind;
}
