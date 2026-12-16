import type { Product } from "@/data/products";
import { suggestCatalogQueries } from "@/lib/catalogSearchRecovery";

export type AssistRequest = {
  query?: string;
  people?: number;
  budget?: number;
  onlyCombos?: boolean;
};
export type AssistRecommendation = {
  product: Product;
  reason: string;
  score: number;
  estimatedServings: number | null;
};

const normalize = (value: unknown) => String(value ?? "")
  .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .toLocaleLowerCase("pt-BR").replace(/[^a-z0-9]+/g, " ").trim();
const ignored = new Set([
  "com", "sem", "uma", "para", "quero", "tem", "que", "de", "do", "da", "um", "o", "a", "e",
  "eu", "gostaria", "preciso", "me", "mostre", "mostrar", "algum", "alguma", "sugestao", "sugestoes",
  "comer", "lanche", "lanches", "sanduiche", "sanduiches", "opcao", "opcoes", "reais", "pedido",
  "combo", "combos", "promocao", "promocoes", "pessoas", "pessoa", "r", "ate", "menos", "abaixo",
  "somos", "pra", "tenho", "gastar", "reais", "real", "orcamento", "amigos", "adultos",
]);
const tokenize = (value: string) => normalize(value).split(" ").filter(word => word.length >= 3 && !ignored.has(word));
/** R27: interpretação local, sem IA remota, sem consulta de preços e sem gravar dados. */
export function extractDFLIntent(query: string): {
  terms: string[]; people: number | null; budget: number | null;
  comboOnly: boolean; hasExclusion: boolean; excludedTerms: string[];
} {
  const numberWords:Record<string,string>={um:"1",uma:"1",dois:"2",duas:"2","três":"3",tres:"3",quatro:"4",cinco:"5",seis:"6",sete:"7",oito:"8"};
  const raw = String(query ?? "").slice(0, 180).replace(/\b(somos|para|pra)\s+(um|uma|dois|duas|três|tres|quatro|cinco|seis|sete|oito)\b/gi,(_,prefix:string,count:string)=>prefix+" "+numberWords[count.toLowerCase()]);
  // DFL-R59-ASSIST-INTENTS: interpreta frases coloquiais sem alterar preços.
  const peopleMatch = raw.match(/\b(?:somos|para|pra)\s+([1-8])(?:\s+(?:pessoas?|amigos?))?\b/i)
    ?? raw.match(/\b([1-8])\s*(?:pessoas?|amigos?|adultos?)\b/i);
  const budgetMatch = raw.match(/(?:até|ate|no máximo|no maximo|menos de|abaixo de|tenho|gastar|orçamento de|orcamento de)\s*(?:R\$\s*)?(\d{1,4}(?:[.,]\d{1,2})?)/i)
    ?? raw.match(/\bR\$\s*(\d{1,4}(?:[.,]\d{1,2})?)/i)
    ?? raw.match(/\b(\d{1,4}(?:[.,]\d{1,2})?)\s*reais\b/i);
  const people = peopleMatch ? Number(peopleMatch[1]) : null;
  const parsedBudget = budgetMatch ? Number(budgetMatch[1].replace(",", ".")) : NaN;
  const budget = Number.isFinite(parsedBudget) && parsedBudget >= 0 ? parsedBudget : null;
  const comboOnly = /\b(combos?|promocoes?|promocao)\b/.test(normalize(raw));
  // DFL-R72-ASSIST-INTELIGENTE: exclusoes simples, sempre com conferencia humana da composicao.
  const exclusionPattern = /\bsem\s+([a-zA-ZÀ-ÿ]{3,}(?:(?:\s*,\s*|\s+e\s+)(?!(?:com|sem|para|pra|ate|até|quero|combo|combos)\b)[a-zA-ZÀ-ÿ]{3,})*)/gi;
  const excludedTerms = [...new Set([...raw.matchAll(exclusionPattern)]
    .flatMap(match => normalize(match[1]).split(/\s+e\s+|\s+/).filter(word=>word!=="e"))
    .map(word => ({ franguinho: "frango", bacons: "bacon", queijos: "queijo" } as Record<string,string>)[word] ?? word))];
  const hasExclusion = excludedTerms.length > 0;
  const words = raw.replace(peopleMatch?.[0] ?? "\u0000", " ")
    .replace(budgetMatch?.[0] ?? "\u0000", " ")
    .replace(exclusionPattern, " ");
  const aliases: Record<string, string> = {
    franguinho: "frango", frangos: "frango", frnago: "frango", hamburgueres: "hamburguer",
    hambuguer: "hamburguer", burgers: "burger", bacons: "bacon", queijos: "queijo",
    refrigente: "refrigerante", refri: "refrigerante",
  };
  const terms = [...new Set(tokenize(words).map(token => aliases[token] ?? token))];
  return { terms, people, budget, comboOnly, hasExclusion, excludedTerms };
}

function servings(product: Product): number | null {
  if (!product.bundleItems?.length) return null;
  const food = product.bundleItems.filter(x => !/refri|kuat|fanta|coca|agua|suco/i.test(x.productId));
  if (!food.length) return null;
  const n = food.reduce((sum, item) => sum + (Number.isFinite(item.quantity) ? Math.max(0, item.quantity) : 0), 0);
  return n > 0 ? n : null;
}
function isCombo(p: Product) { return Boolean(p.bundleItems?.length) || /combo|promoc/i.test(p.name + " " + p.category); }

/** Motor deterministico: apenas recomenda produtos presentes no catalogo recebido.
 * Nunca cria pedido, altera carrinho, calcula frete nem promete porcoes exatas.
 */
export function recommendDFLProducts(products: readonly Product[], request: AssistRequest, limit = 5): AssistRecommendation[] {
  const query = String(request.query ?? "").slice(0, 180);
  const intent = extractDFLIntent(query);
  const words = intent.terms;
  // A frase tem prioridade real; filtros manuais sao usados somente se a frase nao limitar o valor.
  const budget = intent.budget ?? (Number.isFinite(request.budget) && (request.budget ?? -1) >= 0 ? Number(request.budget) : null);
  const people = intent.people ?? (Number.isInteger(request.people) && Number(request.people) >= 1 && Number(request.people) <= 30 ? Number(request.people) : null);
  const combos = request.onlyCombos === true || intent.comboOnly;
  const byId=new Map(products.map(p=>[p.id,p]));
  const fullText=(p:Product)=>{
    const seen=new Set<string>(),parts:string[]=[];
    const visit=(item:Product,depth:number)=>{if(seen.has(item.id)||depth>4)return;seen.add(item.id);parts.push([item.name,item.description,item.category,item.detailsItems?.join(" "),item.includedExtras].filter(Boolean).join(" "));for(const part of item.bundleItems??[]){const child=byId.get(part.productId);if(child)visit(child,depth+1);}};
    visit(p,0);return normalize(parts.join(" "));
  };
  const hasUnavailableComponent=(product:Product,visited=new Set<string>()):boolean=>{
    if(visited.has(product.id))return true;
    const next=new Set(visited).add(product.id);
    return (product.bundleItems??[]).some(part=>{const child=byId.get(part.productId);return Boolean(child&&(child.disponivel===false||hasUnavailableComponent(child,next)));});
  };
  const results = products.flatMap(product => {
    if (product.disponivel === false || !Number.isFinite(product.price) || product.price < 0 || !product.id || !product.name) return [];
    if (hasUnavailableComponent(product)) return [];
    if (budget !== null && product.price > budget) return [];
    if (combos && !isCombo(product)) return [];
    const name = normalize(product.name);
    const full = fullText(product);
    // Nao sugerir um item cuja descricao explicita inclua o ingrediente evitado.
    // Ausencia do termo nao comprova ausencia do ingrediente, sobretudo em alergias.
    if (intent.excludedTerms.some(word => full.split(" ").includes(word)||full.split(" ").includes(word+"s"))) return [];
    const hits = words.filter(w => full.includes(w));
    if (words.length && hits.length!==words.length) return [];
    let score = hits.reduce((a,w) => a + (name.includes(w) ? 8 : 3), 0);
    const portions = servings(product);
    if (people !== null && portions !== null) score += portions >= people ? 9 - Math.min(5, portions - people) : -10;
    if (combos && isCombo(product)) score += 4;
    if (budget !== null) score += Math.min(3, (budget - product.price) / Math.max(1, budget) * 3);
    const reason = hits.length ? `Encontrado por: ${hits.join(", ")}` : "Opção do cardápio";
    return [{product, reason, score, estimatedServings: portions}];
  });
  // DFL-R46-SEARCH-RECOVERY: alternativas somente sem resultados diretos.
  // A disponibilidade, o orcamento e o filtro de combos permanecem obrigatorios.
  if (!results.length && words.length===1 && !intent.hasExclusion && query.trim()) {
    const names = new Set(suggestCatalogQueries(products, query, 5).map(normalize));
    for (const product of products) {
      if (!names.has(normalize(product.name)) || product.disponivel === false ||
          !Number.isFinite(product.price) || product.price < 0 ||
          !product.id || !product.name ||
          hasUnavailableComponent(product) || (budget !== null && product.price > budget) ||
          (combos && !isCombo(product)) ||
          intent.excludedTerms.some(word => fullText(product).split(" ").includes(word)||fullText(product).split(" ").includes(word+"s"))) continue;
      results.push({product, reason: "Nome parecido com sua busca — confira a composicao", score: -20, estimatedServings: servings(product)});
    }
  }
  return results.sort((a,b) => b.score - a.score || a.product.price - b.product.price || a.product.id.localeCompare(b.product.id)).slice(0, Math.max(0, Math.min(8, Math.floor(limit))));
}
// DFL-R33-INTENT-PRIORITY
