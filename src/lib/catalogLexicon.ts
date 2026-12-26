import type { Product } from "@/data/products";

/** Vocabulário único de busca do Site (vitrine, Bão e recomendações): apelidos, plural e erro de digitação.
 * Só ajusta a escrita do pedido para palavras que existem no cardápio; não cria produto, preço nem regra. */
export const normalizeWord = (value: unknown) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
export const SEARCH_ALIASES: Record<string, string> = {
  burger: "hamburguer", burguer: "hamburguer", hamburger: "hamburguer", hamburguers: "hamburguer", hamburgueres: "hamburguer",
  refri: "refrigerante", refris: "refrigerante", refrigerantes: "refrigerante", xis: "x", fritas: "batata", frita: "batata",
  milkshake: "shake", franguinho: "frango",
};
const KEEP_S = new Set(["x", "tres", "gas", "mais", "pas", "cris", "bis"]);
export function singularWord(w: string): string {
  if (w.length < 4 || KEEP_S.has(w)) return w;
  if (w.endsWith("oes")) return w.slice(0, -3) + "ao";
  if (w.endsWith("res") || w.endsWith("zes")) return w.slice(0, -2);
  return w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w;
}
// Palavras do pedido em frase: nunca são "corrigidas" para um nome do cardápio.
const PHRASE = new Set("barato barata baratos baratas conta economico economica pessoa pessoas amigo amigos adulto adultos somos para quero queria gostaria preciso mostre mostrar sem com nao mais menos ate abaixo maximo tenho gastar reais real orcamento combo combos promocao promocoes lanche lanches opcao opcoes hoje agora fome dois duas tres quatro cinco seis sete oito recomenda recomendar compensa primeira compra aqui".split(" "));

/** Distância com troca de letras vizinhas ("frnago" → "frango" conta 1). */
export function typoDistance(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const rows = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
  }
  return rows[a.length][b.length];
}

const cache = new WeakMap<readonly Product[], Map<string, number>>();
export function catalogVocabulary(products: readonly Product[]): Map<string, number> {
  const known = cache.get(products);
  if (known) return known;
  const words = new Map<string, number>();
  for (const p of products) {
    if (p.disponivel === false) continue;
    for (const word of normalizeWord([p.name, p.description, p.category, p.detailsItems?.join(" "), p.includedExtras].filter(Boolean).join(" ")).split(/[^a-z0-9]+/)) {
      if (word.length >= 3 && !/\d/.test(word)) words.set(word, (words.get(word) ?? 0) + 1);
    }
  }
  cache.set(products, words);
  return words;
}

/** Corrige só palavra que não existe no cardápio e tem uma candidata claramente mais próxima. */
export function correctQuery(query: string, products: readonly Product[]): { query: string; changed: boolean } {
  const vocabulary = catalogVocabulary(products);
  let changed = false;
  const fixed = query.split(/(\s+)/).map((piece) => {
    const word = normalizeWord(piece).replace(/[^a-z0-9]/g, "");
    if (word.length < 4 || /\d/.test(word) || PHRASE.has(word) || SEARCH_ALIASES[word] || vocabulary.has(word) || vocabulary.has(singularWord(word))) return piece;
    // Começo de palavra conhecida é digitação em andamento, não erro.
    for (const known of vocabulary.keys()) if (known.startsWith(word)) return piece;
    const limit = word.length >= 7 ? 2 : 1;
    let best = "", bestDistance = limit + 1, bestCount = 0, tie = false;
    for (const [known, count] of vocabulary) {
      const distance = typoDistance(word, known, limit);
      if (distance > limit) continue;
      if (distance < bestDistance || (distance === bestDistance && count > bestCount)) { best = known; bestDistance = distance; bestCount = count; tie = false; }
      else if (distance === bestDistance && count === bestCount) tie = true;
    }
    if (!best || tie) return piece;
    changed = true;
    return best;
  }).join("");
  return { query: fixed, changed };
}
