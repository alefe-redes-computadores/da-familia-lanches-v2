/** Buscas salvas do Admin: só o que a pessoa mandou guardar, neste aparelho. Telefone, CEP e documento não são guardados. */
export const SAVED_SEARCHES_KEY = "dfl-admin-saved-searches";
export const MAX_SAVED_SEARCHES = 6;
const key = (value: string) => value.trim().toLocaleLowerCase("pt-BR");

export function canSaveSearch(term: string): boolean {
  const text = term.trim();
  return text.length >= 2 && text.length <= 40 && text.replace(/\D/g, "").length < 8 && !text.includes("@");
}
export function readSavedSearches(raw: string | null): string[] {
  try {
    const list: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(list) ? list.filter((item): item is string => typeof item === "string" && canSaveSearch(item)).slice(0, MAX_SAVED_SEARCHES) : [];
  } catch { return []; }
}
export const addSavedSearch = (list: readonly string[], term: string): string[] =>
  canSaveSearch(term) ? [term.trim(), ...list.filter((item) => key(item) !== key(term))].slice(0, MAX_SAVED_SEARCHES) : [...list];
export const removeSavedSearch = (list: readonly string[], term: string): string[] => list.filter((item) => key(item) !== key(term));
export const isSavedSearch = (list: readonly string[], term: string): boolean => list.some((item) => key(item) === key(term));
