/**
 * Sugestão de componentes de um combo a partir do nome (ou da descrição).
 * Ex.: "3 Trem + 1 Fanta 1L" -> 3× Trem e 1× Fanta 1L.
 * Só sugere produtos base (lanches, bebidas...). Nunca sugere outro combo,
 * nem bebida que o texto não cita.
 */
export type SuggestProduct = {
  id: string;
  name: string;
  category?: string;
  disponivel?: boolean;
  bundleItems?: ReadonlyArray<unknown> | null;
};

export type ComboSuggestion = {
  productId: string;
  quantity: number;
  name: string;
};

export type ComboSuggestionResult = {
  items: ComboSuggestion[];
  /** Pedaços do texto que não viraram produto (para perguntar ao dono). */
  unmatched: string[];
  /** De onde veio: nome do combo ou descrição. */
  source: "nome" | "descricao" | null;
};

const COMBO_CATEGORIES = new Set(["promocoes", "combos"]);
const NOISE = new Set(["burger", "burgers", "hamburguer", "hamburgueres", "lanche", "lanches", "unidade", "unidades", "x", "de", "do", "da", "com", "brinde", "combo"]);

export function normalizeText(value: string): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Produto base = item que pode entrar dentro de um combo. */
export function isBaseProduct(product: SuggestProduct): boolean {
  if (product.bundleItems && product.bundleItems.length > 0) return false;
  if (product.category && COMBO_CATEGORIES.has(product.category)) return false;
  return !/^\s*(combo|promo)/i.test(product.name);
}

function words(value: string): string[] {
  return normalizeText(value).split(" ").filter(Boolean);
}

function containsWords(haystack: string[], needle: string[]): boolean {
  if (!needle.length || needle.length > haystack.length) return false;
  for (let i = 0; i <= haystack.length - needle.length; i++) {
    if (needle.every((word, j) => haystack[i + j] === word)) return true;
  }
  return false;
}

function parseToken(raw: string): { quantity: number; rest: string[] } | null {
  const cleaned = raw.replace(/\(.*?\)/g, " ").replace(/^\s*(?:combo|promo(?:ção|cao)?)\s+/i, "");
  const match = /^\s*(\d{1,2})\s*(?:x|×)?\s*(.*)$/i.exec(cleaned);
  const quantity = match ? Number(match[1]) : 1;
  const text = match ? match[2] : cleaned;
  const rest = words(text).filter((word) => !NOISE.has(word));
  if (!rest.length) return null;
  return { quantity: Math.min(Math.max(quantity, 1), 30), rest };
}

function matchProduct(rest: string[], base: SuggestProduct[]): SuggestProduct | null {
  let best: { product: SuggestProduct; score: number } | null = null;
  let tie = false;
  for (const product of base) {
    const name = words(product.name).filter((word) => !NOISE.has(word));
    if (!name.length) continue;
    let score = 0;
    if (rest.join(" ") === name.join(" ")) score = 100 + name.length;
    else if (containsWords(rest, name)) score = 60 + name.length;
    else if (rest.length >= 1 && rest.join(" ").length >= 3 && containsWords(name, rest)) score = 30 + rest.length;
    else if (rest.join(" ").length >= 3 && rest.every((word) => name.includes(word))) score = 20 + rest.length;
    if (!score) continue;
    if (!best || score > best.score) { best = { product, score }; tie = false; }
    else if (score === best.score && product.id !== best.product.id) tie = true;
  }
  return best && !tie ? best.product : null;
}

function fromText(text: string, base: SuggestProduct[]): { items: ComboSuggestion[]; unmatched: string[] } {
  const parts = String(text ?? "")
    .split(/\s*(?:\+|,|;|\n|\s+e\s+)\s*/i)
    .map((part) => part.trim())
    .filter(Boolean);
  const merged = new Map<string, ComboSuggestion>();
  const unmatched: string[] = [];
  for (const part of parts) {
    const token = parseToken(part);
    if (!token) continue;
    const product = matchProduct(token.rest, base);
    if (!product) { unmatched.push(part); continue; }
    const current = merged.get(product.id);
    merged.set(product.id, { productId: product.id, name: product.name, quantity: Math.min((current?.quantity ?? 0) + token.quantity, 30) });
  }
  return { items: [...merged.values()], unmatched };
}

export function suggestComboComponents(
  input: { id?: string; name: string; description?: string; ingredients?: string },
  products: ReadonlyArray<SuggestProduct>,
): ComboSuggestionResult {
  const base = products.filter((product) => product.id !== input.id && isBaseProduct(product));
  const byName = fromText(input.name, base);
  if (byName.items.length && !byName.unmatched.length) return { ...byName, source: "nome" };
  const text = [input.ingredients, input.description].filter(Boolean).join("\n");
  const byText = text ? fromText(text, base) : { items: [], unmatched: [] as string[] };
  // O nome manda: só cai na descrição quando o nome não trouxe nada.
  if (!byName.items.length && byText.items.length) return { ...byText, source: "descricao" };
  if (byName.items.length) return { ...byName, source: "nome" };
  return { items: [], unmatched: byName.unmatched, source: null };
}

/** Sugestões que ainda não estão no combo (não repete o que já foi vinculado). */
export function missingSuggestions(
  suggestion: ComboSuggestionResult,
  current: ReadonlyArray<{ productId: string }>,
): ComboSuggestion[] {
  const have = new Set(current.map((item) => item.productId));
  return suggestion.items.filter((item) => !have.has(item.productId));
}
