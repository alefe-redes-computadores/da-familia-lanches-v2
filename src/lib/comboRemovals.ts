/** Retiradas por lanche dentro do combo. Não mexe em preço: guarda o que sai de cada unidade e gera,
 * sempre do mesmo jeito, o texto que a cozinha e o Entregas já recebem. Cliente e servidor usam esta regra. */
import type { Product } from "@/data/products";
import type { CatalogRemovableIngredient as RemovableIngredient } from "@/lib/catalogRemovableIngredients";

export type ComboUnit = { unit: number; productId: string; name: string; removable: RemovableIngredient[] };
export type UnitRemoval = { unit: number; removed: string[] };
/** Limite que o servidor de pedidos aceita no recado de um item. */
export const COMBO_NOTE_MAX = 300;

export function comboUnits(product: Product, catalog: readonly Product[]): ComboUnit[] {
  const units: ComboUnit[] = [];
  for (const item of product.bundleItems ?? []) {
    const part = catalog.find((entry) => entry.id === item.productId);
    if (!part || part.category === "bebidas") continue;
    for (let index = 0; index < Math.max(1, Math.trunc(item.quantity || 1)); index += 1)
      units.push({ unit: units.length + 1, productId: part.id, name: part.name, removable: part.removableIngredients ?? [] });
  }
  return units.length > 1 && units.length <= 30 ? units : [];
}

/** Devolve as escolhas em ordem estável, ou null quando algo não existe no combo (nunca descarta em silêncio). */
export function normalizeUnitRemovals(units: readonly ComboUnit[], raw: unknown): UnitRemoval[] | null {
  if (!Array.isArray(raw) || raw.length > 30) return null;
  const chosen = new Map<number, string[]>();
  for (const entry of raw) {
    const record = entry && typeof entry === "object" ? entry as Record<string, unknown> : {};
    const unit = units.find((item) => item.unit === record.unit);
    if (!unit || chosen.has(unit.unit) || !Array.isArray(record.removed)) return null;
    const ids = record.removed.map(String);
    if (!ids.every((id) => unit.removable.some((item) => item.id === id))) return null;
    const ordered = unit.removable.filter((item) => ids.includes(item.id)).map((item) => item.id);
    if (ordered.length) chosen.set(unit.unit, ordered);
  }
  return [...chosen].sort((a, b) => a[0] - b[0]).map(([unit, removed]) => ({ unit, removed }));
}

const list = (words: string[]) => words.length > 1 ? `${words.slice(0, -1).join(", ")} e ${words[words.length - 1]}` : words[0] ?? "";

/** "Lanches 1 e 2 (X-Salada): sem cebola. Lanche 3 (Bacon): sem tomate" */
export function describeUnitRemovals(units: readonly ComboUnit[], choices: readonly UnitRemoval[]): string {
  const groups = new Map<string, { numbers: number[]; name: string; without: string }>();
  for (const choice of choices) {
    const unit = units.find((item) => item.unit === choice.unit);
    if (!unit) continue;
    const labels = unit.removable.filter((item) => choice.removed.includes(item.id)).map((item) => item.label.toLocaleLowerCase("pt-BR"));
    if (!labels.length) continue;
    const without = list(labels.map((label) => `sem ${label}`));
    const key = `${unit.name}|${without}`;
    const group = groups.get(key) ?? { numbers: [], name: unit.name, without };
    group.numbers.push(unit.unit);
    groups.set(key, group);
  }
  const line = (withName: boolean) => [...groups.values()].map((group) =>
    `${group.numbers.length > 1 ? "Lanches" : "Lanche"} ${list(group.numbers.map(String))}${withName ? ` (${group.name})` : ""}: ${group.without}`).join(". ");
  const full = line(true);
  return full.length <= COMBO_NOTE_MAX ? full : line(false);
}
