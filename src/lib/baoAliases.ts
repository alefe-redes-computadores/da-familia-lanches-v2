/** Apelidos aprendidos: folha sem dependências, usada pelo conhecimento e pelo aprendizado (sem ciclo de módulos). */
import type { BaoKnowledge } from "@/lib/baoKnowledge";

export const plainTerm = (value: unknown) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export const has = (text: string, term: string) => Boolean(term) && ` ${text} `.includes(` ${term} `);

export function applyAliases(text: string, knowledge: BaoKnowledge | null | undefined): string {
  let said = plainTerm(text), changed = false;
  for (const alias of knowledge?.aliases ?? []) {
    if (!alias.active || !has(said, alias.term)) continue;
    said = ` ${said} `.replace(` ${alias.term} `, ` ${plainTerm(alias.target)} `).trim();
    changed = true;
  }
  return changed ? said : text;
}
