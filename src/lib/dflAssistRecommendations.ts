import { unglueNumbers, speakBao } from "@/lib/baoPeople";
import { servings } from "@/lib/sandwichServings";
import type { Product } from "@/data/products";
import { suggestCatalogQueries } from "@/lib/catalogSearchRecovery";
import { correctQuery, SEARCH_ALIASES } from "@/lib/catalogLexicon";

export type AssistRequest = {
  query?: string;
  people?: number;
  budget?: number;
  onlyCombos?: boolean;
  sort?: "relevance" | "cheapest" | "expensive";
};
export type AssistRecommendation = {
  product: Product;
  reason: string;
  score: number;
  estimatedServings: number | null;
  suggestedQuantity:number;
  estimatedProductTotal:number;
};

const normalize = (value: unknown) => String(value ?? "")
  .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .toLocaleLowerCase("pt-BR").replace(/[^a-z0-9]+/g, " ").trim();
const ignored = new Set([
  "com", "sem", "uma", "para", "quero", "tem", "que", "de", "do", "da", "um", "o", "a", "e",
  "eu", "gostaria", "preciso", "me", "mostre", "mostrar", "algum", "alguma", "sugestao", "sugestoes",
  "comer", "lanche", "lanches", "sanduiche", "sanduiches", "opcao", "opcoes", "reais", "pedido",
  "combo", "combos", "promocao", "promocoes", "pessoas", "pessoa", "r", "ate", "menos", "abaixo",
  "somos", "pra", "teto", "limite", "max", "maximo", "orcamento", "tenho", "tiver", "tivesse", "tivermos", "temos", "for", "fosse", "apenas", "somente", "algo", "coisa", "alguma coisa", "queria", "quer", "quero", "vou", "gastar", "reais", "real", "orcamento", "amigos", "adultos",
]);
const tokenize = (value: string) => normalize(value).split(" ").filter(word => word.length >= 3 && !ignored.has(word));
/** R27: interpretação local, sem IA remota, sem consulta de preços e sem gravar dados. */
export function extractDFLIntent(query: string): {
  terms: string[]; people: number | null; budget: number | null;
  comboOnly: boolean; hasExclusion: boolean; excludedTerms: string[];
} {
  const numberWords:Record<string,string>={um:"1",uma:"1",dois:"2",duas:"2","três":"3",tres:"3",quatro:"4",cinco:"5",seis:"6",sete:"7",oito:"8"};
  const raw = unglueNumbers(speakBao(query)).slice(0, 180).replace(/\b(somos|para|pra)\s+(um|uma|dois|duas|três|tres|quatro|cinco|seis|sete|oito)\b/gi,(_,prefix:string,count:string)=>prefix+" "+numberWords[count.toLowerCase()]);
  // DFL-R59-ASSIST-INTENTS: interpreta frases coloquiais sem alterar preços.
  const peopleMatch = raw.match(/\b(?:somos|para|pra)\s+([1-8])(?:\s+(?:pessoas?|amigos?))?\b/i)
    ?? raw.match(/\b([1-8])\s*(?:pessoas?|amigos?|adultos?)\b/i);
  const budgetMatch = raw.match(/(?:(?:teto|limite|or[cç]amento|m[aá]x(?:imo)?)(?:\s+(?:de|é|e|eh|em|agora|fica))*|até|ate|no máximo|no maximo|menos de|abaixo de|(?:tiver|tivesse|tivermos|tenho|temos)(?:\s+(?:s[oó]|apenas|somente))?|s[oó] tenho|gastar|orçamento de|orcamento de|(?:subir|sobe|aumentar|aumenta|baixar|baixa|diminui|diminuir)(?:\s+o (?:limite|valor|orçamento|orcamento))?\s+(?:pra|para))\s*(?:R\$\s*)?(\d{1,4}(?:[.,]\d{1,2})?)/i)
    ?? raw.match(/\bR\$\s*(\d{1,4}(?:[.,]\d{1,2})?)/i)
    ?? raw.match(/\b(\d{1,4}(?:[.,]\d{1,2})?)\s*reais\b/i);
  const people = peopleMatch ? Number(peopleMatch[1]) : null;
  const parsedBudget = budgetMatch ? Number(budgetMatch[1].replace(",", ".")) : NaN;
  const budget = Number.isFinite(parsedBudget) && parsedBudget >= 0 ? parsedBudget : null;
  const comboOnly = /\b(combos?|promocoes?|promocao)\b/.test(normalize(raw));
  // DFL-R72-ASSIST-INTELIGENTE: exclusoes simples, sempre com conferencia humana da composicao.
  // "tira o bacon", "que não tenha tomate", "não venha com cebola": a mesma restrição dita de outro jeito.
  const exclusionPattern = /\b(?:sem|n[aã]o quero|n[aã]o quer|n[aã]o gosta de|n[aã]o gosto de|n[aã]o tenha|n[aã]o venha com|n[aã]o venha|n[aã]o leve|n[aã]o pode ter|retirar|retira|retire|remover|remove|remova|tirar|tira|tire)\s+(?:(?:o|a|os|as|nenhum|nenhuma)\s+)?([a-zA-ZÀ-ÿ]{3,}(?:(?:\s*,\s*|\s+e\s+|\s+nem\s+)(?!(?:com|sem|para|pra|ate|até|quero|combo|combos|tenho|somos|mas|qual|quais|que|por|até|abaixo|explica|um|uma|mais|p[oõ]e|coloca|bota|adiciona|acrescenta|mant[eé]m|mantenha|deixa|fica|nele|nela|dele|dela|acompanh\w*|coca|cocas|kuat|fanta|guaran[aá]|sprite|pepsi|suco|sucos|refri|refris|refrigerante|refrigerantes|bebida|bebidas|lanche|lanches)(?![a-zA-ZÀ-ÿ]))[a-zA-ZÀ-ÿ]{3,})*)/gi;
  const excludedTerms = [...new Set([...raw.matchAll(exclusionPattern)]
    .flatMap(match => normalize(match[1]).split(/\s+e\s+|\s+nem\s+|\s+/).filter(word=>word!=="e"&&word!=="nem"&&!/^(?:acucar|poe|coloca|bota|adiciona|acrescenta|mantem|mantenha|deixa|fica|nele|nela|dele|dela)$/.test(word)))
    .map(word => ({ franguinho: "frango", bacons: "bacon", queijos: "queijo" } as Record<string,string>)[word] ?? word))];
  const hasExclusion = excludedTerms.length > 0;
  const words = raw.replace(/\b(?:nunca comprei aqui|primeira vez aqui|primeira compra)\b/gi," ")
    .replace(/\b(?:o que voc[eê] recomenda|o que recomenda|pode recomendar|qual combo mais compensa)\b/gi," ")
    .replace(peopleMatch?.[0] ?? "\u0000", " ")
    .replace(budgetMatch?.[0] ?? "\u0000", " ")
    .replace(exclusionPattern, " ")
    // Pedido de montagem e acompanhamento não são ingrediente.
    .replace(/(^|\s)(monta|monte|montar|montem|acompanhar|acompanha|pra acompanhar|para acompanhar|pra gente|para a gente|pra n[oó]s|a gente)(?=[\s,.!?]|$)/gi, " ");
  // Plural e apelidos; erro de digitação é corrigido contra o cardápio em correctQuery.
  const aliases: Record<string, string> = {
    ...SEARCH_ALIASES, frangos: "frango", frnago: "frango", hambuguer: "hamburguer", burgers: "burger", burger: "burger",
    bacons: "bacon", queijos: "queijo", refrigente: "refrigerante",
  };
  const terms = [...new Set(tokenize(words).map(token => aliases[token] ?? token))].filter(term => term !== "tudo" && term !== "todo");
  return { terms, people, budget, comboOnly, hasExclusion, excludedTerms };
}

export { servings };
function isCombo(p: Product) { return Boolean(p.bundleItems?.length) || /combo|promoc/i.test(p.name + " " + p.category); }

type CatalogFacts={name:string;full:string;tokens:Set<string>;unavailable:boolean;portions:number|null};
type RecommendationCatalog={products:readonly Product[];facts:Map<Product,CatalogFacts>};
/** Build once per immutable catalog snapshot; search queries do not rewalk bundles.
 * Iterative DFS distinguishes a repeated DAG child from a cycle; malformed/deep
 * structures fail closed at the work bound, instead of blocking the UI.
 */
export function prepareDFLRecommendationCatalog(products:readonly Product[]):RecommendationCatalog {
 const byId=new Map(products.map(p=>[p.id,p])),facts=new Map<Product,CatalogFacts>();
 for(const root of products){
  const seen=new Set<string>(),active=new Set<string>(),parts:string[]=[];
  const stack:{product:Product;exit:boolean}[]=[{product:root,exit:false}];
  let unavailable=false,work=0;
  while(stack.length){
   if(++work>4096){unavailable=true;break;}
   const frame=stack.pop()!,item=frame.product;
   if(frame.exit){active.delete(item.id);continue;}
   if(active.has(item.id)){unavailable=true;break;}
   if(seen.has(item.id))continue;
   seen.add(item.id);active.add(item.id);
   if(item.disponivel===false){unavailable=true;break;}
   parts.push([item.name,item.description,item.category,item.detailsItems?.join(" "),item.includedExtras].filter(Boolean).join(" "));
   stack.push({product:item,exit:true});
   const children=item.bundleItems??[];
   if(children.length>4096-stack.length){unavailable=true;break;}
   for(const part of children){const child=byId.get(part.productId);if(child)stack.push({product:child,exit:false});else{unavailable=true;break;}}
  }
  const full=normalize(parts.join(" "));
  facts.set(root,{name:normalize(root.name),full,tokens:new Set(full.split(" ")),unavailable,portions:servings(root,byId)});
 }
 return {products,facts};
}
const EXCLUSION_FAMILIES: Record<string, readonly string[]> = {
  queijo: ["queijo", "mussarela", "mucarela", "cheddar", "catupiry", "provolone", "parmesao", "gorgonzola", "requeijao", "prato", "ricota", "coalho"],
  laticinio: ["queijo", "mussarela", "mucarela", "cheddar", "catupiry", "provolone", "parmesao", "gorgonzola", "requeijao", "prato", "ricota", "coalho", "leite", "manteiga", "creme", "iogurte"],
  lactose: ["queijo", "mussarela", "mucarela", "cheddar", "catupiry", "provolone", "parmesao", "gorgonzola", "requeijao", "prato", "ricota", "coalho", "leite", "manteiga", "creme", "iogurte"],
  porco: ["porco", "suino", "bacon", "presunto", "calabresa", "salsicha", "linguica", "lombo"],
  suino: ["porco", "suino", "bacon", "presunto", "calabresa", "salsicha", "linguica", "lombo"],
};
export function violatesExclusion(tokens: Set<string>, excludedTerms: readonly string[]): boolean {
  return excludedTerms.some((term) => {
    const family = EXCLUSION_FAMILIES[term] ?? [term];
    return family.some((word) => tokens.has(word) || tokens.has(word + "s"));
  });
}

/** Mesma família de ingredientes na recomendação e na personalização. */
export function matchesBaoExclusion(label: string, term: string): boolean {
  return violatesExclusion(new Set(normalize(label).split(" ")), [normalize(term)]);
}

/** Motor deterministico: apenas recomenda produtos presentes no catalogo recebido.
 * Nunca cria pedido, altera carrinho, calcula frete nem promete porcoes exatas.
 */
export function recommendDFLProducts(products: readonly Product[], request: AssistRequest, limit = 5, prepared?:RecommendationCatalog): AssistRecommendation[] {
  const query = correctQuery(String(request.query ?? "").slice(0, 180), products).query;
  const intent = extractDFLIntent(query);
  const words = intent.terms;
  // A frase tem prioridade real; filtros manuais sao usados somente se a frase nao limitar o valor.
  const budget = intent.budget ?? (Number.isFinite(request.budget) && (request.budget ?? -1) >= 0 ? Number(request.budget) : null);
  const people = intent.people ?? (Number.isInteger(request.people) && Number(request.people) >= 1 && Number(request.people) <= 30 ? Number(request.people) : null);
  const combos = request.onlyCombos === true || intent.comboOnly;
  const spoken = query.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const sandwichOnly = /\b(lanches?|hamburguer(es)?|sanduiches?)\b/.test(spoken) && !/\b(bebidas?|refri\w*|sucos?|coca|guarana)\b/.test(spoken);
  const index=prepared?.products===products?prepared:prepareDFLRecommendationCatalog(products);
  const factsFor=(product:Product)=>index.facts.get(product);
  const results = products.flatMap(product => {
    if (product.disponivel === false || !Number.isFinite(product.price) || product.price < 0 || !product.id || !product.name) return [];
    const facts=factsFor(product);
    if (!facts||facts.unavailable) return [];
    const portions=facts.portions;
    // No unstated group size. For an explicit group, count actual declared
    // food units and price the quantity needed, not only one item.
    const suggestedQuantity=people===null?1:portions===null?0:Math.ceil(people/portions);
    const estimatedProductTotal=Math.round(product.price*100)*suggestedQuantity/100;
    if(suggestedQuantity<1||suggestedQuantity>30||budget!==null&&Math.round(estimatedProductTotal*100)>Math.round(budget*100))return [];
    if (combos && !isCombo(product)) return [];
    // Quem pede lanche não quer receber só uma bebida (combo com lanche continua valendo).
    if (sandwichOnly && String(product.category).toLowerCase() === "bebidas") return [];
    const {name,full,tokens}=facts;
    // Nao sugerir um item cuja descricao explicita inclua o ingrediente evitado (ou derivado da mesma familia).
    // Ausencia do termo nao comprova ausencia do ingrediente, sobretudo em alergias.
    if (violatesExclusion(tokens, intent.excludedTerms)) return [];
    const hits = words.filter(w => full.includes(w));
    if (words.length && hits.length!==words.length) return [];
    let score = hits.reduce((a,w) => a + (name.includes(w) ? 8 : 3), 0);
    if (people !== null && portions !== null) score += 12-Math.min(8,portions*suggestedQuantity-people)-Math.min(6,suggestedQuantity-1);
    if (combos && isCombo(product)) score += 4;
    if (budget !== null) score += Math.min(3, (budget - estimatedProductTotal) / Math.max(1, budget) * 3);
    const reason = suggestedQuantity>1 ? `Para comparar: ${suggestedQuantity} unidades de ${product.name}` : hits.length ? `Encontrado por: ${hits.join(", ")}` : "Opção do cardápio";
    return [{product, reason, score, estimatedServings: portions,suggestedQuantity,estimatedProductTotal}];
  });
  // DFL-R46-SEARCH-RECOVERY: alternativas somente sem resultados diretos.
  // A disponibilidade, o orcamento e o filtro de combos permanecem obrigatorios.
  if (!results.length && words.length===1 && !intent.hasExclusion && query.trim()) {
    const names = new Set(suggestCatalogQueries(products, query, 5).map(normalize));
    for (const product of products) {
      const facts=factsFor(product);
      if (!facts || facts.unavailable || !names.has(facts.name) || product.disponivel === false ||
          !Number.isFinite(product.price) || product.price < 0 ||
          !product.id || !product.name ||
          (budget !== null && Math.round(product.price*100) > Math.round(budget*100)) ||
          (combos && !isCombo(product)) ||
          violatesExclusion(facts.tokens, intent.excludedTerms)) continue;
      const suggestedQuantity=people===null?1:facts.portions===null?0:Math.ceil(people/facts.portions);
      const estimatedProductTotal=Math.round(product.price*100)*suggestedQuantity/100;
      if(suggestedQuantity<1||suggestedQuantity>30||budget!==null&&Math.round(estimatedProductTotal*100)>Math.round(budget*100))continue;
      results.push({product, reason: "Nome parecido com sua busca — confira a composicao", score: -20, estimatedServings: facts.portions,suggestedQuantity,estimatedProductTotal});
    }
  }
  return results.sort((a,b) => (request.sort==="cheapest"?a.estimatedProductTotal-b.estimatedProductTotal:request.sort==="expensive"?b.estimatedProductTotal-a.estimatedProductTotal:0) || b.score - a.score || a.product.price - b.product.price || a.product.id.localeCompare(b.product.id)).slice(0, Math.max(0, Math.min(60, Math.floor(limit))));
}
// DFL-R33-INTENT-PRIORITY
