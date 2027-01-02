/** Fichas de preferência da busca (pranchas ER02/ER09): só as que o cardápio de agora consegue atender. */
type Item = { category: string; price: number; detailsItems?: readonly string[] };
const PREFERENCE = /\s*\b(?:sem cebola|com bacon|ate (?:r\$\s*)?25(?: reais)?|até (?:r\$\s*)?25(?: reais)?)\b/gi;
export const searchBase = (query: string) => query.replace(PREFERENCE, "").replace(/\s+/g, " ").trim();

export function searchPreferences(query: string, products: readonly Item[]): { id: string; label: string; active: boolean; next: string }[] {
  const food = products.filter((item) => !["bebidas", "combos", "promocoes"].includes(item.category));
  const has = (word: string) => food.some((item) => item.detailsItems?.some((line) => line.toLocaleLowerCase("pt-BR").includes(word)));
  const options = [["sem cebola", has("cebola")], ["com bacon", has("bacon")], ["até R$ 25", food.some((item) => item.price <= 25)]] as const;
  const said = query.toLocaleLowerCase("pt-BR"), base = searchBase(query) || "lanche";
  return options.filter(([, possible]) => possible).map(([label]) => {
    const active = said.includes(label.toLocaleLowerCase("pt-BR"));
    return { id: label, label, active, next: active ? base : `${base} ${label}` };
  });
}
