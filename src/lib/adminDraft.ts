/**
 * Rascunho de formulário do Admin, neste aparelho. Só volta se o registro continua como estava quando a edição
 * começou (`base`): rascunho velho nunca passa por cima de mudança feita depois.
 */
export const DRAFT_TTL_MS = 24 * 3_600_000;
export const draftKey = (name: string) => `dfl-admin-draft:${name}`;

export function packDraft(base: string, value: unknown, now: number): string {
  return JSON.stringify({ at: now, base, value });
}
export function unpackDraft<T>(raw: string | null, base: string, now: number): T | null {
  try {
    const saved = JSON.parse(raw ?? "null") as { at?: unknown; base?: unknown; value?: unknown } | null;
    if (!saved || saved.base !== base || typeof saved.at !== "number" || now - saved.at > DRAFT_TTL_MS || saved.value == null) return null;
    return JSON.stringify(saved.value) === base ? null : (saved.value as T);
  } catch { return null; }
}
export function clearDraft(name: string): void {
  try { window.localStorage.removeItem(draftKey(name)); } catch { /* sem armazenamento */ }
}
