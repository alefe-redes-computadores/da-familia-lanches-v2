/** Bão — o pedido da conversa. Entende itens do cardápio com quantidade, retirada ou entrega, orçamento, pessoas e
 * "sem X" por unidade; uma correção muda só o que foi dito. Módulo puro: não grava, não mexe na sacola e não calcula
 * nada que o cardápio não informe. Serve a qualquer produto cadastrado: nenhum nome, preço ou frase é fixo aqui. */
import type { Product } from "@/data/products";
import { SEARCH_ALIASES, singularWord, typoDistance } from "@/lib/catalogLexicon";
import { comboUnits } from "@/lib/comboRemovals";
import { extractDFLIntent, matchesBaoExclusion } from "@/lib/dflAssistRecommendations";
import { isBaoDiscovery, isBaoGenericAsk } from "@/lib/baoConversation";
import { MAX_UNITS, numberOf, plainSpeech, readBaoBudgetDelta, readBaoPeople, readBaoPeopleCorrection, speakMoney } from "@/lib/baoPeople";
export { plainSpeech, readBaoPeople };

export type BaoUnitScope = { term: string; unit: number | "all" };
export type BaoPlanLine = { productId: string; quantity: number; without: string[]; unitScopes?: BaoUnitScope[];
  /** Adicional pedido junto ("com bacon"): é escolhido na tela do produto, onde o preço aparece. */
  extra?: string[];
  /** Chaves individuais explícitas (unidade:id) quando a retirada foi escolhida por lanche. */
  unitKeys?: string[] };
export type BaoPlanMode = "pickup" | "delivery" | null;
/** Parte do pedido ainda sem resposta: fica guardada com a quantidade e o recado até o cliente escolher. */
export type BaoAsk = { said: string; quantity: number; options: string[]; note?: string; /** O nome dito não está no cardápio. */ unknown?: boolean; /** Apresentação/tamanho pedido não existe; oferece alternativas reais sem substituir em silêncio. */ unavailableSize?: string };
export type BaoPendingUnit = { action: "remove" | "add"; terms: string[]; said: string };
export type BaoPlan = { lines: BaoPlanLine[]; mode: BaoPlanMode; budget: number | null; people: number | null;
  pending?: BaoAsk[];
  /** Esclarecimento posicional pendente ("tira o milho dele" -> espera "do segundo", "no primeiro", "nos dois"). */
  pendingUnit?: BaoPendingUnit;
  /** Assinatura dos itens quando foi o Bão que montou: enquanto bater, mudar pessoas ou limite refaz a montagem. */
  composed?: string;
  /** Comparação esperando o cliente dizer qual é o outro item. */
  compare?: string[] };
export const EMPTY_BAO_PLAN: BaoPlan = { lines: [], mode: null, budget: null, people: null };
const MAX_LINES = 12;

export const DIFFERENT_SANDWICHES_RE = /\b(?:diferentes?|cada\s+um\s+de\s+um\s+tipo|um\s+de\s+cada|n[aã]o\s+sej(?:a|am)\s+iguais|distintos?|variados?|tipos?\s+diferentes?)\b/i;
export const SAME_SANDWICHES_RE = /\b(?:(?:dois|duas|2)\s+lanches?\s+iguais|mesmo\s+lanche\s+(?:duas|2)\s+vezes|(?:dois|duas|2)\s+do\s+mesmo(?:\s+lanche)?)\b/i;
const COLLECTIVE_UNITS_RE = /\b(?:todos(?:\s+os\s+lanches)?|ambos(?:\s+os\s+lanches)?|cada\s+(?:um|lanche)|n?os\s+dois(?:\s+lanches)?|n?as\s+duas(?:\s+lanches)?|os\s+dois|as\s+duas|nenhum\s+dos\s+dois)\b/;

const tokenOf = (word: string) => { const single = singularWord(word); return SEARCH_ALIASES[single] ?? SEARCH_ALIASES[word] ?? single; };
// Palavras de ligação: nunca identificam um produto sozinhas.
const LOOSE = new Set(["de", "da", "do", "com", "sem", "e", "o", "a", "os", "as", "um", "uma", "lata", "garrafa", "garrafas", "latas", "latinha", "latinhas", "lanche", "hamburguer", "refrigerante", "quero", "mais", "pra", "para", "ml", "litro", "l",
  // "o cupom vale?": o verbo não é o suco "Del Valle".
  "vale", "valem", "valeu"]);
// Termos que dizem a embalagem, para escolher entre nomes parecidos ("coca lata" → a de 350 ml, se houver).
const SIZE_WORDS: Record<string, RegExp> = { lata: /\b(lata|350|310)/, litro: /\b\d(?:\.\d)? ?l\b/, latinha: /\b(lata|350|310|200)/ };

const NOT_AN_ADDON = /^(entrega|retirada|bebida|troco|desconto|cupom|pressa|calma|certeza)/;

export type BaoMention = { start: number; end: number; quantity: number | null; candidates: Product[]; without: string[]; extra: string[];
  /** "um sem cebola" entre várias unidades do mesmo item. */
  partial?: { count: number; term: string };
  /** Preferências por unidade declaradas junto do grupo de lanches. */
  positional?: string;
  /** Apresentação/tamanho explícito não disponível no cardápio (ex.: "lata" para guaraná). */
  unavailableSize?: string };

function nameTokens(product: Product) { return plainSpeech(product.name).split(" ").map(tokenOf); }
const similar = (said: string, name: string) => said === name || (said.length >= 4 && name.length >= 4 && typoDistance(said, name, 1) <= 1);

/** Acha, na fala, os itens citados. Um nome completo ganha de um nome parcial ("Uai" é o lanche, não os combos que o citam). */
export function findBaoMentions(products: readonly Product[], text: string): BaoMention[] {
  const normVol = (s: string) =>
    plainSpeech(s)
      .replace(/\bsem\s+acucar\b/g, "zero")
      .replace(/\bum\s+(?:litros?|l)\b/g, "1l")
      .replace(/\bdois\s+(?:litros?|l)\b/g, "2l")
      .replace(/\b(\d+)\s+(?:litros?|l)\b/g, "$1l")
      .replace(/\b(\d+)\s+ml\b/g, "$1ml");
  const isVolumeToken = (token: string) => /^\d+(?:ml|l)$/.test(token);
  const isDrinkVariantToken = (token: string) => /^(?:zero|diet|light)$/.test(token);
  const words = normVol(text).split(" ").filter(Boolean), said = words.map(tokenOf);
  const catalog = products.filter((product) => product.disponivel !== false).map((product) => ({ product, tokens: normVol(product.name).split(" ").map(tokenOf), flat: normVol(product.name) }));
  const mentions: BaoMention[] = [];
  // Palavra de categoria ("artesanal", "bebida") descreve um grupo; sozinha não é o nome de um item.
  const categories = new Set(catalog.flatMap((item) => plainSpeech(item.product.category).split(" ").flatMap((word) => [tokenOf(word), word.replace(/ais$/, "al")])));
  let index = 0;
  while (index < said.length) {
    // Nunca iniciar uma menção nova a partir de conector, número, volume solto ("1l" -> Fanta 1L) ou variante solta ("zero").
    if (LOOSE.has(said[index]) || numberOf(words[index]) !== null || isVolumeToken(said[index]) || isDrinkVariantToken(said[index])) { index++; continue; }
    // Quantas palavras seguidas, a partir daqui, pertencem a algum nome (permitindo 'zero' e volume fora de ordem).
    let best = 0, bestSpan = 1, found: { product: Product; tokens: string[]; flat: string; extra: number; end: number }[] = [];
    for (const item of catalog) {
      const first = item.tokens.findIndex((token) => similar(said[index], token));
      if (first < 0) continue;
      let length = 1, cursor = first + 1, matched = 1;
      const usedTokens = new Set<number>([first]);
      while (index + length < said.length) {
        const next = said[index + length];
        // Primeiro tenta em ordem; para variante ('zero') e volume ('1l', '310ml', '200ml'), aceita qualquer posição do nome.
        let at = item.tokens.findIndex((token, position) => position >= cursor && !usedTokens.has(position) && similar(next, token));
        const unorderedAllowed = isVolumeToken(next) || isDrinkVariantToken(next);
        if (at < 0 && unorderedAllowed) {
          at = item.tokens.findIndex((token, position) => !usedTokens.has(position) && similar(next, token));
        }
        const between = at >= cursor ? item.tokens.slice(cursor, at) : [];
        const bridgeable = (slice: string[]) =>
          slice.every((token) => LOOSE.has(token) || (token === "cola" && item.tokens[first] === "coca") || isVolumeToken(token) || isDrinkVariantToken(token));
        if (at >= 0 && (unorderedAllowed || bridgeable(between))) {
          usedTokens.add(at);
          if (at >= cursor) cursor = at + 1;
          length++; matched++;
        } else if (SIZE_WORDS[next]?.test(item.flat)) {
          length++; matched++;
        } else if (LOOSE.has(next)) {
          length++;
        } else break;
      }
      while (length > 1 && LOOSE.has(said[index + length - 1]) && !SIZE_WORDS[said[index + length - 1]]) length--;
      const meaningful = item.tokens.filter((token) => !LOOSE.has(token)).length;
      const candidate = { ...item, extra: meaningful - matched, end: index + length };
      if (matched > best) { best = matched; bestSpan = candidate.end; found = [candidate]; }
      else if (matched === best) { bestSpan = Math.max(bestSpan, candidate.end); found.push(candidate); }
    }
    if (!found.length) { index++; continue; }
    // Se a fala logo após a marca trouxe variante ("zero") ou volume explícito ("1l"/"200ml") que não casou no melhor item,
    // inclui esse trecho no span para nunca deixar "zero" ou "1l" vazar como um segundo produto (ex.: "1l" -> Fanta 1L).
    let spokenEnd = bestSpan;
    while (found.some((item) => isDrink(item.product)) && spokenEnd < said.length && (LOOSE.has(said[spokenEnd]) || isVolumeToken(said[spokenEnd]) || isDrinkVariantToken(said[spokenEnd]))) {
      spokenEnd++;
    }
    while (spokenEnd > index + 1 && LOOSE.has(said[spokenEnd - 1]) && !SIZE_WORDS[said[spokenEnd - 1]]) spokenEnd--;
    const spoken = words.slice(index, spokenEnd);
    const wantsZero = spoken.includes("zero");
    // Volume anteposto ("um litro de Coca sem açúcar", "2 garrafas de 1l de Coca Zero"):
    // olha para trás através de conectores soltos/recipientes para nunca descartar o volume dito antes da marca.
    let preVolIndex = index - 1;
    while (preVolIndex >= 0 && ["de", "do", "da", "garrafa", "garrafas", "lata", "latas", "latinha", "latinhas", "o", "a"].includes(words[preVolIndex])) preVolIndex--;
    const preVolume = preVolIndex >= 0 && isVolumeToken(words[preVolIndex]) ? words[preVolIndex] : null;
    const explicitVolumes = [...spoken.filter(isVolumeToken), ...(preVolume && !spoken.includes(preVolume) ? [preVolume] : [])];
    if (said.slice(index, spokenEnd).every((token) => categories.has(token))) { index = spokenEnd; continue; }
    // Se a frase citou 'zero' ou volume explícito para uma marca, restringe o universo aos produtos que respeitam a variante/volume.
    let candidates: Product[];
    let unavailableSize: string | undefined;
    if (wantsZero || explicitVolumes.length) {
      const sameBrand = catalog.filter((item) => similar(said[index], item.tokens[0]));
      const exact = sameBrand.filter((item) => {
        if (wantsZero && !item.tokens.includes("zero")) return false;
        if (explicitVolumes.length && !explicitVolumes.every((vol) => item.tokens.includes(vol))) return false;
        return true;
      });
      if (exact.length) {
        const minExtra = Math.min(...exact.map((item) => item.tokens.filter((t) => !LOOSE.has(t)).length));
        candidates = exact.filter((item) => item.tokens.filter((t) => !LOOSE.has(t)).length === minExtra || exact.length === 1).map((item) => item.product);
      } else if (wantsZero) {
        // Variante + volume inexistentes (ex.: "Coca sem açúcar 200ml"): oferece SOMENTE opções Zero da mesma marca, nunca comum!
        candidates = sameBrand.filter((item) => item.tokens.includes("zero")).map((item) => item.product);
        if (explicitVolumes.length) unavailableSize = explicitVolumes[0];
      } else {
        candidates = [];
      }
    } else {
      const requestedSizeWords = spoken.filter((word) => Boolean(SIZE_WORDS[word]));
      const sized = found.filter((item) => requestedSizeWords.every((word) => SIZE_WORDS[word].test(item.flat)));
      if (requestedSizeWords.length && !sized.length) {
        const available = [...new Map(found.map((item) => [item.product.id, item.product])).values()];
        let before = index - 1;
        while (before >= 0 && ["x", "lanche", "lanches", "hamburguer", "hamburgueres", "refrigerante", "refrigerantes", "garrafa", "garrafas", "lata", "latas", "latinha", "latinhas", "de", "do", "da", "o", "a"].includes(words[before])) before--;
        mentions.push({ start: index, end: spokenEnd, quantity: before >= 0 ? numberOf(words[before]) : null, candidates: available, without: [], extra: [], unavailableSize: requestedSizeWords[0] });
        index = spokenEnd;
        continue;
      }
      const pool = sized.length ? sized : found;
      const fewest = Math.min(...pool.map((item) => item.extra));
      candidates = pool.filter((item) => item.extra === fewest).map((item) => item.product);
    }
    if (!candidates.length) { index = spokenEnd; continue; }
    let before = preVolume ? preVolIndex - 1 : index - 1;
    while (before >= 0 && ["x", "lanche", "lanches", "hamburguer", "hamburgueres", "refrigerante", "refrigerantes", "garrafa", "garrafas", "lata", "latas", "latinha", "latinhas", "de", "do", "da", "o", "a"].includes(words[before])) before--;
    const qty = before >= 0 ? numberOf(words[before]) : null;
    mentions.push({ start: preVolume ? preVolIndex : index, end: spokenEnd, quantity: qty, candidates, without: [], extra: [], ...(unavailableSize ? { unavailableSize } : {}) });
    index = spokenEnd;
  }
  // Volume + variante sem marca ("um litro sem açúcar"): resolve pelo catálogo,
  // não pelo primeiro produto da lista. Não duplica bebidas nomeadas.
  for (let at = 0; at + 1 < words.length; at++) {
    if (!isVolumeToken(words[at]) || words[at + 1] !== "zero" || mentions.some(m => at >= m.start && at < m.end)) continue;
    const zeroDrinks = catalog.filter(item => isDrink(item.product) && item.tokens.includes("zero"));
    const exact = zeroDrinks.filter(item => item.tokens.includes(words[at]));
    mentions.push({ start: at, end: at + 2, quantity: 1, candidates: (exact.length ? exact : zeroDrinks).map(item => item.product), without: [], extra: [], ...(!exact.length ? { unavailableSize: words[at] } : {}) });
  }
  mentions.sort((a, b) => a.start - b.start);
  // "sem X" pertence ao item citado antes dele.
  mentions.forEach((mention, position) => {
    const until = mentions[position + 1]?.start ?? words.length;
    let tail = words.slice(mention.end, until).join(" ");
    // Só um grupo explícito de várias unidades tem ordinais locais inequívocos.
    const positional = (mention.quantity ?? 1) > 1 && mention.candidates.length === 1 && !isDrink(mention.candidates[0]) ? /\b(?:o |a |no |na )?(?:primeir[oa]|segund[oa]|terceir[oa]|1o|2o|3o)\b/.exec(tail) : null;
    if (positional) { mention.positional = tail.slice(positional.index).replace(/\s+e\s*$/, ""); tail = tail.slice(0, positional.index); }
    const terms = (link: string) => [...tail.matchAll(new RegExp(`\\b${link} ([a-z]{3,})(?: e ([a-z]{3,}))?`, "g"))]
      .flatMap((match) => [match[1], match[2]]).filter((word): word is string => Boolean(word) && numberOf(word) === null && !LOOSE.has(word!) && !NOT_AN_ADDON.test(word!));
    const some = /\b(um|uma|1|dois|duas|2) sem ([a-z]{3,})/.exec(tail);
    if (some && (mention.quantity ?? 1) > numberOf(some[1])!) mention.partial = { count: numberOf(some[1])!, term: some[2] };
    else if (/\bsem\b/.test(tail)) mention.without.push(...extractDFLIntent(tail.slice(tail.indexOf("sem "))).excludedTerms.filter(word=>!LOOSE.has(word)&&!NOT_AN_ADDON.test(word)&&!/^(ate|nele|nela|dele|dela|desse|dessa)$/.test(word)));
    mention.extra.push(...terms("com"));
  });
  return mentions;
}

export function readBaoMode(text: string): BaoPlanMode {
  const said = plainSpeech(text);
  const pickup = /\b(retirar|retirada|retiro|buscar|busco|vou ai|pegar ai|no balcao|para viagem)\b/.test(said);
  const delivery = /\b(entrega|entregar|entregue|delivery|motoboy|levar|leva aqui|manda pra ca|em casa)\b/.test(said);
  if (pickup && delivery) {
    // "Esquece a entrega, vou buscar": vale o que não foi negado.
    if (/\b(esquece|sem|nao quero|cancela)\b.{0,12}\b(entrega|entregar|delivery)\b/.test(said)) return "pickup";
    if (/\b(esquece|sem|nao quero|cancela)\b.{0,12}\b(retirada|retirar|buscar)\b/.test(said)) return "delivery";
    return null;
  }
  return pickup ? "pickup" : delivery ? "delivery" : null;
}

/** Frase que só troca retirada/entrega ("esquece a entrega, vou buscar"), sem item, preço nem pergunta. */
export function readBaoModeStatement(text: string): BaoPlanMode {
  const said = plainSpeech(text);
  if (!/\b(esquece|prefiro|quero|vou|melhor|vai ser|sem entrega|nao quero|retiro|busco)\b/.test(said)) return null;
  const rest = said.replace(/\b(esquece|entao|na verdade|melhor|prefiro|quero|vou|vai|ser|eu|mesmo|la|ai|na loja|no balcao|sem|nao|cancela|entrega|entregar|delivery|retirar|retirada|retiro|buscar|busco|pegar|para|pra|viagem|em casa|receber|o pedido|meu|por favor|a|o|e)\b/g, " ").replace(/[^a-z0-9]+/g, "");
  return rest ? null : readBaoMode(text);
}

export function readBaoBudget(text: string): number | null {
  // Variação ("aumenta 10 reais") não é um limite novo: quem conhece o limite anterior faz a conta.
  if (readBaoBudgetDelta(text) !== null) return null;
  const said = plainSpeech(speakMoney(text));
  const match = /\b(?:(?:teto|limite|orcamento|max|maximo)(?: (?:de|e|eh|em|agora|fica))*|ate|no maximo|menos de|abaixo de|(?:tiver|tivesse|tivermos|tenho|temos)(?: so| apenas| somente)?|so tenho|gastar|orcamento de|limite de)\s+(?:rs\s+)?(\d{1,4}(?:\.\d{1,2})?)\b(?!\s*(?:pessoas?|amigos?|lanches?|horas?|min))/.exec(said)
    ?? /\brs\s+(\d{1,4}(?:\.\d{1,2})?)\b/.exec(said) ?? /\b(\d{1,4}(?:\.\d{1,2})?) reais\b/.exec(said);
  return match ? Number(match[1]) : null;
}

export type BaoPlanIntent = "price" | "quote" | "per_person" | "compare" | "correction" | "selection" | null;
export type BaoPlanTurn = {
  plan: BaoPlan;
  intent: BaoPlanIntent;
  /** Partes do pedido que não foram feitas: o cliente precisa saber. */
  unhandled?: string[];
  /** Itens para comparar, na ordem em que foram ditos. */
  compare?: string[];
  /** Pergunta de preço de um item, com o adicional citado ("com bacon"). Não mexe no pedido combinado.
   * `options`: o nome dito serve a mais de um item, então mostram-se os preços de todos. */
  price?: { productId: string; extra: string[]; options?: string[] };
  /** Nome dito que serve a mais de um item: o Bão pergunta qual (e guarda o "sem X" dito junto). */
  ambiguous?: BaoAsk;
  /** O que mudou em relação ao que já estava combinado. */
  changed: ("items" | "mode" | "budget" | "people")[];
};

const COMPARE = /\b(diferenca|compar\w*|versus|vs|qual (?:e )?(?:o )?(?:melhor|mais barato|mais caro|maior))\b/;
const QUOTE = /\b(quanto (?:que )?(?:fica|ficam|sai|saem|da|deu|custa|custam|e|vai dar|ficou)|quero|queria|vou querer|me ve|me manda|manda|coloca|separa|poe|preciso de|pedir|total de)\b/;
const CORRECTION = /^(?:nao |ah |opa )?(?:corrig\w*|na verdade|alias|melhor|muda\w*|troca para|troca pra|so (?=\d|um\b|uma\b|dois\b|duas\b)|agora|em vez disso|ao inves)/;
const PER_PERSON = /\b(por pessoa|pra cada|para cada|cada um paga|dividindo|dividido)\b/;
export const isBaoPerPersonQuestion = (text: string) => PER_PERSON.test(plainSpeech(text));
const SELECTION = /\b(quanto (?:ficou|deu|ta|esta) tudo|tudo junto|o que (?:eu )?(?:escolhi|separei|pedi ate agora)|minha selecao|fecha a conta)\b/;
// Somar só com pedido claro; o "e" no meio de uma lista não soma ao que já havia.
const ADD_MORE = /\b(mais|tambem|junto|acrescenta\w*|adiciona\w*|inclui\w*)\b|^e\b/;
const NEW_COUNT = /\bquanto\b/;
const PRICE = /\b(quanto|qto|qnto|preco|valor|custa|tem)\b/;
const isDrink = (product: Product | undefined) => /bebida/.test(plainSpeech(product?.category));
const REMOVE = /\b(?:tira|tirar|remove|remover|sem) (?:o |a |os |as )?/;
const ORDINAL: Record<string, number> = { primeiro: 0, primeira: 0, segundo: 1, segunda: 1, terceiro: 2, terceira: 2, ultimo: -1, ultima: -1 };

/** Referência a algo já mostrado: "o primeiro", "esse", "o mesmo de antes". */
export function readBaoReference(text: string, shownIds: readonly string[], plan: BaoPlan): string | null {
  const said = plainSpeech(text);
  const ordinal = /\b(primeir[oa]|segund[oa]|terceir[oa]|ultim[oa])\b(?!\s+(?:vez|compra|pedido))/.exec(said)?.[1];
  if (ordinal && shownIds.length) { const at = ORDINAL[ordinal]; return shownIds[at < 0 ? shownIds.length - 1 : at] ?? null; }
  if (/\b(o mesmo|a mesma|o de antes|de antes|aquele de antes)\b/.test(said)) return plan.lines[plan.lines.length - 1]?.productId ?? shownIds[0] ?? null;
  if (/\b(esse|essa|este|esta|desse|dessa|ele|ela)\b/.test(said) && shownIds.length === 1) return shownIds[0];
  return null;
}

const clampUnits = (value: number) => Math.min(MAX_UNITS, Math.max(1, Math.trunc(value) || 1));
const DRINK_WORD = /^(refrigerantes?|refris?|bebidas?|sucos?)$/;
const FOOD_WORD = /^(lanches?|hamburguer(es)?|burgers?|combos?|porcao|porcoes)$/;
// Palavras que podem vir depois de um número sem serem nome de item.
const NOT_ITEM = new Set(["pessoa", "pessoas", "amigo", "amigos", "adulto", "adultos", "real", "reais", "rs", "hora", "horas", "min", "minuto", "minutos", "unidade", "unidades", "vez", "vezes", "fatia", "fatias", "deles", "delas", "dos", "das", "de", "da", "do", "sem", "com", "so", "e", "mais", "para", "pra", "por", "no", "na", "grandes", "pequenos", "iguais", "igual", "cada", "litro", "litros", "l", "ml", "bem", "desses", "dessas", "desse", "dessa", "daquele", "daquela", "outro", "outra", "outros", "outras", "pouco", "monte", "coisa", "algo", "tipo", "tipos", "garrafa", "garrafas", "lata", "latas", "latinha", "latinhas", "acompanhar", "acompanhado", "acompanhada", "esposa", "esposo", "marido", "namorada", "namorado", "casa", "gente", "nenhum", "nenhuma", "mesmo", "mesma", "aqui", "mim", "junto"]);
const notDrink = (product: Product) => !isDrink(product) && !/combo|promoc|porc/.test(plainSpeech(product.category));

/** Partes da fala que são pedido, mas não apontam um item: bebida ou lanche sem nome, e nome que o cardápio não tem. */
function looseAsks(products: readonly Product[], words: string[], mentions: BaoMention[], composite: boolean): BaoAsk[] {
  const available = products.filter((product) => product.disponivel !== false);
  const covered = (at: number) => mentions.some((mention) => at >= mention.start && at < mention.end);
  const asks: BaoAsk[] = [];
  // "um tradicional" fala do grupo, não de um item que falte.
  const categories = new Set(available.flatMap((product) => plainSpeech(product.category).split(" ").flatMap((word) => [word, singularWord(word), word.replace(/ais$/, "al")])));
  words.forEach((word, at) => {
    if (covered(at)) return;
    const counted = numberOf(words[at - 1] === "x" ? words[at - 2] : words[at - 1]);
    const drink = DRINK_WORD.test(word), food = FOOD_WORD.test(word);
    // "2 Lanche Bacon", "2 lanches Uai": a palavra genérica colada a um item nomeado faz parte do nome dito.
    if ((drink || food) && mentions.some((mention) => mention.start === at + 1)) return;
    // "um lanche para 3 pessoas" é pedido de sugestão; só vira item a escolher quando há outros itens junto.
    if (drink ? counted === null && !(composite && ["e", "mais"].includes(words[at - 1])) : food ? counted === null || !composite : counted === null) return;
    // "um combo para quatro pessoas" é pedido de sugestão, não um item a escolher.
    if (food && !mentions.length && words.includes("pessoas")) return;
    // "quero um …" sozinho continua sendo busca ou sugestão.
    if (!drink && !food && (categories.has(word) || (counted === 1 && !composite))) return;
    if (!drink && !food && (NOT_ITEM.has(word) || word.length < 3 || numberOf(word) !== null || /^\d/.test(word))) return;
    const quantity = clampUnits(counted ?? 1);
    if (drink) {
      const pool = available.filter((product) => isDrink(product) && (!/^suco/.test(word) || /suco/.test(plainSpeech(product.name))));
      if (pool.length) asks.push({ said: word.replace(/s$/, ""), quantity, options: pool.slice(0, 6).map((product) => product.id) });
    } else if (food) {
      const pool = available.filter((product) => /combo/.test(word) ? /combo/.test(plainSpeech(product.category)) : /porc/.test(word) ? /porc/.test(plainSpeech(product.category)) : notDrink(product));
      if (pool.length) asks.push({ said: word.replace(/oes$/, "ao").replace(/(es|s)$/, ""), quantity, options: pool.slice(0, 6).map((product) => product.id) });
    } else {
      const name = [word];
      for (let next = at + 1; next < words.length && name.length < 3 && !covered(next) && !NOT_ITEM.has(words[next]) && numberOf(words[next]) === null && !DRINK_WORD.test(words[next]) && !/^(ficam?|saem?|quanto)$/.test(words[next]); next++) name.push(words[next]);
      const close = available.filter((product) => plainSpeech(product.name).split(" ").some((token) => token.length >= 4 && typoDistance(word, token, 2) <= 2));
      const pool = close.length ? close : available.filter(notDrink);
      if (pool.length) asks.push({ said: name.join(" "), quantity, options: pool.slice(0, 6).map((product) => product.id), unknown: true });
    }
  });
  return asks;
}

/** A fala responde à pergunta em aberto? "o guaraná", "a lata", "o primeiro". */
function answerFor(ask: BaoAsk, said: string, mentions: BaoMention[], products: readonly Product[]): string | string[] | null {
  const ordinal = /^(?:o |a )?(primeir[oa]|segund[oa]|terceir[oa]|ultim[oa])$/.exec(said)?.[1];
  if (ordinal) { const at = ORDINAL[ordinal]; return ask.options[at < 0 ? ask.options.length - 1 : at] ?? null; }
  if (said.split(" ").length > 6) return null;
  const named = [...new Set(mentions.flatMap((mention) => mention.candidates.map((product) => product.id)).filter((id) => ask.options.includes(id)))];
  if (named.length === 1) return named[0];
  // Os botões mostram só alguns: dizer o nome de outro item do mesmo tipo também responde.
  const [only, ...rest] = mentions;
  if (only && !rest.length && only.quantity === null && only.candidates.length === 1) {
    const kind = isDrink(products.find((product) => product.id === ask.options[0]));
    if (isDrink(only.candidates[0]) === kind) return only.candidates[0].id;
  }
  const terms = said.split(" ").filter((word) => !["o", "a", "de", "do", "da", "quero", "pode", "ser", "esse", "essa"].includes(word));
  if (!terms.length) return null;
  const pool = (named.length ? named : ask.options).filter((id) => {
    const name = plainSpeech(products.find((product) => product.id === id)?.name);
    return terms.every((term) => (SIZE_WORDS[term] ? SIZE_WORDS[term].test(name) : ` ${name} `.includes(` ${term} `)));
  });
  // "a lata" com várias latas: pergunta de novo, só entre elas.
  return pool.length === 1 ? pool[0] : pool.length > 1 && pool.length < ask.options.length ? pool : null;
}

const EDIT_VERB = /\b(troc\w+|mud[ae]\w*|tira\w*|remove\w*|coloca|bota|adiciona|acrescenta|no lugar|em vez|ao inves)\b/;
const CLAUSES = /\s*(?:[,;]|\.(?=\s)|\bmas\b|\be\b(?=\s+(?:tira|tirar|coloca|bota|adiciona|acrescenta|troca|muda|manda|poe|põe|quero|sem |um sem )))\s*/i;
const FEW: Record<string, number> = { um: 1, uma: 1, "1": 1, dois: 2, duas: 2, "2": 2 };

/** Uma mudança pedida sobre o que já está combinado. null: não é deste tipo; "unmatched": é, mas não deu para fazer. */
function editClause(previous: BaoPlan, said: string, products: readonly Product[]): { plan: BaoPlan; ask?: BaoAsk } | "unmatched" | null {
  const copy = (): BaoPlan => ({ ...previous, lines: previous.lines.map((line) => ({ ...line, without: [...line.without] })) });
  const find = (id: string) => products.find((product) => product.id === id);
  const foodLine = (plan: BaoPlan, count: number) => {
    const food = plan.lines.filter((line) => !isDrink(find(line.productId)));
    const plain = (line: BaoPlanLine) => !line.without.length && !line.extra?.length;
    return food.find((line) => plain(line) && line.quantity > count) ?? food.find((line) => plain(line) && line.quantity >= count) ?? null;
  };
  const split = (plan: BaoPlan, line: BaoPlanLine, count: number, change: (made: BaoPlanLine) => void) => {
    if (line.quantity === count) return change(line);
    line.quantity -= count;
    const made: BaoPlanLine = { ...line, quantity: count, without: [...line.without] };
    change(made); plan.lines.push(made);
  };

  const removal = /\b(?:tira|tirar|remove|remover) (?:a |o )?([a-z]{3,}) (?:de|do|da|no|na|em) (um|uma|outro|outra)\b/.exec(said);
  const extra = /\b(?:coloca|bota|adiciona|acrescenta|poe) (?:um |uma |o |a )?(.+?) (?:em|no|na|num|numa) (?:um|uma|outro|outra|um deles|so um)\b/.exec(said);
  if (removal || extra) {
    const plan = copy(), line = foodLine(plan, 1);
    if (!line) return "unmatched";
    split(plan, line, 1, (made) => { if (removal) made.without = [...made.without, removal[1]]; else made.extra = [...(made.extra ?? []), extra![1].trim()]; });
    return { plan };
  }

  const forward = /\b(?:troc\w+|mud[ae]\w*) (?:o |a |os |as )?(.+?) (?:pra|para|por|pelo|pela) (?:um |uma |o |a )?(.+)$/.exec(said);
  const instead = /(?:^|\b(?:quero|queria|prefiro|coloca|manda|bota) )(?:um |uma |o |a )?([a-z0-9 ]+?) (?:no lugar|em vez|ao inves) (?:do|da|de) (?:o |a )?([a-z0-9 ]+)$/.exec(said);
  const from = forward?.[1] ?? instead?.[2], to = (forward?.[2] ?? instead?.[1])?.replace(/^(?:(?:na verdade|eu|quero|queria|prefiro|coloca|manda|bota|um|uma|o|a) )+/, "");
  if (!from || !to) return null;
  const plan = copy();
  const few = /^(um|uma|1|dois|duas|2)(?: deles| delas| dos lanches)?$/.exec(from);
  let out: BaoPlanLine[] = [], count = 0;
  if (few) {
    const line = foodLine(plan, FEW[few[1]]);
    if (line) { out = [line]; count = FEW[few[1]]; }
  } else {
    const ids = DRINK_WORD.test(from) ? null : findBaoMentions(products, from).flatMap((mention) => mention.candidates.map((product) => product.id));
    out = plan.lines.filter((line) => ids ? ids.includes(line.productId) : isDrink(find(line.productId)));
    count = out.reduce((sum, line) => sum + line.quantity, 0);
  }
  if (!out.length) return "unmatched";
  const mention = findBaoMentions(products, to)[0];
  const wanted = to.replace(/s$/, "");
  const options = mention ? mention.candidates : products.filter((product) => product.disponivel !== false && isDrink(product) && plainSpeech(`${product.name} ${product.description}`).split(" ").includes(wanted));
  if (!options.length) return "unmatched";
  if (few) { const [line] = out; line.quantity -= count; if (!line.quantity) plan.lines = plan.lines.filter((entry) => entry !== line); }
  else plan.lines = plan.lines.filter((line) => !out.includes(line));
  if (options.length > 1) {
    const ask: BaoAsk = { said: wanted, quantity: clampUnits(count), options: options.slice(0, 6).map((product) => product.id) };
    plan.pending = [ask, ...(plan.pending ?? [])];
    return { plan, ask };
  }
  const same = plan.lines.find((line) => line.productId === options[0].id && !line.without.length);
  if (same) same.quantity = clampUnits(same.quantity + count); else plan.lines.push({ productId: options[0].id, quantity: clampUnits(count), without: [] });
  return { plan };
}

function sameLineAttributes(a: BaoPlanLine, b: BaoPlanLine): boolean {
  const normList = (list?: readonly string[]) => [...(list ?? [])].map((v) => plainSpeech(v)).sort().join("|");
  const normScopes = (list?: readonly BaoUnitScope[]) => JSON.stringify([...(list ?? [])].map((s) => ({ term: plainSpeech(s.term), unit: s.unit })).sort((x, y) => `${x.unit}:${x.term}`.localeCompare(`${y.unit}:${y.term}`)));
  return a.productId === b.productId
    && normList(a.without) === normList(b.without)
    && normList(a.extra) === normList(b.extra)
    && normList(a.unitKeys) === normList(b.unitKeys)
    && normScopes(a.unitScopes) === normScopes(b.unitScopes);
}

/** Lê a fala sobre o que já estava combinado. Um pedido com várias mudanças é feito parte por parte; o que não der
 * para fazer volta em `unhandled`, para ser dito ao cliente. `intent: null` = não é assunto deste módulo. */
export function readBaoPlanTurn(previous: BaoPlan, text: string, products: readonly Product[], shownIds: readonly string[] = [], focused = true): BaoPlanTurn {
  const speech = plainSpeech(text);
  const POS_ORDINAL = /\b(1[ºo°]|2[ºo°]|3[ºo°]|primeir[oa]|segund[oa]|terceir[oa])(?:\s+lanche)?(?!\w)/i;
  const POS_ORDINAL_G = /\b(1[ºo°]|2[ºo°]|3[ºo°]|primeir[oa]|segund[oa]|terceir[oa])(?:\s+lanche)?(?!\w)/gi;
  const ordinalUnit = (tok: string): number => {
    const low = tok.toLowerCase();
    if (low.startsWith("1") || low.startsWith("primeir")) return 1;
    if (low.startsWith("2") || low.startsWith("segund")) return 2;
    if (low.startsWith("3") || low.startsWith("terceir")) return 3;
    return ORDINAL[plainSpeech(low)] !== undefined ? ORDINAL[plainSpeech(low)] + 1 : 0;
  };
  const bodyText = text.includes(":") ? text.slice(text.indexOf(":") + 1).trim() : text;
  const bodySpeech = plainSpeech(bodyText);
  const hasPositionalRef = POS_ORDINAL.test(bodyText);
  const allUnits = COLLECTIVE_UNITS_RE.test(bodySpeech);

  // Resposta curta a um esclarecimento posicional pendente ("tira o milho dele" -> "do segundo lanche" / "nos dois").
  if (previous.pendingUnit && previous.lines.length) {
    if (/^(?:deixa|esquece|cancela|nao quero(?: mais)?)$/.test(bodySpeech)) {
      const next: BaoPlan = { ...previous };
      delete next.pendingUnit;
      return { plan: next, intent: "correction", changed: [] };
    }
    const targetRef = POS_ORDINAL.exec(bodyText)?.[1] ?? (COLLECTIVE_UNITS_RE.test(bodySpeech) ? "todos os lanches" : null);
    if (targetRef) {
      const actionVerb = previous.pendingUnit.action === "remove" ? "sem" : "com";
      const cleared: BaoPlan = { ...previous };
      delete cleared.pendingUnit;
      return readBaoPlanTurn(cleared, `${targetRef} ${actionVerb} ${previous.pendingUnit.terms.join(" e ")}`, products, shownIds, focused);
    }
  }

  // Conta total de unidades de lanche (combo ou lanches independentes) para detectar ambiguidade real.
  const comboEntries = previous.lines
    .map((line, index) => ({ line, index, product: products.find((p) => p.id === line.productId) }))
    .filter((x) => x.product?.bundleItems?.length);
  const independentFoodUnits: Array<{ lineIndex: number; unitIndexInLine: number; line: BaoPlanLine; product: Product }> = [];
  previous.lines.forEach((line, lineIndex) => {
    const product = products.find((p) => p.id === line.productId);
    if (!product || isDrink(product) || product.bundleItems?.length) return;
    for (let u = 0; u < line.quantity; u += 1) {
      independentFoodUnits.push({ lineIndex, unitIndexInLine: u, line, product });
    }
  });
  const totalComboUnits = comboEntries.length === 1 && independentFoodUnits.length === 0
    ? comboUnits(comboEntries[0].product!, products).length
    : 0;
  const totalFoodUnits = totalComboUnits || independentFoodUnits.length;

  // Ambiguidade explícita: "tira o milho dele" / "sem milho nele" com 2+ unidades de lanche sem indicar 1º/2º/ambos.
  if (previous.lines.length && !previous.pending?.length && !hasPositionalRef && !allUnits && /\b(?:dele|dela|nele|nela|desse|dessa)\b/.test(bodySpeech) && /\b(?:sem|tira\w*|remov\w*|retir\w*|coloc\w*|bot\w*|adicion\w*|acrescent\w*|poe)\b/.test(bodySpeech) && totalFoodUnits > 1) {
    const isRemove = /\b(?:sem|tira\w*|remov\w*|retir\w*)\b/.test(bodySpeech);
    const terms = isRemove
      ? extractDFLIntent(bodySpeech).excludedTerms.filter((t) => !/^(?:dele|dela|nele|nela|desse|dessa|lanche)$/.test(t))
      : [...bodySpeech.matchAll(/\b(?:coloc\w*|bot\w*|adicion\w*|acrescent\w*|poe)\s+(?:um\s+|uma\s+|o\s+|a\s+)?([a-z]{3,})/g)].map((m) => m[1]).filter((t) => !/^(?:dele|dela|nele|nela|desse|dessa|lanche)$/.test(t));
    if (terms.length) {
      return {
        plan: { ...previous, pendingUnit: { action: isRemove ? "remove" : "add", terms, said: text } },
        intent: "correction",
        changed: [],
      };
    }
    return { plan: previous, intent: "correction", changed: [], unhandled: [text] };
  }

  if (previous.lines.length && !previous.pending?.length && (hasPositionalRef || allUnits) && /\b(?:sem|tira\w*|remov\w*|retir\w*|coloc\w*|bot\w*|adicion\w*|acrescent\w*|poe|com)\b/.test(bodySpeech)) {
    const clauses = bodyText.split(/(?:[.;,]|\b(?:e\s+(?=(?:o|a|no|na|em)?\s*(?:1[ºo°]|2[ºo°]|3[ºo°]|primeir|segund|terceir)))\b)/i).map((c) => c.trim()).filter(Boolean);
    const unhandled: string[] = [];
    let applied = 0;

    // Caminho A: combo único sem lanches avulsos (usa unitScopes/extra por unidade do combo).
    if (comboEntries.length === 1 && independentFoodUnits.length === 0) {
      const target = comboEntries[0];
      const unitDefs = comboUnits(target.product!, products);
      const nextScopes: BaoUnitScope[] = [...(target.line.unitScopes ?? [])];
      const nextWithout = new Set<string>(target.line.without);
      const nextExtras = [...(target.line.extra ?? [])];

      for (const rawClause of clauses) {
        const cPlain = plainSpeech(rawClause);
        if (!cPlain) continue;
        if (/^(?:e\s+)?(?:mantem|mantenha|manter|deixa|deixar|fica|ficar|conserva|preserva)\b/.test(cPlain)) continue;
        const posMatches = [...rawClause.matchAll(POS_ORDINAL_G)];
        const cAll = COLLECTIVE_UNITS_RE.test(cPlain);
        if ((!posMatches.length && !cAll) || (posMatches.length && cAll) || posMatches.length > 1) { unhandled.push(rawClause); continue; }
        const unit: number | "all" = cAll ? "all" : ordinalUnit(posMatches[0][1]);
        if (!unit || (target.line.quantity > 1 && unit !== "all")) { unhandled.push(rawClause); continue; }
        const withoutRef = rawClause
          .replace(POS_ORDINAL_G, "")
          .replace(/\b(?:o|a|no|na|em)\s+$/i, "")
          .replace(/^\s*(?:o|a|no|na|em)\s+/i, "")
          .replace(/\b(?:em\s+)?(?:todos(?:\s+os\s+lanches)?|ambos(?:\s+os\s+lanches)?|cada\s+(?:um|lanche)|n?os\s+dois(?:\s+lanches)?|n?as\s+duas(?:\s+lanches)?|os\s+dois|as\s+duas|nenhum\s+dos\s+dois)\b/gi, "")
          .trim();
        const subParts = withoutRef.split(/\s+\be\b\s+(?=(?:sem|tira\w*|remov\w*|retir\w*|coloc\w*|bot\w*|adicion\w*|acrescent\w*|p[oõ]e|com)\b)/i).map((s) => s.trim()).filter(Boolean);
        for (const part of subParts) {
          const cleaned = plainSpeech(part)
            .replace(/^(?:e|mas|tambem|no|na|em|o|a)\s+/g, "")
            .replace(/\s+(?:nele|nela|dele|dela)$/g, "")
            .trim();
          if (!cleaned) continue;
          const addMatch = /^(?:coloc\w*|bot\w*|adicion\w*|acrescent\w*|poe|com)\s+(?:um\s+|uma\s+|o\s+|a\s+|mais\s+)?([a-z]{3,}(?:\s+[a-z]{3,})?)$/.exec(cleaned);
          const remMatch = /^(?:sem|tira\w*|remov\w*|retir\w*)\s+(?:o\s+|a\s+|os\s+|as\s+)?(.+)$/.exec(cleaned);
          if (addMatch && !remMatch) {
            const term = addMatch[1].trim().replace(/\s+extra$/, "");
            if (nextScopes.some((s) => s.term === term && (s.unit === unit || s.unit === "all" || unit === "all"))) { unhandled.push(rawClause); continue; }
            const label = unit === "all" ? `Todos: +${term}` : `Lanche ${unit}: +${term}`;
            if (!nextExtras.includes(label)) nextExtras.push(label);
            applied++;
            continue;
          }
          if (remMatch || /\bsem\b/.test(cleaned)) {
            const expr = remMatch ? `sem ${remMatch[1]}` : cleaned;
            const terms = extractDFLIntent(expr).excludedTerms.filter((term) =>
              unitDefs.some((u) => (unit === "all" || u.unit === unit) && u.removable.some((item) => matchesBaoExclusion(item.label, term))),
            );
            if (!terms.length) { unhandled.push(rawClause); continue; }
            let conflict = false;
            for (const term of terms) {
              const addedSameUnit = nextExtras.some((e) => e.toLowerCase().includes(`+${term}`) && (unit === "all" || e.startsWith("Todos:") || e.startsWith(`Lanche ${unit}:`)));
              if (addedSameUnit) { conflict = true; break; }
              nextWithout.add(term);
              if (!nextScopes.some((s) => s.term === term && s.unit === unit)) nextScopes.push({ term, unit });
            }
            if (conflict) { unhandled.push(rawClause); continue; }
            applied++;
            continue;
          }
          unhandled.push(rawClause);
        }
      }

      if (!applied) return { plan: previous, intent: "correction", changed: [], unhandled: unhandled.length ? unhandled : [text] };
      const updated: BaoPlanLine = {
        ...target.line,
        without: [...nextWithout],
        unitScopes: nextScopes,
        ...(nextExtras.length ? { extra: nextExtras } : {}),
      };
      return {
        plan: { ...previous, lines: previous.lines.map((line, index) => (index === target.index ? updated : line)) },
        intent: "correction",
        changed: ["items"],
        ...(unhandled.length ? { unhandled } : {}),
      };
    }

    // Caminho B: lanches independentes (1 linha com qty >= 2 OU 2+ linhas distintas), preservando bebidas intactas.
    if (independentFoodUnits.length >= 1) {
      const unitsState = independentFoodUnits.map((entry) => ({
        product: entry.product,
        without: new Set<string>(entry.line.without),
        extra: [...(entry.line.extra ?? [])],
        unitScopes: entry.line.unitScopes ? [...entry.line.unitScopes] : undefined,
        unitKeys: entry.line.unitKeys ? [...entry.line.unitKeys] : undefined,
      }));
      const preservedLines = previous.lines
        .filter((line) => {
          const p = products.find((item) => item.id === line.productId);
          return !p || isDrink(p) || Boolean(p.bundleItems?.length);
        })
        .map((line) => ({
          ...line,
          without: [...line.without],
          ...(line.extra ? { extra: [...line.extra] } : {}),
          ...(line.unitScopes ? { unitScopes: [...line.unitScopes] } : {}),
          ...(line.unitKeys ? { unitKeys: [...line.unitKeys] } : {}),
        }));

      for (const rawClause of clauses) {
        const cPlain = plainSpeech(rawClause);
        if (!cPlain) continue;
        if (/^(?:e\s+)?(?:mantem|mantenha|manter|deixa|deixar|fica|ficar|conserva|preserva)\b/.test(cPlain)) continue;
        const posMatches = [...rawClause.matchAll(POS_ORDINAL_G)];
        const cAll = COLLECTIVE_UNITS_RE.test(cPlain);
        if ((!posMatches.length && !cAll) || (posMatches.length && cAll) || posMatches.length > 1) { unhandled.push(rawClause); continue; }
        const targetIndexes = cAll
          ? unitsState.map((_, idx) => idx)
          : (() => {
              const u = ordinalUnit(posMatches[0][1]);
              return u >= 1 && u <= unitsState.length ? [u - 1] : [];
            })();
        if (!targetIndexes.length) { unhandled.push(rawClause); continue; }
        const withoutRef = rawClause
          .replace(POS_ORDINAL_G, "")
          .replace(/\b(?:o|a|no|na|em)\s+$/i, "")
          .replace(/^\s*(?:o|a|no|na|em)\s+/i, "")
          .replace(/\b(?:em\s+)?(?:todos(?:\s+os\s+lanches)?|ambos(?:\s+os\s+lanches)?|cada\s+(?:um|lanche)|n?os\s+dois(?:\s+lanches)?|n?as\s+duas(?:\s+lanches)?|os\s+dois|as\s+duas|nenhum\s+dos\s+dois)\b/gi, "")
          .trim();
        const subParts = withoutRef.split(/\s+\be\b\s+(?=(?:sem|tira\w*|remov\w*|retir\w*|coloc\w*|bot\w*|adicion\w*|acrescent\w*|p[oõ]e|com)\b)/i).map((s) => s.trim()).filter(Boolean);
        for (const part of subParts) {
          const cleaned = plainSpeech(part)
            .replace(/^(?:e|mas|tambem|no|na|em|o|a)\s+/g, "")
            .replace(/\s+(?:nele|nela|dele|dela)$/g, "")
            .trim();
          if (!cleaned) continue;
          const addMatch = /^(?:coloc\w*|bot\w*|adicion\w*|acrescent\w*|poe|com)\s+(?:um\s+|uma\s+|o\s+|a\s+|mais\s+)?([a-z]{3,}(?:\s+[a-z]{3,})?)$/.exec(cleaned);
          const remMatch = /^(?:sem|tira\w*|remov\w*|retir\w*)\s+(?:o\s+|a\s+|os\s+|as\s+)?(.+)$/.exec(cleaned);
          if (addMatch && !remMatch) {
            const term = addMatch[1].trim().replace(/\s+extra$/, "");
            let conflict = false;
            for (const idx of targetIndexes) {
              if (unitsState[idx].without.has(term)) { conflict = true; break; }
            }
            if (conflict) { unhandled.push(rawClause); continue; }
            for (const idx of targetIndexes) {
              if (!unitsState[idx].extra.some((e) => plainSpeech(e) === term)) {
                unitsState[idx].extra.push(term);
              }
            }
            applied++;
            continue;
          }
          if (remMatch || /\bsem\b/.test(cleaned)) {
            const expr = remMatch ? `sem ${remMatch[1]}` : cleaned;
            const terms = extractDFLIntent(expr).excludedTerms;
            if (!terms.length) { unhandled.push(rawClause); continue; }
            let conflict = false;
            for (const idx of targetIndexes) {
              for (const term of terms) {
                if (unitsState[idx].extra.some((e) => plainSpeech(e).includes(term))) { conflict = true; break; }
              }
            }
            if (conflict) { unhandled.push(rawClause); continue; }
            for (const idx of targetIndexes) {
              for (const term of terms) unitsState[idx].without.add(term);
            }
            applied++;
            continue;
          }
          unhandled.push(rawClause);
        }
      }

      if (!applied) return { plan: previous, intent: "correction", changed: [], unhandled: unhandled.length ? unhandled : [text] };
      const rebuiltFood: BaoPlanLine[] = [];
      for (const u of unitsState) {
        const candidate: BaoPlanLine = {
          productId: u.product.id,
          quantity: 1,
          without: [...u.without],
          ...(u.extra.length ? { extra: u.extra } : {}),
          ...(u.unitScopes?.length ? { unitScopes: u.unitScopes } : {}),
          ...(u.unitKeys?.length ? { unitKeys: u.unitKeys } : {}),
        };
        const match = rebuiltFood.find((line) => sameLineAttributes(line, candidate));
        if (match) match.quantity = clampUnits(match.quantity + 1);
        else rebuiltFood.push(candidate);
      }
      return {
        plan: { ...previous, lines: [...rebuiltFood, ...preservedLines] },
        intent: "correction",
        changed: ["items"],
        ...(unhandled.length ? { unhandled } : {}),
      };
    }

    return { plan: previous, intent: "correction", changed: [], unhandled: [text] };
  }
  if (!previous.lines.length || previous.pending?.length || !EDIT_VERB.test(plainSpeech(text))) return readClause(previous, text, products, shownIds, focused);
  let plan = previous, done = 0, edits = 0;
  const unhandled: string[] = [];
  for (const part of text.split(CLAUSES).map((entry) => entry.trim()).filter(Boolean)) {
    const edit = editClause(plan, plainSpeech(part), products);
    if (edit === "unmatched") { unhandled.push(part); edits += 1; continue; }
    if (edit) { plan = edit.plan; done += 1; edits += 1; continue; }
    const read = readClause(plan, part, products, shownIds, focused);
    if (read.intent && read.changed.length) { plan = read.plan; done += 1; } else unhandled.push(part);
  }
  // Nenhuma parte era mudança de item: segue a leitura de sempre.
  if (!edits) return readClause(previous, text, products, shownIds, focused);
  return { plan, intent: "correction", changed: done ? ["items"] : [], ...(unhandled.length ? { unhandled } : {}), ...(plan.pending?.[0] ? { ambiguous: plan.pending[0] } : {}) };
}

function readClause(previous: BaoPlan, text: string, products: readonly Product[], shownIds: readonly string[] = [],
  /** A conversa está falando do pedido agora? Se já mudou de assunto, "até 70" volta a ser busca. */ focused = true): BaoPlanTurn {
  const said = plainSpeech(text);
  const none: BaoPlanTurn = { plan: previous, intent: null, changed: [] };
  if (!said) return none;
  const mentions = findBaoMentions(products, text);
  // "O mais barato com bacon, até R$ 15" é pedido de escolha: não vira conta nem pergunta de item.
  if (!previous.pending?.length && isBaoDiscovery(text) && !mentions.some((mention) => mention.quantity !== null)) return none;
  if (!previous.pending?.length && isBaoGenericAsk(text)) return none;
  const delta = readBaoBudgetDelta(text);
  const mode = readBaoMode(text), budget = delta !== null && previous.budget !== null ? Math.max(0, previous.budget + delta) : readBaoBudget(text), people = readBaoPeople(text) ?? (previous.people !== null ? readBaoPeopleCorrection(text) : null);
  const active = previous.lines.length > 0;
  const correcting = CORRECTION.test(said);
  const changed: BaoPlanTurn["changed"] = [];
  const next: BaoPlan = { ...previous, lines: previous.lines.map((line) => ({ ...line, without: [...line.without] })) };
  if (mode && mode !== next.mode) { next.mode = mode; changed.push("mode"); }
  if (budget !== null && budget !== next.budget) { next.budget = budget; changed.push("budget"); }
  if (people !== null && people !== next.people) { next.people = people; changed.push("people"); }

  // Primeiro, o que ficou perguntado: a resposta completa o pedido sem o cliente repetir nada.
  const waiting = previous.pending?.[0];
  if (waiting) {
    if (/^(?:(?:deixa|esquece|cancela|tira)\b.*|nao quero(?: mais)?|sem (?:bebida|refrigerante|isso))$/.test(said)) {
      next.pending = previous.pending!.slice(1); delete next.compare;
      return { plan: next, intent: "correction", changed, ...(next.pending[0] ? { ambiguous: next.pending[0] } : {}) };
    }
    const chosen = PRICE.test(said) || /\b(o que|que vem|tem|qual|cade|como|onde|quando|ingrediente\w*)\b/.test(said) ? null : answerFor(waiting, said, mentions, products);
    if (Array.isArray(chosen)) {
      next.pending = [{ ...waiting, options: chosen }, ...previous.pending!.slice(1)];
      return { plan: next, intent: "quote", changed, ambiguous: next.pending[0] };
    }
    if (chosen) {
      next.pending = previous.pending!.slice(1);
      if (previous.compare) {
        const ids = [...new Set([...previous.compare, chosen])];
        delete next.compare;
        if (ids.length >= 2) return { plan: next, intent: "compare", compare: ids.slice(0, 3), changed };
      }
      const note = waiting.note ?? "";
      const without = [...note.matchAll(/(?:^|, )sem ([a-z]+)/g)].map((match) => match[1]);
      const part = /(\d+) sem ([a-z]+)/.exec(note);
      const line: BaoPlanLine = { productId: chosen, quantity: waiting.quantity, without };
      for (const made of part ? [{ ...line, quantity: line.quantity - Number(part[1]) }, { ...line, quantity: Number(part[1]), without: [part[2]] }] : [line]) {
        const same = next.lines.find((entry) => sameLineAttributes(entry, made));
        if (same) same.quantity = clampUnits(same.quantity + made.quantity); else if (made.quantity > 0) next.lines.push(made);
      }
      changed.push("items");
      return { plan: next, intent: "quote", changed, ...(next.pending[0] ? { ambiguous: next.pending[0] } : {}) };
    }
  }

  // "E se trocar o Cadim pelo Trem?": sai um, entra o outro na mesma quantidade.
  const swap = active ? /\btroc\w+ (?:o |a |os |as )?(.+?) (?:pelo|pela|por) (?:um |uma |o |a )?(.+)$/.exec(said) : null;
  if (swap) {
    const only = (side: string) => { const found = findBaoMentions(products, side)[0]; return found?.candidates.length === 1 ? found.candidates[0].id : null; };
    const from = only(swap[1]), to = only(swap[2]);
    const out = next.lines.find((line) => line.productId === from);
    if (out && to && from !== to) {
      const same = next.lines.find((line) => line.productId === to);
      if (same) { same.quantity = clampUnits(same.quantity + out.quantity); next.lines = next.lines.filter((line) => line !== out); }
      else { out.productId = to; out.without = []; delete out.unitScopes; delete out.extra; }
      changed.push("items");
      return { plan: next, intent: "correction", changed };
    }
  }

  const words = said.split(" ");
  if (COMPARE.test(said)) {
    const sure = [...new Set(mentions.filter((mention) => mention.candidates.length === 1).map((mention) => mention.candidates[0].id))];
    const doubt = mentions.find((mention) => mention.candidates.length > 1);
    // "entre o X e o Y" com um lado que o cardápio não tem: pergunta só esse lado.
    const sides = /\bentre (?:o |a )?(.+?) e (?:o |a )?(.+)$/.exec(said);
    const missing = !doubt && sides && sure.length === 1 ? [sides[1], sides[2]].find((side) => !findBaoMentions(products, side).length && side.split(" ").length <= 3) : undefined;
    if (!doubt && !missing && sure.length >= 2) return { plan: next, intent: "compare", compare: sure.slice(0, 3), changed };
    if (sure.length && (doubt || missing)) {
      const options = doubt ? doubt.candidates.map((product) => product.id) : products.filter((product) => product.disponivel !== false && notDrink(product) && !sure.includes(product.id)).map((product) => product.id);
      const ask: BaoAsk = { said: doubt ? words.slice(doubt.start, doubt.end).join(" ") : missing!, quantity: 1, options: options.slice(0, 6), ...(doubt ? {} : { unknown: true }) };
      return { plan: { ...next, pending: [ask], compare: sure }, intent: "quote", changed, ambiguous: ask };
    }
  }

  const referred = mentions.length ? null : readBaoReference(text, shownIds, previous);
  const clear = mentions.filter((mention) => !mention.unavailableSize && mention.candidates.length === 1);
  // Preço perguntado de qualquer jeito ("o X tá quanto hein"): um item, sem quantidade nem verbo de pedido.
  if (PRICE.test(said) && mentions.length === 1 && clear.length === 1 && clear[0].quantity === null && !/\b(quero|queria|me ve|manda|coloca|separa|vem|leva|ingrediente\w*)\b/.test(said)
    && (!/\btem\b/.test(said) || clear[0].extra.length > 0))
    return { plan: next, intent: "price", changed, price: { productId: clear[0].candidates[0].id, extra: clear[0].extra } };
  if (PRICE.test(said) && mentions.length === 1 && mentions[0].candidates.length > 1 && mentions[0].quantity === null && !/\b(quero|queria|me ve|manda|vem|leva|tem)\b/.test(said))
    return { plan: next, intent: "price", changed, price: { productId: "", extra: [], options: mentions[0].candidates.slice(0, 6).map((product) => product.id) } };
  // Se o cliente pediu "dois lanches diferentes / cada um de um tipo / que não sejam iguais" sem citar os nomes,
  // delega ao montador de grupo (useBaoAsk) em vez de devolver um plano parcial só com a bebida.
  const hasExplicitFoodMention = clear.some((mention) => !isDrink(mention.candidates[0]));
  if (DIFFERENT_SANDWICHES_RE.test(text) && !hasExplicitFoodMention && !mentions.some((m) => m.unavailableSize)) return none;
  // Tudo que ficou sem item certo vira pergunta, na ordem em que foi dito. Nada some da conta.
  const normWords = said.replace(/\bsem\s+acucar\b/g, "zero").replace(/\bum\s+(?:litros?|l)\b/g, "1l").replace(/\bdois\s+(?:litros?|l)\b/g, "2l").replace(/\b(\d+)\s+(?:litros?|l)\b/g, "$1l").replace(/\b(\d+)\s+ml\b/g, "$1ml").split(" ").filter(Boolean);
  const noneOfThemExclusions = [...said.matchAll(/\bnenhum\s+dos\s+(?:dois|duas|lanches)\s+com\s+([a-z]{3,})/g)].map((m) => m[1]);
  const foodExclusions = [...new Set([
    ...extractDFLIntent(said).excludedTerms.filter((term) => !/^(?:acucar|zero|coca|fanta|kuat|guarana)$/.test(term)),
    ...noneOfThemExclusions,
  ])];
  const counted = mentions.filter((mention) => (Boolean(mention.unavailableSize) || mention.candidates.length > 1) && (mention.quantity !== null || Boolean(mention.unavailableSize))).map((mention): BaoAsk => ({
    said: normWords.slice(mention.start, mention.end).join(" "), quantity: clampUnits(mention.quantity ?? 1), options: mention.candidates.slice(0, 6).map((product) => product.id),
    ...(mention.unavailableSize ? { unavailableSize: mention.unavailableSize } : {}),
    note: [mention.partial ? `${mention.partial.count} sem ${mention.partial.term}` : "", ...mention.without.map((term) => `sem ${term}`)].filter(Boolean).join(", ") }));
  const ordered = QUOTE.test(said) || mentions.some((mention) => mention.quantity !== null) || SAME_SANDWICHES_RE.test(text);
  const composite = mentions.length > 0 || words.filter((word) => numberOf(word) !== null).length > 1;
  const looseRaw = ordered || active ? looseAsks(products, normWords, mentions, composite) : [];
  if (SAME_SANDWICHES_RE.test(text) && !hasExplicitFoodMention && !looseRaw.some((a) => a.said.startsWith("lanch"))) {
    const pool = products.filter((p) => p.disponivel !== false && notDrink(p)).slice(0, 6).map((p) => p.id);
    if (pool.length) looseRaw.unshift({ said: "lanche", quantity: 2, options: pool });
  }
  const loose = looseRaw.map((ask) =>
    !ask.note && ask.said.startsWith("lanch") && foodExclusions.length ? { ...ask, note: foodExclusions.map((term) => `sem ${term}`).join(", ") } : ask,
  );
  const open = [...counted, ...loose];
  const question = open[0];
  // Dúvida num item não apaga os outros que ficaram claros.
  if (question && !clear.some((mention) => mention.quantity !== null)) {
    // "e 2 refrigerantes" soma ao que já havia; uma conta nova começa do zero.
    const keeps = active && !NEW_COUNT.test(said) && (ADD_MORE.test(said) || (!mentions.length && !/\bquero\b/.test(said)));
    if (!keeps) next.lines = [];
    next.pending = open;
    delete next.compare;
    return { plan: next, intent: "quote", changed, ambiguous: question };
  }
  // Um pedido nasce quando há quantidade dita, ou verbo de pedido/conta junto de um item; só o nome do item é pergunta comum.
  const ordering = clear.some((mention) => mention.quantity !== null) || (clear.length > 0 && QUOTE.test(said) && !/\b(vem|tem|leva|ingrediente\w*)\b/.test(said) && (clear.length > 1 || /\b(quero|queria|vou querer|me ve|me manda|manda|coloca|separa|poe|preciso de)\b/.test(said)));

  if (ordering || (active && referred && /\b(quero|queria|manda|coloca|mais|tambem|esse|essa)\b/.test(said))) {
    const unhandled: string[] = [];
    const incoming: BaoPlanLine[] = referred ? [{ productId: referred, quantity: 1, without: [] }]
      : clear.flatMap((mention) => {
        const line = { productId: mention.candidates[0].id, quantity: clampUnits(mention.quantity ?? 1), without: mention.without, ...(mention.extra.length ? { extra: mention.extra } : {}) };
        if (mention.positional) {
          const scoped = readBaoPlanTurn({ ...EMPTY_BAO_PLAN, lines: [line] }, mention.positional, products);
          if (scoped.unhandled?.length) unhandled.push(...scoped.unhandled);
          return scoped.plan.lines;
        }
        const split = mention.partial;
        return split ? [{ ...line, quantity: line.quantity - split.count }, { ...line, quantity: split.count, without: [split.term] }] : [line];
      });
    // "Mais 2 cocas" soma; uma correção ou um item novo com verbo de troca substitui; o resto ajusta o item citado.
    const adding = active && !correcting && ADD_MORE.test(said);
    // "Quanto fica 3 X e 2 Y?" é uma conta nova. Uma bebida pedida depois acompanha o que já estava; outro lanche, sem "mais", troca.
    const known = incoming.some((line) => previous.lines.some((entry) => entry.productId === line.productId));
    const onlyDrinks = incoming.every((line) => isDrink(products.find((product) => product.id === line.productId)));
    const replacing = active && !adding && !correcting && !referred && (NEW_COUNT.test(said) || (!known && !onlyDrinks)
      // Uma lista nova inteira ("quero 2 X e 1 Y") é um pedido novo, mesmo repetindo um item.
      || (incoming.length > 1 && !mentions.some((mention) => mention.partial) && /\bquero\b/.test(said)));
    if (replacing || !active) next.lines = [];
    const sameNote = (a: BaoPlanLine, b: BaoPlanLine) => sameLineAttributes(a, b);
    const hasCustom = (l: BaoPlanLine) => Boolean(l.without.length || l.extra?.length || l.unitScopes?.length || l.unitKeys?.length);
    for (const line of incoming) {
      const existing = next.lines.find((entry) => sameNote(entry, line)) ?? (hasCustom(line) || next.lines.some((entry) => entry.productId === line.productId && hasCustom(entry)) || incoming.filter((entry) => entry.productId === line.productId).length > 1 ? undefined : next.lines.find((entry) => entry.productId === line.productId));
      if (!existing) next.lines.push(line);
      else { existing.quantity = clampUnits(adding ? existing.quantity + line.quantity : line.quantity); existing.without = [...new Set([...existing.without, ...line.without])]; if (line.extra) existing.extra = [...new Set([...(existing.extra ?? []), ...line.extra])]; }
    }
    next.lines = next.lines.slice(0, MAX_LINES);
    // Pedido novo leva só as dúvidas dele; soma e correção mantêm o que ainda faltava responder.
    next.pending = [...(replacing || !active ? [] : previous.pending ?? []), ...open];
    delete next.compare;
    changed.push("items");
    return { plan: next, intent: correcting && active ? "correction" : "quote", changed, ...(next.pending[0] ? { ambiguous: next.pending[0] } : {}), ...(unhandled.length ? { unhandled } : {}) };
  }

  if (!active) return SELECTION.test(said) ? none : none;

  // Daqui em diante, só ajustes sobre o que já está combinado.
  if (PER_PERSON.test(said)) return { plan: next, intent: "per_person", changed };
  if (SELECTION.test(said)) return { plan: next, intent: "selection", changed };
  if (!focused && !correcting) return { plan: next, intent: null, changed };
  const onlyQuantity = /^(?:(?:corrig\w*|na verdade|alias|melhor|muda\w*|troca|agora)\s+)?(?:(?:para|pra)\s+)?(?:so\s+|apenas\s+)?(\d{1,2}|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez)(?:\s+(?:so|unidades?|mesmo))?(?=\s*$|\s+e\b|\s+(?:para|pra)\s+(?:entreg|retir|busc))/.exec(said);
  if (onlyQuantity && people === null) {
    const quantity = clampUnits(numberOf(onlyQuantity[1])!);
    const target = referred ? next.lines.find((line) => line.productId === referred) : next.lines.length === 1 ? next.lines[0] : null;
    if (!target) return { plan: next, intent: "correction", changed, ambiguous: { said: "", quantity, options: next.lines.map((line) => line.productId) } };
    target.quantity = quantity; changed.push("items");
    return { plan: next, intent: "correction", changed };
  }
  if (REMOVE.test(said) && mentions.length) {
    // Para tirar, vale o que já está no pedido: "tira o guaraná" não precisa dizer qual embalagem.
    const drop = mentions.flatMap((mention) => mention.candidates.map((product) => product.id)).filter((id) => next.lines.some((line) => line.productId === id));
    if (drop.length) { next.lines = next.lines.filter((line) => !drop.includes(line.productId)); changed.push("items"); return { plan: next, intent: "correction", changed }; }
  }
  // "um sem cebola": retirada em parte das unidades vira uma linha própria, sem mexer nas outras.
  const partial = /^(?:e\s+)?(?:so\s+)?(um|uma|1|dois|duas|2)\s+(?:(?:deles|delas|dos lanches)\s+)?sem\s+([a-z]{3,})/.exec(said);
  if (partial) {
    const count = numberOf(partial[1])!, term = partial[2];
    const candidates = next.lines.filter(line => !isDrink(products.find(p=>p.id===line.productId)) && line.quantity >= count && (!referred || line.productId===referred));
    const grouped = candidates.filter(line => line.quantity > count);
    const target = candidates.length === 1 ? candidates[0] : grouped.length === 1 ? grouped[0] : undefined;
    if (target && target.quantity >= count) {
      if (target.quantity === count) target.without = [...new Set([...target.without, term])];
      else { target.quantity -= count; next.lines.push({ productId: target.productId, quantity: count, without: [term] }); }
      changed.push("items");
      return { plan: next, intent: "correction", changed };
    }
  }
  // Uma retirada adicional não substitui as anteriores, nem escolhe entre vários itens por suposição.
  const continuedRemoval = /^(?:e )?(?:tambem )?sem\b/.test(said) ? extractDFLIntent(said).excludedTerms : [];
  if (continuedRemoval.length && next.lines.length === 1) {
    next.lines[0].without = [...new Set([...next.lines[0].without, ...continuedRemoval])];
    changed.push("items");
    return { plan: next, intent: "correction", changed };
  }
  // Só modalidade ou orçamento mudaram: a conta continua a mesma, com o novo dado.
  // "Montar para duas pessoas" com um lanche só na conta: é um por pessoa, com a montagem já escolhida.
  if (changed.includes("people") && (next.people ?? 0) > 1 && !mentions.length && next.lines.length === 1 && next.lines[0].quantity === 1) {
    const only = products.find((product) => product.id === next.lines[0].productId);
    if (only && !only.bundleItems?.length && /lanches|tradicionais|artesanais/.test(only.category)) { next.lines[0].quantity = clampUnits(next.people!); changed.push("items"); }
  }
  if ((changed.includes("mode") || changed.includes("budget") || (changed.includes("people") && said.split(" ").length <= 6)) && !mentions.length) return { plan: next, intent: "correction", changed };
  if (/\b(quanto (?:que )?(?:fica|ficou|sai|da|deu|vai dar)|total|subtotal)\b/.test(said) && !mentions.length) return { plan: next, intent: "quote", changed };
  return { plan: next, intent: null, changed };
}

/** A unidade é uma identidade comercial, não apenas o nome do ingrediente. */
export function resolveBaoUnitRemovals(units: ReturnType<typeof comboUnits>, terms: readonly string[], scopes: readonly BaoUnitScope[] = [], quantity = 1) {
  const keys: string[] = [], review: string[] = [], confirmed: string[] = [];
  for (const term of terms) {
    const scope = scopes.filter(s => s.term === term).map(s => s.unit);
    const eligible = units.filter(unit => unit.removable.some(item => matchesBaoExclusion(item.label, term)));
    if (!eligible.length) continue;
    const chosen = scope.includes("all") ? eligible : scope.length ? eligible.filter(u => scope.includes(u.unit)) : eligible.length === 1 ? eligible : [];
    if (!chosen.length || (quantity > 1 && !scope.includes("all"))) { review.push(term); continue; }
    for (const unit of chosen) for (const item of unit.removable.filter(item => matchesBaoExclusion(item.label, term))) {
      keys.push(`${unit.unit}:${item.id}`); confirmed.push(item.label.toLocaleLowerCase("pt-BR"));
    }
  }
  return { keys: units.flatMap(unit => unit.removable.map(item => `${unit.unit}:${item.id}`).filter(key => keys.includes(key))), review: [...new Set(review)], confirmed: [...new Set(confirmed)] };
}

export type BaoQuoteRow = { product: Product; quantity: number; without: string[]; extra: string[]; unit: number; total: number;
  /** O item exige escolha (grupo obrigatório): entra pela tela do produto, não direto. */
  needsChoice: boolean;
  /** Retiradas que o cardápio autoriza neste item e as que precisam ser conferidas. */
  removable: string[]; unconfirmed: string[]; unitKeys?: string[]; unitReview?: string[];
  /** Adicionais do cadastro já somados ao preço unitário. */
  addons: { id: string; name: string; price: number }[] };
export type BaoQuote = { unavailable: string[]; rows: BaoQuoteRow[]; missing: number; units: number; subtotal: number; perPerson: number | null; overBudget: number | null; underBudget: number | null };

export const needsProductChoice = (product: Product) => (product.minAddonSelections ?? 0) > 0 || Boolean(product.addonGroups?.some((group) => (group.min ?? 0) > 0));

/** A conta é sempre refeita com o cardápio de agora; nada de preço guardado na conversa. */
export type BaoAddonsFor = (product: Product) => readonly { id: string; name: string; price: number; disponivel?: boolean; sortOrder?: number }[];
export function quoteBaoPlan(plan: BaoPlan, products: readonly Product[], addonsFor?: BaoAddonsFor): BaoQuote {
  const byId = new Map(products.map((product) => [product.id, product]));
  let missing = 0;
  const unavailable: string[] = [];
  const rows = plan.lines.flatMap((line) => {
    const product = byId.get(line.productId);
    if (!product || product.disponivel === false || !Number.isFinite(product.price)) { missing++; if (product) unavailable.push(product.name); return []; }
    const units = comboUnits(product, products);
    const allowed = product.bundleItems?.length ? units.flatMap(unit => unit.removable) : (product.removableIngredients ?? []);
    const removable: string[] = [], unconfirmed: string[] = [];
    const resolution = resolveBaoUnitRemovals(units, line.without, line.unitScopes, line.quantity);
    const explicitKeys = line.unitKeys?.length
      ? units.flatMap(unit => unit.removable.map(item => `${unit.unit}:${item.id}`).filter(key => line.unitKeys!.includes(key)))
      : [];
    const unitKeys = explicitKeys.length ? [...new Set([...resolution.keys, ...explicitKeys])] : resolution.keys;
    const resolvedReview = explicitKeys.length ? resolution.review.filter(term => !explicitKeys.some(key => {
      const [u, id] = key.split(":");
      const unit = units.find(entry => String(entry.unit) === u);
      const item = unit?.removable.find(entry => entry.id === id);
      return item && matchesBaoExclusion(item.label, term);
    })) : resolution.review;
    for (const term of line.without) {
      const hits = allowed.filter(item => matchesBaoExclusion(item.label, term));
      if (hits.length) { if (!product.bundleItems?.length) removable.push(...hits.map(hit => hit.label.toLocaleLowerCase("pt-BR"))); }
      else unconfirmed.push(term);
      // Um componente que menciona o ingrediente mas não permite tirá-lo continua não confirmado.
      if (product.bundleItems?.length && product.bundleItems.some(part => {
        const child = byId.get(part.productId);
        if (!child) return true;
        const published = [child.name, child.description ?? "", ...(child.detailsItems ?? [])];
        return published.some(label => matchesBaoExclusion(label, term)) &&
          !(child.removableIngredients ?? []).some(item => matchesBaoExclusion(item.label, term));
      })) unconfirmed.push(term);
    }
    // Adicional pedido que existe no cadastro entra na conta; o que não casa continua para escolher na tela do item.
    const addons: BaoQuoteRow["addons"] = [], extra: string[] = [];
    for (const term of line.extra ?? []) {
      const hit = addonsFor?.(product).find((addon) => addon.disponivel !== false && ` ${plainSpeech(addon.name)} `.includes(` ${plainSpeech(term)} `));
      if (hit) addons.push({ id: hit.id, name: hit.name, price: hit.price }); else extra.push(term);
    }
    const unitCents = Math.round(product.price * 100) + addons.reduce((sum, addon) => sum + Math.round(addon.price * 100), 0);
    return [{ product, quantity: line.quantity, without: line.without, extra, addons, unit: unitCents / 100, total: unitCents * line.quantity / 100, needsChoice: needsProductChoice(product), removable: [...new Set([...removable, ...resolution.confirmed])], unconfirmed: [...new Set(unconfirmed)], ...(product.bundleItems?.length ? {unitKeys,unitReview:resolvedReview} : {}) }];
  });
  const cents = rows.reduce((sum, row) => sum + Math.round(row.total * 100), 0);
  const subtotal = cents / 100, budget = plan.budget;
  return { rows, missing, /** Nomes do que saiu, para dizer ao cliente o que mudou. */ unavailable, units: rows.reduce((sum, row) => sum + row.quantity, 0), subtotal,
    perPerson: plan.people && rows.length ? Math.ceil(cents / plan.people) / 100 : null,
    overBudget: budget !== null && cents > Math.round(budget * 100) ? (cents - Math.round(budget * 100)) / 100 : null,
    underBudget: budget !== null && cents <= Math.round(budget * 100) ? (Math.round(budget * 100) - cents) / 100 : null };
}

export type BaoBuild = { product: Product; add: { name: string; price: number }[]; remove: string[]; total: number };
/** Composição de restrições: o que já vem, o que pode ser adicionado (com preço) e o que o dono autorizou retirar.
 * Só entra item que precisa de algum ajuste; o que atende como está já aparece na busca. */
export function baoBuildOptions(products: readonly Product[], addonsFor: (product: Product) => readonly { name: string; price: number; disponivel?: boolean }[], terms: readonly string[], excluded: readonly string[], limit = 3): BaoBuild[] {
  const wanted = terms.map(plainSpeech).filter(Boolean), unwanted = excluded.map(plainSpeech).filter(Boolean);
  if (!wanted.length && !unwanted.length) return [];
  const has = (text: string, term: string) => ` ${text} `.includes(` ${term} `) || ` ${text} `.includes(` ${term}s `);
  // Termo que é nome de grupo ("artesanal") filtra o grupo; nunca vira adicional.
  const groupOf = (product: Product) => plainSpeech(product.category).replace(/ais$/, "al");
  const groups = new Set(products.map(groupOf));
  const builds = products.flatMap((product): BaoBuild[] => {
    if (product.disponivel === false || product.bundleItems?.length || /bebida|combo|promoc/.test(plainSpeech(product.category))) return [];
    const inside = plainSpeech([product.name, product.description, ...(product.detailsItems ?? [])].join(" "));
    const group = groupOf(product);
    const add: BaoBuild["add"] = [], remove: string[] = [];
    for (const term of wanted) {
      if (groups.has(term)) { if (group !== term) return []; continue; }
      if (has(inside, term)) continue;
      const addon = addonsFor(product).find((item) => item.disponivel !== false && has(plainSpeech(item.name), term));
      if (!addon) return [];
      add.push({ name: addon.name, price: addon.price });
    }
    for (const term of unwanted) {
      if (!has(inside, term)) continue;
      const allowed = (product.removableIngredients ?? []).find((item) => has(plainSpeech(item.label), term));
      if (!allowed) return [];
      remove.push(allowed.label);
    }
    if (!add.length && !remove.length) return [];
    return [{ product, add, remove, total: (Math.round(product.price * 100) + add.reduce((sum, item) => sum + Math.round(item.price * 100), 0)) / 100 }];
  });
  return builds.sort((a, b) => a.total - b.total).slice(0, limit);
}
