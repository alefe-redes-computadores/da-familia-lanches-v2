/** Autoridade única da composição contratada (cliente, Admin, impressão, mensagem e integração).
 * Lê somente o que o pedido gravou: nunca consulta o catálogo atual, nunca inventa componente, preço ou
 * distribuição. Dinheiro em centavos inteiros. O que o registro não detalha é dito como não detalhado. */

type Raw = Record<string, unknown>;
const record = (value: unknown): Raw => value && typeof value === "object" ? value as Raw : {};
const list = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const text = (value: unknown) => typeof value === "string" ? value.trim() : "";
const quantityOf = (value: unknown) => { const n = Math.floor(Number(value)); return Number.isFinite(n) && n > 0 ? n : 1; };
/** null quando o registro não traz o valor: ausente nunca vira zero. */
export const centsOf = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
};

export type AddonDistribution = {
  /** "per_unit": todos os lanches levam a mesma quantidade. "by_unit": escolhido lanche a lanche. */
  mode: "per_unit" | "by_unit";
  perUnit: number | null;
  units: number[];
  /** Porções compradas para as quais o registro não diz o lanche. */
  unassigned: number;
  text: string;
};
export type CompositionAddon = { id: string; name: string; quantity: number; unitCents: number | null; lineCents: number | null; distribution: AddonDistribution | null };
export type CompositionComponent = { name: string; quantity: number; drink: boolean };
export type CompositionItem = {
  name: string; quantity: number; unitCents: number | null; baseUnitCents: number | null; baseLineCents: number | null; lineCents: number | null;
  addons: CompositionAddon[]; components: CompositionComponent[]; sandwiches: number; drinks: number; missingComponents: number; note: string;
  /** Como preparar, lanche a lanche, quando o pedido gravou a escolha; vazio em pedido sem esse registro. */
  preparation: PreparationLine[];
  /** O lanche de cada mudança foi lido do recado gravado (pedido antigo). */
  recovered: boolean;
  operationalRecord?: string;
};
export type PreparationLine = {
  key: string; title: string; units: number[]; add: string[]; remove: string[];
  /** Porções e dinheiro dos acréscimos desta linha; unitCents só quando há um preço único. */
  portions: number; unitCents: number | null; costCents: number | null;
};
export type Composition = {
  items: CompositionItem[];
  productsCents: number | null; addonsCents: number | null;
  delivery: { kind: "free" } | { kind: "charged"; cents: number } | { kind: "pickup" } | { kind: "unknown" };
  discountCents: number; coupon: string; totalCents: number | null;
  /** Total gravado menos o que as linhas explicam; diferente de zero é mostrado, nunca escondido. */
  unexplainedCents: number;
};

const places = (numbers: number[]) => numbers.length > 1 ? `${numbers.slice(0, -1).join(", ")} e ${numbers[numbers.length - 1]}` : String(numbers[0]);

/** Só existe distribuição quando o cliente colocou as porções nos lanches; sem registro, nada é afirmado. */
export function addonDistribution(unitAdditions: unknown, addonId: string, bought: number, sandwiches: number): AddonDistribution | null {
  const perLanche = new Map<number, number>();
  for (const entry of list(unitAdditions).map(record)) {
    const unit = Number(entry.unit);
    if (!Number.isInteger(unit) || unit < 1) continue;
    const times = list(entry.added).filter((id) => id === addonId).length;
    if (times) perLanche.set(unit, (perLanche.get(unit) ?? 0) + times);
  }
  const units = [...perLanche.keys()].sort((a, b) => a - b);
  const placed = [...perLanche.values()].reduce((sum, n) => sum + n, 0);
  if (!placed || placed > bought) return null;
  const counts = new Set(perLanche.values());
  const unassigned = bought - placed;
  if (!unassigned && sandwiches > 1 && units.length === sandwiches && counts.size === 1) {
    const perUnit = [...counts][0];
    return { mode: "per_unit", perUnit, units, unassigned: 0, text: `${perUnit} em cada lanche` };
  }
  const where = counts.size === 1
    ? units.length === 1 && [...counts][0] > 1 ? `${[...counts][0]} no lanche ${units[0]}` : `${[...counts][0] > 1 ? `${[...counts][0]} em cada um: ` : ""}${units.length > 1 ? "lanches" : "lanche"} ${places(units)}`
    : units.map((unit) => `${perLanche.get(unit)} no lanche ${unit}`).join(", ");
  return { mode: "by_unit", perUnit: counts.size === 1 ? [...counts][0] : null, units, unassigned, text: unassigned ? `${where}; ${unassigned} sem lanche definido` : where };
}

/** Junta lanches com a mesma mudança, deixa à vista o que difere e diz quais seguem sem alteração. */
function preparationOf(item: Raw, addons: { id: string; name: string; unitCents: number | null }[], sandwiches: number, quantity: number): PreparationLine[] {
  const additions = list(item.unitAdditions).map(record), removals = list(item.unitRemovals).map(record);
  if (!additions.length && !removals.length) return [];
  const names = new Map(list(item.components).map(record).map((part) => [String(part.id ?? ""), text(part.name)]));
  const numbers = [...new Set([...additions, ...removals].map((entry) => Number(entry.unit)).filter((unit) => Number.isSafeInteger(unit) && unit > 0))].sort((a, b) => a - b);
  const groups = new Map<string, { units: number[]; product: string; add: string[]; remove: string[]; prices: (number | null)[] }>();
  for (const unit of numbers) {
    const added = additions.find((entry) => entry.unit === unit), removed = removals.find((entry) => entry.unit === unit);
    const ids = list(added?.added).map(String);
    const add = addons.filter((addon, index) => ids.includes(addon.id) && addons.findIndex((other) => other.id === addon.id) === index)
      .map((addon) => { const times = ids.filter((id) => id === addon.id).length; return times > 1 ? `${times}× ${addon.name}` : addon.name; });
    const prices = ids.map((id) => addons.find((addon) => addon.id === id)?.unitCents ?? null);
    const labels = list(removed?.removedLabels).map(String);
    const remove = list(removed?.removed).map(String).map((id, index) => (labels[index] || id).toLocaleLowerCase("pt-BR"));
    if (!add.length && !remove.length) continue;
    const product = names.get(String(added?.productId ?? removed?.productId ?? "")) ?? "";
    const key = `${add.join("+")}|${remove.join("-")}`;
    const group = groups.get(key);
    if (!group) groups.set(key, { units: [unit], product, add, remove, prices });
    else { group.units.push(unit); group.prices.push(...prices); if (group.product !== product) group.product = ""; }
  }
  const lines: PreparationLine[] = [...groups].map(([key, group]) => ({
    key, units: group.units, add: group.add, remove: group.remove,
    portions: group.prices.length * quantity,
    unitCents: new Set(group.prices).size === 1 ? group.prices[0] : null,
    costCents: group.prices.every((price) => price !== null) ? group.prices.reduce<number>((sum, price) => sum + price!, 0) * quantity : null,
    title: sandwiches > 1 && group.units.length === sandwiches ? `Todos os ${sandwiches} lanches`
      : `${group.units.length > 1 ? "Lanches" : "Lanche"} ${places(group.units)}${group.product ? ` · ${group.product}` : ""}`,
  }));
  if (!lines.length) return [];
  const changed = new Set(lines.flatMap((line) => line.units));
  const rest = Array.from({ length: sandwiches }, (_, index) => index + 1).filter((unit) => !changed.has(unit));
  if (rest.length) lines.push({ key: "same", units: rest, add: [], remove: [], portions: 0, unitCents: null, costCents: 0, title: `${rest.length > 1 ? "Lanches" : "Lanche"} ${places(rest)} sem alterações` });
  return lines;
}

/** O recado gravado começa pela descrição automática por lanche; quando ela já aparece estruturada,
 * sobra só o que o cliente escreveu. Trecho sobre lanche sem registro fica como está. */
function typedNote(note: string, preparation: PreparationLine[]): string {
  const known = new Set(preparation.filter((line) => line.key !== "same").flatMap((line) => line.units));
  let rest = note;
  for (;;) {
    const match = /^Lanches? (\d+(?:(?:, | e )\d+)*)(?: \([^)]*\))?: (?:sem|com) [^.]*(?:\.\s*|$)/.exec(rest);
    if (!match || !match[1].split(/, | e /).every((unit) => known.has(Number(unit)))) return rest.trim();
    rest = rest.slice(match[0].length);
  }
}

/** "Lanche 2 · Uai: + 2× Bacon, sem cebola": a mesma frase na fila, na comanda e na mensagem. */
export const preparationPhrase = (line: PreparationLine) => {
  const changes = [...line.add.map((name) => `+ ${name}${line.units.length > 1 ? " em cada" : ""}`), ...(line.remove.length ? [`sem ${line.remove.join(", ")}`] : [])];
  return changes.length ? `${line.title}: ${changes.join(", ")}` : line.title;
};
/** O que vem dentro da linha, como foi gravado: o que sai da cozinha e a bebida que não pode ficar para trás. */
export const contentsLine = (raw: unknown): string => list(record(raw).components).map(record)
  .flatMap((part) => { const name = text(part.name), total = Math.floor(Number(part.quantity)); return name && total > 0 ? [`${total}× ${name}`] : []; }).join(" · ");
/** Duas linhas com o mesmo nome (dois combos montados diferente) ganham "1 de 2", para ninguém trocar um pelo outro. */
export const distinctName = (names: readonly string[], index: number): string => {
  const same = names.filter((name) => name === names[index]).length;
  return same > 1 ? `${names[index]} (${names.slice(0, index + 1).filter((name) => name === names[index]).length} de ${same})` : names[index] ?? "";
};
/** Combo sem o que vem dentro, ou com parte da composição perdida. */
export const missingComposition = (raw: unknown): boolean => {
  const item = record(raw);
  // O que a loja registrou depois de falar com o cliente passa a valer como o conteúdo da linha.
  if (text(record(item.registroOperacional).texto)) return false;
  return Number(item.compositionMissingCount) > 0 || (/^combo\b/i.test(text(item.name ?? item.nome)) && !list(item.components).length);
};
/** O que a cozinha precisa fazer numa linha do pedido: lanche a lanche quando há registro, senão os adicionais. */
export const kitchenLines = (raw: unknown): string[] => {
  const item = composeItem(raw);
  const lines = item.preparation.length ? [...item.preparation.filter((line) => line.key !== "same").map(preparationPhrase), ...unplacedPhrases(item)] : item.addons.map((addon) => `+ ${addonPhrase(addon)}`);
  // Falta de registro aparece na própria linha, em qualquer tela: silêncio pareceria "sem nada de diferente".
  const noted = text(record(record(raw).registroOperacional).texto);
  if (noted) return [`Registrado pela loja: ${noted}`, ...lines];
  return missingComposition(raw) ? ["Composição não registrada: confirme com o cliente", ...lines] : lines;
};
/** Porções cobradas que o registro não coloca em lanche nenhum. */
export const unplacedPhrases = (item: CompositionItem) => item.preparation.length
  ? item.addons.flatMap((addon) => { const left = addon.distribution ? addon.distribution.unassigned : addon.quantity; return left > 0 ? [`Sem lanche definido: + ${left > 1 ? `${left}× ` : ""}${addon.name}`] : []; })
  : [];

/** Pedido antigo sem o registro lanche a lanche: quando o recado automático do próprio pedido diz o lanche e a conta
 * fecha exatamente com o que foi cobrado, o destino é lido dele. Qualquer nome desconhecido ou porção a mais ou a
 * menos deixa tudo como está, para uma pessoa conferir. O registro original nunca é alterado. */
export function recoveredChoices(raw: unknown): { unitAdditions: { unit: number; added: string[] }[]; unitRemovals: { unit: number; removed: string[]; removedLabels: string[] }[] } | null {
  const item = record(raw);
  if (list(item.unitAdditions).length || list(item.unitRemovals).length) return null;
  const bought = new Map<string, { id: string; count: number }>();
  for (const entry of list(item.selectedAddons ?? item.adicionais)) {
    const addon = record(entry), name = typeof entry === "string" ? entry.trim() : text(addon.name ?? addon.nome);
    if (!name) continue;
    const key = name.toLocaleLowerCase("pt-BR"), found = bought.get(key);
    if (found) found.count += 1; else bought.set(key, { id: text(addon.id) || `legacy-${name}`, count: 1 });
  }
  const added = new Map<number, string[]>(), removed = new Map<number, string[]>(), used = new Map<string, number>();
  let rest = text(item.observation ?? item.observacao);
  for (;;) {
    const match = /^Lanches? (\d+(?:(?:, | e )\d+)*)(?: \([^)]*\))?: ((?:sem|com) [^.]*)(?:\.\s*|$)/.exec(rest);
    if (!match) break;
    const units = match[1].split(/, | e /).map(Number);
    for (const change of match[2].split(/, | e (?=(?:sem|com) )/)) {
      const without = /^sem (.+)$/.exec(change);
      if (without) { for (const unit of units) removed.set(unit, [...(removed.get(unit) ?? []), without[1]]); continue; }
      const extra = /^com (?:(\d+)× )?(.+)$/.exec(change);
      const addon = extra ? bought.get(extra[2]) : undefined;
      if (!extra || !addon) return null;
      const times = Number(extra[1] ?? 1);
      for (const unit of units) { added.set(unit, [...(added.get(unit) ?? []), ...Array<string>(times).fill(addon.id)]); used.set(addon.id, (used.get(addon.id) ?? 0) + times); }
    }
    rest = rest.slice(match[0].length);
  }
  // Só retirada no recado: ele já diz tudo e fica como está; o que se recupera é o destino do que foi cobrado.
  if (!added.size) return null;
  if ([...bought.values()].some((addon) => used.get(addon.id) !== addon.count)) return null;
  return {
    unitAdditions: [...added].map(([unit, ids]) => ({ unit, added: ids })),
    unitRemovals: [...removed].map(([unit, labels]) => ({ unit, removed: labels, removedLabels: labels })),
  };
}
const withRecovered = (raw: unknown): { item: Raw; recovered: boolean } => {
  const found = recoveredChoices(raw);
  return { item: found ? { ...record(raw), ...found } : record(raw), recovered: Boolean(found) };
};

/** Sacola e checkout leem a mesma composição do pedido: lanche a lanche quando há escolha, senão os adicionais.
 * `note` traz só o que o cliente escreveu; a descrição automática já está nas linhas. */
export function clientLines(raw: unknown, units: readonly { unit: number; removable: readonly { id: string; label: string }[] }[]): { lines: string[]; note: string } {
  const item = record(raw);
  const unitRemovals = list(item.unitRemovals).map(record).map((entry) => {
    const removable = units.find((unit) => unit.unit === Number(entry.unit))?.removable ?? [];
    return { ...entry, removedLabels: list(entry.removed).map((id) => removable.find((part) => part.id === id)?.label ?? String(id)) };
  });
  const view = composeItem({ ...item, components: [], unitRemovals }, units.length);
  if (!view.preparation.length) return { lines: [], note: view.note };
  return { lines: [...view.preparation.map(preparationPhrase), ...unplacedPhrases(view)], note: view.note };
}
export function composeItem(raw: unknown, sandwichesPerItem?: number): CompositionItem {
  const { item, recovered } = withRecovered(raw);
  const quantity = quantityOf(item.quantity ?? item.qtd ?? item.quantidade);
  const unitCents = centsOf(item.price ?? item.preco ?? item.unitPrice);
  const missingComponents = Math.max(0, Math.floor(Number(item.compositionMissingCount)) || 0);
  const components = list(item.components).map(record).flatMap((part) => {
    const name = text(part.name); const total = Math.floor(Number(part.quantity));
    return name && total > 0 ? [{ name, quantity: total, drink: text(part.category) === "bebidas" }] : [];
  });
  // As quantidades gravadas são da linha inteira; por item é a divisão exata.
  const perItem = (drink: boolean) => components.filter((part) => part.drink === drink).reduce((sum, part) => sum + part.quantity / quantity, 0);
  const counted = perItem(false);
  const sandwiches = sandwichesPerItem ?? (!missingComponents && Number.isInteger(counted) ? counted : 0);

  const grouped = new Map<string, { id: string; name: string; quantity: number; unitCents: number | null }>();
  list(item.selectedAddons ?? item.adicionais).forEach((entry) => {
    const addon = record(entry);
    const name = typeof entry === "string" ? entry.trim() : text(addon.name ?? addon.nome);
    if (!name) return;
    const id = text(addon.id) || `legacy-${name}`;
    // Zero preenchido na leitura de pedido antigo não é preço: fica desconhecido.
    const recorded = typeof entry === "string" ? null : centsOf(addon.price ?? addon.preco);
    const price = recorded === 0 && id.startsWith("legacy-") ? null : recorded;
    const key = `${id}|${price}`;
    const found = grouped.get(key);
    if (found) found.quantity += 1; else grouped.set(key, { id, name, quantity: 1, unitCents: price });
  });
  const addons: CompositionAddon[] = [...grouped.values()].map((addon) => ({
    ...addon, lineCents: addon.unitCents === null ? null : addon.unitCents * addon.quantity * quantity,
    distribution: addonDistribution(item.unitAdditions, addon.id, addon.quantity, sandwiches),
  }));

  const addonUnit = addons.every((addon) => addon.unitCents !== null) ? addons.reduce((sum, addon) => sum + addon.unitCents! * addon.quantity, 0) : null;
  // O preço gravado já inclui os adicionais; sem o preço deles não dá para separar a base.
  const baseUnitCents = unitCents === null || addonUnit === null || addonUnit > unitCents ? null : unitCents - addonUnit;
  const preparation = preparationOf(item, addons, sandwiches, quantity);
  return {
    name: text(item.name ?? item.nome) || "Item", quantity, unitCents, baseUnitCents,
    baseLineCents: baseUnitCents === null ? null : baseUnitCents * quantity,
    lineCents: unitCents === null ? null : unitCents * quantity,
    addons, components, sandwiches, drinks: perItem(true), missingComponents,
    note: preparation.length ? typedNote(text(item.observation ?? item.observacao), preparation) : text(item.observation ?? item.observacao),
    preparation, recovered,
    ...(text(record(item.registroOperacional).texto) ? { operationalRecord: text(record(item.registroOperacional).texto) } : {}),
  };
}

const sumOrNull = (values: Array<number | null>) => values.every((value) => value !== null) ? values.reduce<number>((sum, value) => sum + value!, 0) : null;

export function composeOrder(raw: unknown): Composition {
  const order = record(raw);
  const source = Array.isArray(order.itens) ? order.itens : Array.isArray(order.items) ? order.items : list(order.itensObj);
  const items = source.filter((item) => text(record(item).name ?? record(item).nome)).map((item) => composeItem(item));
  const pickup = fulfillmentOf(order.tipoEntrega) === "pickup";
  const fee = centsOf(order.taxaEntrega);
  const delivery: Composition["delivery"] = pickup ? { kind: "pickup" } : fee === null ? { kind: "unknown" } : fee === 0 ? { kind: "free" } : { kind: "charged", cents: fee };
  const discountCents = centsOf(order.desconto) ?? 0;
  const totalCents = centsOf(order.total);
  const lines = sumOrNull(items.map((item) => item.lineCents));
  const explained = lines === null || delivery.kind === "unknown" ? null : lines + (delivery.kind === "charged" ? delivery.cents : 0) - discountCents;
  return {
    items, delivery, discountCents, coupon: text(order.cupom), totalCents,
    productsCents: sumOrNull(items.map((item) => item.baseLineCents)),
    addonsCents: sumOrNull(items.flatMap((item) => item.addons.map((addon) => addon.lineCents))),
    unexplainedCents: totalCents === null || explained === null ? 0 : totalCents - Math.max(0, explained),
  };
}

export const moneyFromCents = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** "4× Hambúrguer (1 em cada lanche)": a mesma frase em impressão, mensagem e listas. */
export const addonPhrase = (addon: CompositionAddon) =>
  `${addon.quantity > 1 ? `${addon.quantity}× ` : ""}${addon.name}${addon.distribution ? ` (${addon.distribution.text})` : ""}`;

/** Composição estruturada de uma linha com escolhas por lanche. Vale para CADA um dos `quantity` combos.
 * É a autoridade para quem consome o pedido; o recado em texto é só a projeção legível. Sem dado gravado,
 * não há composição: nada é inferido nem distribuído por conta própria. */
export type UnitComposition = {
  version: 1;
  sandwichesPerCombo: number;
  units: { unit: number; productId: string; name: string; added: { id: string; name: string; quantity: number; unitPriceCents: number | null }[]; removed: { id: string; label: string }[] }[];
  /** Porções cobradas sem lanche definido (pedidos antigos ou caminhos sem escolha). Nunca presumir distribuição. */
  unassigned: { id: string; name: string; quantity: number; unitPriceCents: number | null }[];
};

export function unitComposition(value: unknown): UnitComposition | null {
  const { item } = withRecovered(value);
  const additions = list(item.unitAdditions).map(record), removals = list(item.unitRemovals).map(record);
  const lineQuantity = Math.max(1, Math.trunc(Number(item.quantity ?? item.quantidade) || 1));
  const components = list(item.components).map(record).filter((part) => String(part.category ?? "") !== "bebidas");
  const sandwichesPerCombo = Math.round(components.reduce((sum, part) => sum + (Number(part.quantity) || 0), 0) / lineQuantity);
  const addons = composeItem(value).addons;
  if (!additions.length && !removals.length && !(sandwichesPerCombo > 1 && addons.length)) return null;
  const nameOf = (productId: string) => String(components.find((part) => part.id === productId)?.name ?? "");
  const numbers = [...new Set([...additions, ...removals].map((entry) => Number(entry.unit)).filter((unit) => Number.isSafeInteger(unit) && unit > 0))].sort((a, b) => a - b);
  const placed = new Map<string, number>();
  const units = numbers.map((unit) => {
    const added = additions.find((entry) => entry.unit === unit), removed = removals.find((entry) => entry.unit === unit);
    const productId = String(added?.productId ?? removed?.productId ?? "");
    const labels = list(removed?.removedLabels).map(String);
    const counts = new Map<string, number>();
    for (const id of list(added?.added).map(String)) { counts.set(id, (counts.get(id) ?? 0) + 1); placed.set(id, (placed.get(id) ?? 0) + 1); }
    return {
      unit, productId, name: nameOf(productId),
      added: [...counts].map(([id, quantity]) => { const addon = addons.find((entry) => entry.id === id); return { id, name: addon?.name ?? "", quantity, unitPriceCents: addon?.unitCents ?? null }; }),
      removed: list(removed?.removed).map(String).map((id, index) => ({ id, label: labels[index] ?? "" })),
    };
  });
  const unassigned = addons.flatMap((addon) => {
    const left = addon.quantity - (placed.get(addon.id) ?? 0);
    return left > 0 ? [{ id: addon.id, name: addon.name, quantity: left, unitPriceCents: addon.unitCents }] : [];
  });
  return { version: 1, sandwichesPerCombo, units, unassigned };
}import { fulfillmentOf } from "./fulfillment";
