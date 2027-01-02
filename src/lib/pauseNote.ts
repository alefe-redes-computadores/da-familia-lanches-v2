export type PauseNote = { reason: string; returnOn: string };

/** Anotação interna de pausa; devolve null quando não há nada a guardar. */
export function pauseNote(value: unknown): PauseNote | null {
  const data = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const reason = typeof data.reason === "string" ? data.reason.trim().slice(0, 140) : "";
  const day = typeof data.returnOn === "string" ? data.returnOn : "";
  const returnOn = /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(day)) ? day : "";
  return reason || returnOn ? { reason, returnOn } : null;
}

export function pauseNoteLine(note: PauseNote | undefined, today: string): string {
  if (!note) return "";
  const date = note.returnOn ? `${note.returnOn.slice(8)}/${note.returnOn.slice(5, 7)}` : "";
  const back = !date ? "" : note.returnOn < today ? `Volta era ${date}` : `Volta ${date}`;
  return [back, note.reason].filter(Boolean).join(" · ");
}
