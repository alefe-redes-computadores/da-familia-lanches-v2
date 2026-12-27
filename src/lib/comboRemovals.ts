/** Retiradas por lanche dentro do combo. Não mexe em preço: guarda o que sai de cada unidade e gera,
 * sempre do mesmo jeito, o texto que a cozinha e o Entregas já recebem. Cliente e servidor usam esta regra. */
import type { Product } from "@/data/products";
import type { CatalogRemovableIngredient as RemovableIngredient } from "@/lib/catalogRemovableIngredients";

export type ComboUnit = { unit: number; productId: string; name: string; removable: RemovableIngredient[]; addonIds?: string[] };
export type UnitAddition = { unit: number; added: string[] };
export type UnitRemoval = { unit: number; removed: string[] };
/** Limite que o servidor de pedidos aceita no recado de um item. */
export const COMBO_NOTE_MAX = 300;

export function comboUnits(product: Product, catalog: readonly Product[]): ComboUnit[] {
  const units: ComboUnit[] = [];
  for (const item of product.bundleItems ?? []) {
    const part = catalog.find((entry) => entry.id === item.productId);
    if (!part || part.category === "bebidas") continue;
    for (let index = 0; index < Math.max(1, Math.trunc(item.quantity || 1)); index += 1)
      units.push({ unit: units.length + 1, productId: part.id, name: part.name, removable: part.removableIngredients ?? [], addonIds: part.addonIds });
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

/** O lanche aceita o adicional quando o produto dele não restringe a lista. */
export const unitAccepts = (unit: ComboUnit, addonId: string) => unit.addonIds === undefined || unit.addonIds.includes(addonId);

/** Lanche que recebe cada adicional já cobrado. Nunca atribui mais do que foi comprado (null quando não fecha). */
export function normalizeUnitAdditions(units: readonly ComboUnit[], raw: unknown, bought: readonly { id: string }[]): UnitAddition[] | null {
  if (!Array.isArray(raw) || raw.length > 30) return null;
  const left = new Map<string, number>();
  for (const addon of bought) left.set(addon.id, (left.get(addon.id) ?? 0) + 1);
  const chosen = new Map<number, string[]>();
  for (const entry of raw) {
    const record = entry && typeof entry === "object" ? entry as Record<string, unknown> : {};
    const unit = units.find((item) => item.unit === record.unit);
    if (!unit || chosen.has(unit.unit) || !Array.isArray(record.added)) return null;
    const ids = record.added.map(String).sort();
    for (const id of ids) {
      const remaining = left.get(id) ?? 0;
      // O mesmo lanche pode levar duas porções iguais; o limite é sempre o que foi cobrado.
      if (!remaining || !unitAccepts(unit, id)) return null;
      left.set(id, remaining - 1);
    }
    if (ids.length) chosen.set(unit.unit, ids);
  }
  return [...chosen].sort((a, b) => a[0] - b[0]).map(([unit, added]) => ({ unit, added }));
}

/* Chaves "lanche:+adicional" da tela. Uma autoridade para colocar e tirar porções dos lanches. */
const placedOn = (keys: readonly string[], unit: number, id: string) => keys.filter((key) => key === `${unit}:+${id}`).length;

/** Coloca as porções ainda sem lanche, sempre no lanche que aceita e tem menos. Nunca passa do total comprado. */
export function placeLoosePortions(units: readonly ComboUnit[], keys: readonly string[], id: string, total: number): string[] {
  const next = [...keys];
  const eligible = units.filter((unit) => unitAccepts(unit, id));
  for (let missing = total - next.filter((key) => key.endsWith(`:+${id}`)).length; missing > 0 && eligible.length; missing -= 1) {
    const target = eligible.reduce((best, unit) => placedOn(next, unit.unit, id) < placedOn(next, best.unit, id) ? unit : best);
    next.push(`${target.unit}:+${id}`);
  }
  return next;
}

/** Depois de diminuir a compra, tira das porções colocadas o que passou, do lanche que tem mais. */
export function trimPlacedPortions(keys: readonly string[], id: string, keep: number): string[] {
  const next = [...keys];
  const placed = () => next.filter((key) => key.endsWith(`:+${id}`));
  while (placed().length > Math.max(0, keep)) {
    const count = new Map<string, number>();
    for (const key of placed()) count.set(key, (count.get(key) ?? 0) + 1);
    const most = Math.max(...count.values());
    for (let index = next.length - 1; index >= 0; index -= 1) if (count.get(next[index]) === most) { next.splice(index, 1); break; }
  }
  return next;
}

/** "Lanches 1 e 2 (X-Salada): sem cebola. Lanche 3 (Bacon): sem tomate, com ovo" */
export function describeUnitChoices(units: readonly ComboUnit[], removals: readonly UnitRemoval[], additions: readonly UnitAddition[] = [], addons: readonly { id: string; name: string }[] = []): string {
  const groups = new Map<string, { numbers: number[]; name: string; without: string }>();
  for (const unit of units) {
    const removed = removals.find((choice) => choice.unit === unit.unit)?.removed ?? [];
    const added = additions.find((choice) => choice.unit === unit.unit)?.added ?? [];
    const without = [
      list(unit.removable.filter((item) => removed.includes(item.id)).map((item) => `sem ${item.label.toLocaleLowerCase("pt-BR")}`)),
      list([...new Set(added)].flatMap((id) => { const name = addons.find((addon) => addon.id === id)?.name; const times = added.filter((entry) => entry === id).length; return name ? [`com ${times > 1 ? `${times}× ` : ""}${name.toLocaleLowerCase("pt-BR")}`] : []; })),
    ].filter(Boolean).join(", ");
    if (!without) continue;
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

export const describeUnitRemovals = (units: readonly ComboUnit[], choices: readonly UnitRemoval[]) => describeUnitChoices(units, choices);
