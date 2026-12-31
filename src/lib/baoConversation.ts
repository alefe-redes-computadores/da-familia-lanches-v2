/** Bão — memória da conversa: o que o cliente já disse (pessoas, orçamento, ingredientes, restrições, bebida, preço)
 * continua valendo nas perguntas seguintes. Módulo puro: sem rede, sem gravação, sem pedido. Usa a leitura de intenção
 * do assistente (extractDFLIntent) e não duplica regras de recomendação. */
import { DROP_BUDGET, DROP_VERB, readBaoPeople, readBaoPeopleCorrection, readBaoPeopleDelta, readBaoBudgetDelta, readBaoInlinePeople, speakBao, unglueNumbers } from "@/lib/baoPeople";
import { extractDFLIntent } from "@/lib/dflAssistRecommendations";
import type { DFLHelpAnswer } from "@/lib/dflAssistGuidance";
import type { DeliveryBenefit } from "@/lib/one/deliveryBenefit";
import { isPromotionalProduct } from "@/lib/couponPolicy";

export type BaoContext = {
  people: number | null; budget: number | null; comboOnly: boolean; withDrink: boolean;
  terms: string[]; excluded: string[]; sort: "relevance" | "cheapest" | "expensive";
  /** "x-tudo", "com tudo": o lanche avulso mais completo. */
  loaded?: boolean;
  /** O assunto pedido ("lanches"): vale junto com preço e restrições, e nunca devolve bebida ou acompanhamento no lugar. */
  sandwichOnly?: boolean;
  /** Linha pedida pelo nome ("artesanais", "tradicionais"). */
  line?: BaoLine;
  /** O cliente pediu só bebida ("tem refrigerante?"). */
  drinksOnly?: boolean;
  /** Comparar pelo preço de cada lanche, não pelo total ("o que sai mais barato por pessoa?"). */
  perPerson?: boolean;
};
export const EMPTY_BAO_CONTEXT: BaoContext = { people: null, budget: null, comboOnly: false, withDrink: false, terms: [], excluded: [], sort: "relevance" };
export type BaoLine = "artesanais" | "tradicionais";
export type BaoDrop = "people" | "budget" | "comboOnly" | "withDrink" | "terms" | "excluded" | "sort" | "drinksOnly" | "line";

const plain = (text: string) => String(text ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
// Palavras de conversa que a leitura de intenção devolve como "ingrediente": nunca podem virar filtro de produto.
const BRAND_DRINK = /\b(?:cocas?|cola|kuat|fanta|guarana|sprite|pepsi)\b/;
const brandBesideFood = (said: string) => /\b(?:lanches?|hamburguer\w*|burgers?|sanduiches?|x|xis)\b/.test(said) && BRAND_DRINK.test(said) && !/\bsem (?:a |uma )?(?:coca|cola|kuat|fanta|guarana|sprite|pepsi)/.test(said);
/** A marca pedida junto do lanche vai à parte, com nome e preço do cardápio; nunca é trocada por outra em silêncio. */
export function baoBrandDrinkNote(text: string, products: readonly { name: string; price: number; category: string; disponivel?: boolean }[]): string | null {
  const said = plain(text);
  if (!brandBesideFood(said)) return null;
  const brand = BRAND_DRINK.exec(said)![0].replace(/s$/, "");
  const found = products.filter((item) => item.category === "bebidas" && plain(item.name).includes(brand));
  const drink = found.filter((item) => item.disponivel !== false).sort((a, b) => a.price - b.price)[0];
  if (drink) return `A bebida vai à parte, fora da conta abaixo: ${drink.name}, ${money(drink.price)}. É só incluir na sacola.`;
  return `${brand === "coca" || brand === "cola" ? "Coca-Cola" : brand[0].toUpperCase() + brand.slice(1)} não está disponível agora.`;
}
const CONVERSATION_WORDS = new Set([
  "teto", "limite", "max", "maximo", "orcamento", "queremos", "querendo", "gostaria", "gostariamos", "vamos", "seremos", "somos", "sao", "dizer", "errei", "corrigindo", "corrige", "ops", "desculpa",
  "vdd", "verdade", "muda", "mudar", "troca", "trocar", "ser", "pode", "fome", "isso", "esse", "essa", "tira", "tirar", "limite", "sim", "nao", "quero", "queria",
  "mais", "barato", "barata", "baratos", "baratas", "tambem", "agora", "mas", "ainda", "outra", "outro", "coisa", "opcao", "opcoes",
  "bebida", "bebidas", "refrigerante", "refrigerantes", "refri", "suco", "sucos", "incluida", "incluido", "junto", "vez", "que",
  "pode", "ter", "tenha", "aceito", "preco", "menor", "economico", "economica", "caro", "cara", "ola", "oii", "valor", "total", "ate", "para", "pessoas",
  "diferenca", "entre", "compara", "comparar", "compare", "versus", "qual", "quais", "melhor", "quanto", "custa", "custam", "sai", "fica", "voces", "voce", "tem", "tempo", "demora", "recomenda", "recomendacao", "indica", "indicacao", "bom", "boa", "baratinho", "conta", "cupom", "cupons", "desconto",
  // "quais são os mais baratos", "um combo para compartilhar": verbos e ligações, nunca ingrediente.
  "sao", "estao", "vcs", "compartilhar", "dividir", "galera", "familia", "lanche", "lanches",
  "artesanal", "artesanais", "tradicional", "tradicionais", "sanduiche", "sanduiches",
  // Pedir conselho, explicação ou mudar o limite também é conversa.
  "indicam", "indicaria", "recomendam", "recomendaria", "recomendo", "sugerem", "sugeriria", "escolhe", "escolho", "escolheria", "escolheriam", "escolheu", "deles", "delas", "desses", "dessas", "destes", "destas", "dos", "das", "venha", "vem", "vir", "indica", "indique", "sugere", "sugira", "recomende", "levar", "leva", "gastando", "gastar", "dar", "algum", "alguma", "mim",
  "explica", "explique", "explicar", "porque", "por", "cada", "cabeca", "pessoa", "motivo", "subir", "sobe", "aumentar", "aumenta", "baixar", "baixa", "entao", "maximo", "minimo",
  "tiver", "tivesse", "tivermos", "temos", "apenas", "somente", "amanha", "hoje", "domingo", "segunda", "terca", "quarta", "quinta", "sexta", "sabado", "feira", "hora", "horas", "agendar", "agendado", "orcamento",
  "colocar", "coloca", "deixar", "deixa", "botar", "bota", "por", "volta", "voltar", "mesmo", "passar", "disso", "chegou", "chegaram", "eu", "meu", "meus", "minha", "minhas", "esposa", "esposo", "marido", "mulher", "namorada", "namorado", "filho", "filhos", "filha", "filhas", "crianca", "criancas", "casal", "amigo", "amigos", "adulto", "adultos",
  "nem", "pro", "aumentar", "diminui", "diminuir", "abaixa", "reduz", "conto", "contos", "pila", "reais", "real", "tenho",
  "correcao", "nada", "dois", "duas", "tres", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "pessoa", "uma", "teto",
  "tanto", "faz", "precisa", "esquece", "esquecer", "compensa", "vale", "pena", "abaixo", "acima", "menos",
  "tipo", "tipos", "garrafa", "garrafas", "lata", "latas", "latinha", "latinhas", "acompanhar", "acompanhado", "acompanhada",
  "casa", "gente", "nenhum", "nenhuma", "iguais", "igual", "diferente", "diferentes", "distinto", "distintos", "variado", "variados", "vezes", "aqui", "sejam", "seja", "monta", "montar",
]);
const SANDWICH = /\b(lanches?|sanduiches?|artesana(?:l|is)|hamburgueres|burgers)\b|^(?:(?:quero|queria|tem|um|uma|o|qual|quais|me ve) )*(?:hamburguer|burger)\b/;
const CHEAP = /\b(barat[oa]s?|baratinho|menor preco|mais em conta|economic[oa]s?)\b/;
const PRICEY = /\bmais car[oa]s?\b|\bmaior preco\b/;
const PER_HEAD = /\b(por pessoa|por cabeca|pra cada|para cada|por lanche)\b/;
/** O cliente quer saber o motivo da escolha ou a diferença entre as opções. */
export const isBaoWhy = (text: string) => /\b(por ?que|pq|explic\w*|qual o motivo|diferenca)\b/.test(plain(text));
/** Pedido de escolha ("o mais barato…", "me indica…", "o que dá pra levar…"): é descoberta, não soma de pedido. */
export const isBaoDiscovery = (text: string) => /\b(mais (?:barat[oa]s?|baratinho|car[oa]s?|em conta)|me indic\w+|indica um|recomend\w+|me sugere|o que (?:da|dá) (?:pra|para)|tem algum\w*|qual compensa)\b/.test(plain(text));
/** "Um lanche com frango até 40": o tipo com um critério é pedido de sugestão, não um item chamado "lanche". */
export const isBaoGenericAsk = (text: string) => /\b(um|uma|algum|alguma) (lanche|hamburguer|burger|sanduiche|combo|opcao)\b.*\b(com|sem|ate|barat\w+|para|pra)\b/.test(plain(text));
/** "O hambúrguer mais em conta": o assunto é o lanche, não um ingrediente. */
const AS_SUBJECT = /\b(?:o|um|qual|que|algum) (?:hamburguer|burger)\b/;
/** A frase pede escolha (preço, valor ou pessoas), não só "o que tem ingrediente tal": todas as condições têm de valer juntas. */
export function isBaoRanked(text: string): boolean {
  const said = plain(String(text ?? "").slice(0, 240));
  if (CHEAP.test(said) || PRICEY.test(said)) return true;
  const intent = extractDFLIntent(String(text ?? "").slice(0, 240));
  return intent.budget !== null || intent.people !== null;
}

export function isBaoGreeting(text: string) { return /^(oi+|ola|opa|e ai|bom dia|boa tarde|boa noite|eai)\b[\s!.?]*$/.test(plain(text).trim()); }
export function isBaoRestart(text: string) { return /\b(comecar de novo|comecar do zero|esquece(?:r)? tudo|limpar tudo|outra coisa)\b/.test(plain(text)); }
export const hasBaoConstraint = (ctx: BaoContext) => Boolean(ctx.people || ctx.budget !== null || ctx.comboOnly || ctx.withDrink || ctx.terms.length || ctx.excluded.length || ctx.drinksOnly || ctx.sandwichOnly || ctx.line || ctx.sort !== "relevance");

export type BaoTurnKind = "restart" | "new" | "refine" | "change";
/** Desfazer algo que já foi dito é correção, nunca assunto novo. */
const DROP_COMBO = new RegExp(`\\b(nao quero (?:mais )?combo|sem combo|${DROP_VERB} (?:o )?combos?|nao precisa (?:ser |de )?(?:um )?combo|so lanche|lanche solto)\\b`);
const DRINK_WORD = "(?:bebidas?|refrigerantes?|refris?|sucos?)";
const DROP_DRINK = new RegExp(`\\b(?:sem (?:a |uma |nenhuma )?|nao (?:quero|precisa) (?:mais )?(?:de )?(?:a |uma )?|${DROP_VERB} (?:a |o )?)${DRINK_WORD}\\b`);
const BRING_BACK = /(?<!nao )\b(?:pode(?: (?:colocar|deixar|botar|por|vir com|ter))?|volta|voltar|esquece|deixa)\s+(?:(?:com|o|a|os|as)\s+)?([a-z]{3,})/g;
const DROP_WORD = new RegExp(`\\b(?:${DROP_VERB}|tanto faz|nao precisa (?:de |ter )?)\\s*(?:(?:o|a|os|as)\\s+)?([a-z]{3,})`, "g");
/** "Limpa os filtros", "não precisa tirar nada": as preferências saem; o grupo continua o mesmo. */
const CLEAR_TASTES = new RegExp(`\\b(?:nao (?:precisa|quero) (?:tirar|retirar|remover) nada|pode (?:vir|ser) (?:completo|com tudo que vem)|${DROP_VERB}(?: (?:as|os|essas|esses|minhas|meus|todas as|todos os))? (?:preferencias?|restricoes|restricao))\\b`);
const CLEAR_ALL = new RegExp(`\\b(?:(?:${DROP_VERB}|limp(?:a|e|ar))(?: (?:os|todos os|esses))? filtros?|sem filtros?)\\b`);
/** "Troca a coca por guaraná" substitui o que foi pedido; o resto da conversa continua. */
const SWAP = /\btroc(?:a|ar|que)\s+(?:o |a |os |as )?([a-z]{3,})\s+(?:por|pela|pelo)\s+(?:um |uma |o |a )?([a-z]{3,})/;
const BACK_TO = /\bvolt(?:a|ar|ando)\s+(?:pro|pra|para o|para a|ao|aos)\s+(lanches?|combos?)\b/;
const broughtBack = (said: string, excluded: readonly string[]) => [...said.matchAll(BRING_BACK)].map((match) => match[1]).filter((word) => excluded.includes(word));
/** "Menos de 50 não, até 70": o valor negado não conta. */
const withoutDenied = (text: string) => text.replace(/\b(?:(?:menos de|até|ate|teto de|limite de)\s+(?:R\$\s*)?\d{1,4}(?:[.,]\d{1,2})?(?:\s*reais)?|(?:R\$\s*)?\d{1,4}(?:[.,]\d{1,2})?\s*reais)\s+n[aã]o\s*[,;]?\s*/gi, "");
// Referência ("o dele", "o mesmo") é gramática, não gosto: classe fechada do português, não uma lista de frases.
const REFERENCE_WORD = /^(?:(?:n|d)?(?:el[ea]s?)|(?:n|d)?(?:ess[ea]s?|est[ea]s?|aquel[ea]s?)|aquilo|disso|disto|daquilo|nisso|meus?|minhas?|teus?|tuas?|seus?|suas?|noss[oa]s?|mesm[oa]s?|outr[oa]s?|tod[oa]s?|cujos?|igual|iguais|parecid[oa]s?)$/;
// Verbos que mandam na conversa ("remover", "mostra", "retira"), em qualquer conjugação comum.
const COMMAND_WORD = /^(?:remov|retir|mostr|apag|limp|esquec|desconsider|ignor|liber|cancel|anul|desfaz|fal|diss|exib|list|busc|procur|v[eê]j)(?:a|e|o|i|ar|er|ir|ou|ei|am|em|ado|ada|ido|ida|ando|endo)?$|^(?:ver|vi|tire|tira|tirar|tirou|faz|fazer)$/;
const isConversationWord = (word: string) => CONVERSATION_WORDS.has(word) || REFERENCE_WORD.test(word) || COMMAND_WORD.test(word);
const stripConversation = (terms: string[]) => terms.filter((word) => !isConversationWord(word) && !/^\d+(?:h\d*|hs)?$/.test(word));
/** O cliente pediu a palavra como coisa do cardápio: "com jaca", "tem jaca?", "lanche de jaca" ou só "jaca". */
const askedFor = (said: string, word: string) => new RegExp(`\\b(?:com|de|tem|algum|alguma|sabor|recheio|quero|queria)\\s+(?:(?:o|a|um|uma|muito|bastante)\\s+)?${word}`).test(said)
  || new RegExp(`^\\W*${word}s?\\W*$`).test(said);
const CONTINUES = /^\s*(e|tambem|alem disso|mas|agora|com)\b/;

/** Distingue o que o cliente fez: recomeçou, trouxe uma intenção nova, refinou o pedido ou mudou algo que já tinha dito. */
/** Ingredientes pedidos de verdade: o que o cardápio conhece ou o cliente pediu como coisa do cardápio.
 * O resto é jeito de falar e nunca vira filtro. */
function wantedTerms(text: string, known?: (word: string) => boolean): string[] {
  const said = plain(text), intent = extractDFLIntent(text);
  // Qualificadores de bebida são dados do produto, não preferências de lanche.
  let terms = stripConversation(intent.terms).filter(word => !/^(zero|diet|light|lata|latinha|garrafa|ml|litro)$/.test(word));
  if (AS_SUBJECT.test(said)) terms = terms.filter((word) => !/^(?:hamburguer|burger)$/.test(word));
  if (!known) return terms;
  return terms.filter((word) => known(word) || askedFor(said, word));
}

export function classifyBaoTurn(previous: BaoContext, text: string, known?: (word: string) => boolean): BaoTurnKind {
  if (isBaoRestart(text)) return "restart";
  if (!hasBaoConstraint(previous)) return "new";
  // Corrigir quantas pessoas não é assunto novo: orçamento, combo e o resto continuam valendo.
  if (previous.people !== null && (readBaoPeopleCorrection(text) !== null || readBaoPeopleDelta(text) !== null || readBaoInlinePeople(text) !== null)) return "change";
  const told = plain(text);
  const dropsTerm = [...told.matchAll(DROP_WORD)].some((match) => previous.terms.includes(match[1]) || previous.excluded.includes(match[1]));
  if (CLEAR_ALL.test(told) || CLEAR_TASTES.test(told) || DROP_BUDGET.test(told) || DROP_COMBO.test(told) || DROP_DRINK.test(told) || SWAP.test(told) || BACK_TO.test(told) || readBaoBudgetDelta(text) !== null || dropsTerm || broughtBack(told, previous.excluded).length) return "change";
  const raw = unglueNumbers(text).slice(0, 240), said = plain(raw), intent = extractDFLIntent(raw);
  const terms = wantedTerms(raw, known);
  // Ingrediente novo sem "e com…" é outro assunto: restrições antigas não acompanham.
  if (terms.some((word) => !previous.excluded.includes(word)) && !CONTINUES.test(said)) return "new";
  const changesValue = (intent.people !== null && previous.people !== null && intent.people !== previous.people)
    || (intent.budget !== null && previous.budget !== null && intent.budget !== previous.budget)
    || /\b(sem (?:a |uma )?(?:bebidas?|refrigerantes?|refri)|nao quero combo|sem combo|lanche solto|pode ter|aceito)\b/.test(said)
    || terms.some((word) => previous.excluded.includes(word));
  return changesValue ? "change" : "refine";
}

/** Junta a nova fala ao que já foi dito e informa que tipo de fala foi. Pessoas e orçamento são substituídos quando repetidos;
 * restrições se acumulam; uma intenção nova começa limpa (só a quantidade de pessoas é mantida); "pode ter X" desfaz "sem X". */
export function mergeBaoTurnWithKind(previous: BaoContext, text: string, known?: (word: string) => boolean): { ctx: BaoContext; kind: BaoTurnKind } {
  const kind = classifyBaoTurn(previous, text, known);
  // "Outra coisa" troca o que se procura, mas quantas pessoas vão comer continua valendo.
  if (kind === "restart") return { ctx: { ...EMPTY_BAO_CONTEXT, people: /\b(comecar|esquece|limpar)/.test(plain(text)) ? null : previous.people }, kind };
  const raw = withoutDenied(unglueNumbers(speakBao(text)).slice(0, 240));
  const said = plain(raw);
  const intent = extractDFLIntent(raw);
  const base: BaoContext = kind === "new" ? { ...EMPTY_BAO_CONTEXT, people: previous.people } : previous;
  // Conversa guardada antes pode trazer palavra que nunca foi gosto: ela sai na próxima fala.
  const next: BaoContext = { ...base, terms: stripConversation(base.terms), excluded: stripConversation(base.excluded) };
  // A correção de pessoas não encerra a leitura: teto, bebida e retiradas da mesma frase continuam valendo.
  const corrected = previous.people !== null ? readBaoPeopleCorrection(raw) ?? readBaoInlinePeople(raw) : null;
  const alsoSays = intent.budget !== null || intent.hasExclusion || /\b(sem|tira|bebidas?|refri\w*|cocas?|sucos?|combos?|com|teto|maximo|barat\w*)\b/.test(said);
  if (corrected !== null && !alsoSays) return { ctx: { ...next, people: corrected }, kind };
  const delta = previous.people !== null ? readBaoPeopleDelta(raw) : null;
  if (delta !== null) return { ctx: { ...next, people: Math.max(1, previous.people! + delta) }, kind };
  const group = readBaoPeople(raw) ?? intent.people;
  if (corrected !== null) next.people = corrected;
  else if (group) next.people = group;
  const budgetDelta = readBaoBudgetDelta(raw);
  if (DROP_BUDGET.test(said)) next.budget = null;
  else if (budgetDelta !== null) { if (previous.budget !== null) next.budget = Math.max(0, previous.budget + budgetDelta); }
  else if (intent.budget !== null) next.budget = intent.budget;
  const noCombo = DROP_COMBO.test(said);
  if (noCombo) next.comboOnly = false; else if (intent.comboOnly) next.comboOnly = true;
  // "lanches até 15" depois de "combos": o assunto mudou para lanche.
  else if (/\blanches?\b/.test(said) && !/\b(combos?|promoc)/.test(said)) next.comboOnly = false;
  const dropDrink = DROP_DRINK.test(said);
  if (dropDrink) next.withDrink = false;
  else if (/\b(?:com|e|incluindo|inclui|incluida|mais uma|tambem)\s+(?:uma |a |um |o )?(?:bebidas?|refrigerantes?|refri|sucos?)\b|\bbebida (?:incluida|junto)\b/.test(said)) next.withDrink = true;
  if (CHEAP.test(said)) { next.sort = "cheapest"; delete next.perPerson; }
  else if (PRICEY.test(said)) { next.sort = "expensive"; delete next.perPerson; }
  if (PER_HEAD.test(said)) { next.perPerson = true; if (next.sort === "relevance") next.sort = "cheapest"; }
  const excluded = intent.excludedTerms.filter((word) => !/^combos?$/.test(word) && !/^bebidas?$/.test(word) && !isConversationWord(word));
  next.excluded = [...new Set([...next.excluded, ...excluded])];
  let terms = wantedTerms(raw, known);
  // "tira o bacon" derruba o pedido anterior de bacon; "tanto faz o bacon" só deixa de exigir.
  const indifferent = [...said.matchAll(DROP_WORD)].map((match) => match[1]);
  // "pode colocar cebola", "volta a cebola": a retirada é desfeita sem virar exigência.
  const returned = broughtBack(said, next.excluded);
  // "tira a coca" desiste da bebida pedida; não é ingrediente a retirar do lanche.
  next.excluded = next.excluded.filter((word) => !returned.includes(word) && !(BRAND_DRINK.test(word) && indifferent.includes(word)));
  next.terms = next.terms.filter((word) => !next.excluded.includes(word) && !indifferent.includes(word));
  terms = terms.filter((word) => !indifferent.includes(word) && !excluded.includes(word) && !returned.includes(word));
  // "com bacon" / "pode ter bacon": a preferência mudou, então a restrição antiga sai.
  const allowed = terms.filter((word) => next.excluded.includes(word));
  if (allowed.length) { next.excluded = next.excluded.filter((word) => !allowed.includes(word)); if (/\b(pode ter|aceito)\b/.test(said)) terms = terms.filter((word) => !allowed.includes(word)); }
  // "Tem refrigerante?" é pedido de bebida; "com refrigerante" é bebida junto do lanche.
  const drinkWord = /\b(?:bebidas?|refrigerantes?|refris?|sucos?)\b/.test(said);
  const drinkAlong = /\b(?:com|e|incluindo|inclui|incluida|sem|tambem|mais)\b[a-z ]{0,8}\b(?:bebidas?|refrigerantes?|refris?|sucos?)\b|\bbebida (?:incluida|junto)\b/.test(said);
  terms = terms.filter((word) => !/^(?:refrigerante|refri|bebida|suco)s?$/.test(word));
  // "um lanche e uma coca": a marca é um segundo item (ver baoBrandDrinkNote), não um ingrediente do lanche.
  if (/\b(?:x|xis)[ -]?t[uo]do\b|\bcom t[uo]do\b/.test(said)) { next.loaded = true; next.sandwichOnly = true; next.comboOnly = false; }
  if (brandBesideFood(said)) {
    const drinkQualifiers = /^(?:zero|diet|light|normal|tradicional|gelad[oa]|lata|garrafa|pet|vidro|long|neck|\d+ml|\d+l)$/;
    const isDrinkQualifier = (word: string) =>
      BRAND_DRINK.test(word) || (drinkQualifiers.test(word) && new RegExp(`\\b(?:cocas?|cola|kuat|fanta|guarana|sprite|pepsi|refrigerantes?|refris?|bebidas?|sucos?)\\s+${word}\\b|\\b${word}\\s+(?:cocas?|cola|kuat|fanta|guarana|sprite|pepsi|refrigerantes?|refris?|bebidas?|sucos?)\\b`).test(said));
    terms = terms.filter((word) => !isDrinkQualifier(word));
    next.terms = next.terms.filter((word) => !isDrinkQualifier(word));
  }
  // Bebida citada junto de quantas pessoas ou de retiradas do lanche acompanha a refeição, não a substitui.
  if (drinkWord && !drinkAlong && !dropDrink && !terms.length && (corrected !== null || readBaoPeople(raw) !== null || intent.hasExclusion)) { next.withDrink = true; delete next.drinksOnly; }
  else if (dropDrink) delete next.drinksOnly;
  else if (drinkWord && !drinkAlong && !terms.length) { next.drinksOnly = true; next.comboOnly = false; next.withDrink = false; next.terms = []; }
  else if (terms.length || intent.comboOnly || next.withDrink) delete next.drinksOnly;
  // O assunto e a linha valem até o cliente trocar de assunto (bebida) ou recomeçar.
  if (next.drinksOnly) { delete next.sandwichOnly; delete next.line; }
  else {
    if (SANDWICH.test(said) || AS_SUBJECT.test(said)) next.sandwichOnly = true;
    const line: BaoLine | null = /\bartesana(l|is)\b/.test(said) ? "artesanais" : /\btradiciona(l|is)\b/.test(said) ? "tradicionais" : null;
    if (line) next.line = line;
  }
  if (terms.length) next.terms = CONTINUES.test(said) && kind !== "new" ? [...new Set([...next.terms, ...terms])] : terms;
  const swap = SWAP.exec(said);
  if (swap && !CONVERSATION_WORDS.has(swap[2])) {
    const [, out, into] = swap;
    const asked = previous.terms.includes(out);
    next.terms = [...new Set([...previous.terms.filter((word) => word !== out), into])];
    next.excluded = next.excluded.filter((word) => word !== into);
    // Trocar um ingrediente que vem no lanche é tirar um e pedir o outro; bebida trocada só substitui.
    if (!asked && !BRAND_DRINK.test(out)) next.excluded = [...new Set([...next.excluded, out])];
    delete next.drinksOnly;
  }
  if (CLEAR_TASTES.test(said) || CLEAR_ALL.test(said)) { next.terms = []; next.excluded = []; }
  if (CLEAR_ALL.test(said)) { next.budget = null; next.comboOnly = false; next.withDrink = false; delete next.sandwichOnly; delete next.line; delete next.drinksOnly; }
  const back = BACK_TO.exec(said);
  if (back) {
    delete next.drinksOnly;
    next.terms = next.terms.filter((word) => word !== "pro");
    if (back[1].startsWith("combo")) { next.comboOnly = true; delete next.sandwichOnly; } else { next.comboOnly = false; next.sandwichOnly = true; }
  }
  next.terms = next.terms.filter(word => !/^(zero|diet|light|lata|latinha|garrafa|ml|litro)$/.test(word));
  next.excluded = next.excluded.filter(word => !/^(zero|diet|light|lata|latinha|garrafa|ml|litro)$/.test(word));
  return { ctx: next, kind };
}
export const mergeBaoTurn = (previous: BaoContext, text: string): BaoContext => mergeBaoTurnWithKind(previous, text).ctx;

/** O que ficou para trás quando uma intenção nova começou (para avisar o cliente com transparência). */
export function describeDroppedBaoContext(previous: BaoContext, next: BaoContext): string[] {
  const dropped: string[] = [];
  if (previous.budget !== null && next.budget === null) dropped.push(`o limite de ${money(previous.budget)}`);
  if (previous.comboOnly && !next.comboOnly) dropped.push("“só combos”");
  if (previous.withDrink && !next.withDrink) dropped.push("“com bebida”");
  if (previous.excluded.length && !next.excluded.length) dropped.push(`“sem ${previous.excluded.join(", ")}”`);
  if (previous.line && !next.line) dropped.push(`“só ${previous.line}”`);
  if (previous.sort !== "relevance" && next.sort === "relevance") dropped.push("a ordem por preço");
  return dropped;
}

/** Só o que muda a escolha é dito, e do jeito que se fala: um limite ou uma retirada que deixou de valer. */
export function baoContinuityNote(previous: BaoContext, next: BaoContext): string | undefined {
  const lines: string[] = [];
  if (previous.excluded.length && !next.excluded.length) lines.push(`Agora não estou mais tirando ${previous.excluded.join(" e ")}. Se ainda quiser sem, é só falar.`);
  if (previous.budget !== null && next.budget === null) lines.push(`Desta vez sem o limite de ${money(previous.budget)}.`);
  return lines.join(" ") || undefined;
}

/** Retira um item do contexto (usado para relaxar uma busca sem resultado). */
export function dropFromBaoContext(ctx: BaoContext, key: BaoDrop): BaoContext {
  const next: BaoContext = { ...ctx, terms: [...ctx.terms], excluded: [...ctx.excluded] };
  if (key === "people") next.people = null; else if (key === "budget") next.budget = null;
  else if (key === "comboOnly") next.comboOnly = false; else if (key === "withDrink") next.withDrink = false;
  else if (key === "line") delete next.line; else if (key === "terms") next.terms = []; else if (key === "drinksOnly") delete next.drinksOnly; else if (key === "excluded") next.excluded = []; else next.sort = "relevance";
  return next;
}

/** Consulta entendida pelo motor de recomendação: ingredientes + restrições; pessoas, orçamento e combos vão em campos próprios. */
export function baoRecommendationRequest(ctx: BaoContext) {
  const query = [ctx.terms.join(" "), ctx.excluded.length ? `sem ${ctx.excluded.join(" e ")}` : ""].filter(Boolean).join(" ");
  return { query, people: ctx.people ?? undefined, budget: ctx.budget ?? undefined, onlyCombos: ctx.comboOnly || undefined, sort: ctx.sort } as const;
}

const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export function describeBaoContext(ctx: BaoContext): string {
  return [
    ctx.people ? `Para ${ctx.people} ${ctx.people === 1 ? "pessoa" : "pessoas"}` : "",
    ctx.comboOnly ? "só combos" : "",
    ctx.drinksOnly ? "bebidas" : "",
    ctx.sandwichOnly && !ctx.comboOnly ? (ctx.line ? `lanches ${ctx.line}` : "lanches") : ctx.line ? `linha ${ctx.line}` : "",
    ctx.withDrink ? "com bebida" : "",
    ctx.terms.length ? `com ${ctx.terms.join(", ")}` : "",
    ctx.excluded.length && !ctx.drinksOnly ? `sem ${ctx.excluded.join(", ")}` : "",
    ctx.drinksOnly ? "" : ctx.perPerson ? "menor preço por lanche" : ctx.sort === "cheapest" ? "do mais barato" : ctx.sort === "expensive" ? "do mais caro" : "",
    ctx.budget !== null ? `até ${money(ctx.budget)}` : "",
  ].filter(Boolean).join(" · ");
}

/** Resposta de entrega grátis a partir do benefício já calculado pelo carrinho (sempre estimativa; o bairro decide no checkout). */
export const isBaoDeliveryQuestion = (query: string) => /\b(entrega|frete)\s+gratis|\bgratis\b.*\b(entrega|frete)\b|falta(?:m)?\b.*\b(entrega|frete)\b/.test(plain(query));
export function baoDeliveryAnswer(query: string, benefit: DeliveryBenefit | null, cartUnits: number): DFLHelpAnswer | null {
  if (!isBaoDeliveryQuestion(query)) return null;
  const base = { topic: "address", action: "cart", actionLabel: "Ver sacola" } as const;
  if (benefit?.state === "pickup") return { ...base, title: "Retirada sem taxa de entrega", guidance: "Para retirada não há taxa de entrega. A entrega grátis só vale para pedidos com entrega." };
  if (!benefit || benefit.state === "unavailable" || (benefit.state === "estimate" && benefit.threshold === null)) {
    return { ...base, title: "Entrega grátis", guidance: "Não encontrei uma regra de entrega grátis publicada agora. Confira a taxa na sacola, depois de informar o bairro." };
  }
  if (benefit.state === "address_needed") return { ...base, title: "Depende do bairro", guidance: "A regra de entrega grátis muda de bairro para bairro. Informe o endereço na sacola para ver o valor exato." };
  if (benefit.threshold !== null && benefit.missing !== null) {
    if (!cartUnits) return { ...base, title: "Entrega grátis", guidance: `A estimativa de entrega grátis começa em ${money(benefit.threshold)} em pedidos. Escolha seus itens e a sacola mostra quanto falta.`, caution: "O bairro informado no checkout confirma o valor." };
    // Com itens na sacola a conversa usa baoDeliveryEconomy (progresso real e linguagem proporcional); este texto é só o plano B.
    if (benefit.missing > 0) return { ...base, title: `Faltam ${money(benefit.missing)}`, guidance: `A estimativa de entrega grátis começa em ${money(benefit.threshold)}, dependendo do bairro.`, caution: "É uma estimativa: o bairro informado no checkout confirma a taxa." };
    return { ...base, title: "Meta estimada alcançada", guidance: "Sua sacola já alcança a estimativa de entrega grátis.", caution: "O bairro informado no checkout confirma a taxa." };
  }
  return null;
}

/** Diagnóstico de busca sem resultado: descobre, com evidência, o que realmente impede — um critério sozinho, uma combinação, ou nada que o cardápio publicado atenda. */
export type BaoBlocker = { key: BaoDrop; label: string };
export type BaoDiagnosis = { kind: "single" | "combination" | "none"; blockers: BaoBlocker[] };
export function diagnoseBaoEmpty(ctx: BaoContext, count: (candidate: BaoContext) => number): BaoDiagnosis {
  const present: BaoBlocker[] = [];
  if (ctx.budget !== null) present.push({ key: "budget", label: `o limite de ${money(ctx.budget)}` });
  if (ctx.withDrink) present.push({ key: "withDrink", label: "a bebida incluída" });
  if (ctx.comboOnly) present.push({ key: "comboOnly", label: "“só combos”" });
  if (ctx.line) present.push({ key: "line", label: `“só ${ctx.line}”` });
  if (ctx.excluded.length) present.push({ key: "excluded", label: `“sem ${ctx.excluded.join(", ")}”` });
  if (ctx.terms.length) present.push({ key: "terms", label: `“${ctx.terms.join(", ")}”` });
  // Evidência: um critério "impede sozinho" quando, aplicado sozinho ao cardápio, já não sobra nada.
  const only = (keys: BaoDrop[]): BaoContext => {
    let next: BaoContext = { ...ctx, terms: [...ctx.terms], excluded: [...ctx.excluded] };
    for (const item of present) if (!keys.includes(item.key)) next = dropFromBaoContext(next, item.key);
    return dropFromBaoContext(next, "sort");
  };
  const solo = present.filter((item) => count(only([item.key])) === 0);
  if (solo.length) {
    let relaxed = ctx; for (const item of solo) relaxed = dropFromBaoContext(relaxed, item.key);
    return count(relaxed) > 0 ? { kind: "single", blockers: solo } : { kind: "none", blockers: [] };
  }
  for (let a = 0; a < present.length; a++) for (let b = a + 1; b < present.length; b++) {
    if (count(only([present[a].key, present[b].key])) === 0) return { kind: "combination", blockers: [present[a], present[b]] };
  }
  return present.length > 2 && count(ctx) === 0 ? { kind: "combination", blockers: present } : { kind: "none", blockers: [] };
}
export function describeBaoDiagnosis(d: BaoDiagnosis): string {
  if (d.kind === "single") return d.blockers.length === 1 ? `Com ${d.blockers[0].label} não sobrou nada. Tirando isso, tenho opções pra você.` : `Não sobrou nada por causa de ${d.blockers.map((b) => b.label).join(" e de ")}.`;
  if (d.kind === "combination") return `Juntando ${d.blockers.map((b) => b.label).join(" com ")}, não sobrou nenhuma opção.`;
  return "Não achei no cardápio nada que atenda esse pedido. A equipe pode te ajudar a escolher.";
}

/** Economia da entrega grátis com linguagem proporcional ao progresso real. Sem taxa confirmada não há "custo efetivo": só se compara o que é publicado. */
export type BaoEconomy = {
  percent: number; subtotal: number; threshold: number; missing: number; reached: boolean;
  headline: string; summary: string; lines: string[];
  options: { productId: string; name: string; price: number; newSubtotal: number; excess: number }[];
};
export function baoDeliveryEconomy(
  benefit: DeliveryBenefit | null, subtotal: number,
  complements: { productId: string; name: string; price: number }[], fee: number | null = null,
): BaoEconomy | null {
  if (!benefit || benefit.state !== "estimate" || benefit.threshold === null || benefit.missing === null || !(benefit.threshold > 0) || !Number.isFinite(subtotal)) return null;
  const threshold = benefit.threshold, missing = benefit.missing, reached = missing <= 0;
  const percent = Math.max(0, Math.min(100, Math.round((subtotal / threshold) * 100)));
  const headline = reached ? "Meta estimada alcançada"
    : percent >= 80 ? `Falta pouco: ${money(missing)}`
    : percent >= 40 ? `Faltam ${money(missing)}`
    : `Ainda faltam ${money(missing)}`;
  const summary = `Sua sacola está em ${money(subtotal)}. A entrega grátis pode estar disponível a partir de ${money(threshold)}, dependendo do bairro.`;
  const lines: string[] = [];
  const options: BaoEconomy["options"] = [];
  if (!reached) {
    // Só entram complementos relevantes cujo preço, sozinho, fecha a diferença: nada de empurrar item aleatório.
    const ranked = complements.filter((item) => Number.isFinite(item.price) && item.price >= missing).sort((a, b) => (a.price - missing) - (b.price - missing)).slice(0, 2);
    for (const item of ranked) options.push({ productId: item.productId, name: item.name, price: item.price, newSubtotal: subtotal + item.price, excess: item.price - missing });
    if (!options.length) lines.push("Nenhum complemento relevante fecha essa diferença sozinho. Não vale encher a sacola só por isso.");
    if (percent < 40) lines.push("A diferença é grande em relação ao pedido: confira a taxa do seu bairro na sacola antes de decidir.");
    if (fee !== null) for (const option of options) lines.push(option.price > fee ? `${option.name} custa mais que a taxa de ${money(fee)}: não compensa só pela gratuidade.` : `${option.name} custa menos que a taxa de ${money(fee)}.`);
    else if (options.length) lines.push("A taxa depende do bairro e aparece na sacola: só compensa completar se você já queria o item.");
  }
  return { percent, subtotal, threshold, missing, reached, headline, summary, lines, options };
}

/** Pergunta sobre ingrediente: o cliente quer SABER, não filtrar. "Tem bacon no X-Burger?" consulta o cardápio publicado e não vira
 * restrição nem muda o que já foi pedido; "sem bacon" sozinho continua sendo restrição da busca. */
export type BaoIngredientQuestion = {
  /** com = contém/acompanha; sem = dá para tirar; adicionar = dá para colocar. */
  polarity: "com" | "sem" | "adicionar";
  term: string;
  /** Produto ou categoria perguntados; vazio quando a pergunta é sobre o cardápio todo. */
  subject: string;
  /** "produto" quando a pergunta nomeia um item; "lista" quando pede quais itens têm. */
  scope: "produto" | "lista";
};
const ART = "(?:o |a |os |as |um |uma )?";
const TERM = "([a-z0-9]{3,}(?: [a-z0-9]{3,})?)";
const PRODUCT_PREPOSITION = "(?:n[oa]s?|em|d[oa]s?|do|da|para o|para a)";
/** Reconhece só perguntas explícitas; frases de pedido ("quero lanche com bacon") seguem para a busca. */
export function parseBaoIngredientQuestion(text: string): BaoIngredientQuestion | null {
  const said = plain(String(text ?? "").slice(0, 240)).replace(/[^a-z0-9]+/g, " ").trim();
  if (!said) return null;
  const clean = (value: string) => value.replace(/\b(?:o|a|os|as|um|uma|do|da|no|na|de)\b/g, " ").replace(/\s+/g, " ").trim();
  let m: RegExpExecArray | null;
  // Dá para tirar/retirar X do Y?
  if ((m = new RegExp(`^(?:da pra|da para|posso|pode|consigo|tem como|e possivel) (?:eu )?(?:tirar|retirar|remover|pedir sem) ${ART}${TERM} ${PRODUCT_PREPOSITION} (.+)$`).exec(said))) {
    const subject = clean(m[2]); return subject ? { polarity: "sem", term: clean(m[1]), subject, scope: "produto" } : null;
  }
  // Dá para colocar/adicionar X no Y?
  if ((m = new RegExp(`^(?:da pra|da para|posso|pode|consigo|tem como|e possivel) (?:eu )?(?:adicionar|colocar|botar|por|acrescentar|pedir mais) ${ART}${TERM} ${PRODUCT_PREPOSITION} (.+)$`).exec(said))) {
    const subject = clean(m[2]); return subject ? { polarity: "adicionar", term: clean(m[1]), subject, scope: "produto" } : null;
  }
  // Tem X no Y? / Vem X no Y? / O Y tem X? / O Y vem com X?
  if ((m = new RegExp(`^(?:tem|vem|leva|contem|possui|existe) ${ART}${TERM} ${PRODUCT_PREPOSITION} (.+)$`).exec(said))) {
    const subject = clean(m[2]); return subject ? { polarity: "com", term: clean(m[1]), subject, scope: "produto" } : null;
  }
  if ((m = new RegExp(`^${ART}(.+?) (?:tem|vem com|vem|leva|contem|possui) ${ART}${TERM}$`).exec(said))) {
    const subject = clean(m[1]);
    if (subject && !/^(?:quais|que|qual|algum|alguma|tem|voces|vcs)\b/.test(subject)) return { polarity: "com", term: clean(m[2]), subject, scope: "produto" };
  }
  // Quais lanches têm X? / Tem algum lanche com X? / O que tem com X?
  if ((m = new RegExp(`^(?:quais|que|qual) (?:(lanches?|combos?|opcoes|itens|produtos|hamburgueres?) )?(?:tem|tem com|vem com|levam|leva|contem|possuem|com) ${ART}${TERM}$`).exec(said))
    || (m = new RegExp(`^(?:tem|existe|voces tem|vcs tem) (?:algum|alguma|algum item|algum produto)? ?(lanches?|combos?|hamburguer|itens|produtos)? ?(?:com) ${ART}${TERM}$`).exec(said))) {
    const subject = (m[1] ?? "").replace(/^(?:opcoes|itens|produtos)$/, "");
    return { polarity: "com", term: clean(m[2]), subject, scope: "lista" };
  }
  return null;
}

/** Texto de busca no formato do índice de relações do cardápio (módulo GPT): "<produto> com|sem <ingrediente>". */
export function baoRelationQuery(question: BaoIngredientQuestion) {
  const polarity = question.polarity === "sem" ? "sem" : "com";
  return `${question.subject ? question.subject + " " : ""}${polarity} ${question.term}`.trim();
}
/** Produtos do cardápio confirmado que a pergunta nomeia (palavras inteiras, sem acento). */
export function baoSubjectProducts<T extends { name: string }>(products: readonly T[], subject: string): T[] {
  const needle = ` ${plain(subject).replace(/[^a-z0-9]+/g, " ").trim()} `;
  if (needle.trim() === "") return [];
  const flat = (name: string) => ` ${plain(name).replace(/[^a-z0-9]+/g, " ").trim()} `;
  const found = products.filter((product) => flat(product.name).includes(needle));
  // Nome exato ganha: "Trem" é o lanche Trem, não todo combo que o cita.
  const exact = found.filter((product) => flat(product.name) === needle);
  return exact.length ? exact : found;
}
/** Comparação pedida com nome que não é item do cardápio ("x salada"): mostra os parecidos e pede os dois nomes, sem virar busca. */
export function baoCompareUnknown<T extends { id: string; name: string }>(asked: readonly [string, string], found: readonly (readonly T[])[], without: readonly string[]): BaoIngredientAnswer {
  const unknown = asked.filter((_, index) => found[index]?.length !== 1);
  const rows = found.flatMap((items) => items.slice(0, 2)).filter((item, index, all) => all.findIndex((other) => other.id === item.id) === index);
  const names = unknown.map((name) => `“${name}”`).join(" e ");
  return {
    text: [`${names} ${unknown.length > 1 ? "não apontam" : "não aponta"} para um item só do cardápio.`,
      rows.length ? "Veja os parecidos abaixo ou me diga os dois nomes como aparecem para eu comparar." : "Me diga os dois nomes como aparecem no cardápio para eu comparar.",
      without.length ? `Anotei: sem ${without.join(", ")}.` : ""].filter(Boolean).join(" "),
    rows: rows.map((item) => ({ id: item.id, name: item.name, action: "Ver", kind: "view" as const })),
  };
}
export type BaoIngredientAnswer = { collection?: boolean;
  /** ER33: ingrediente confirmado em todos os itens da coleção. */
  contains?: string;
  /** Frase natural do Bão; sem título técnico. */
  text: string;
  rows: { id: string; name: string; /** Só quando traz informação nova (ex.: preço do adicional). */ detail?: string; action: string; kind: "view" | "personalize" }[];
  /** Quando só há um item possível, atalho para ver os ingredientes dele. */
  openId?: string;
  /** Rótulo do atalho para o item (padrão: Ver ingredientes). */
  openLabel?: string;
  /** Aviso de alergia: o chamador mostra uma única vez na conversa. */
  allergyNote?: boolean;
};
type RelationHitLike = { id: string; match: "included" | "configurable" | "not-listed" | "removable" | "similar"; priceCents?: number };
export const BAO_ALLERGY_NOTE = "Em caso de alergia, confirme com a equipe. Não podemos garantir ausência de contaminação cruzada.";
const cap = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);
const moneyBR = (cents: number) => (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
/** Resposta natural e honesta: só afirma o que o cardápio confirma; falta de dado nunca vira "não tem". */
export function baoIngredientAnswer(
  question: BaoIngredientQuestion, hits: readonly RelationHitLike[],
  env: { ready: boolean; subjectMatches: number; subjectName?: string; subjectIngredients?: readonly string[]; subjectComplete?: boolean; subjectNoRemovals?: boolean; nameOf: (id: string) => string | undefined; singleId?: string },
): BaoIngredientAnswer {
  const term = question.term;
  const subject = env.subjectMatches === 1 && env.subjectName ? env.subjectName : question.subject;
  if (!env.ready) return { rows: [], text: "Não consegui conferir o cardápio agora. Abra o item para ver os ingredientes ou fale com a equipe." };
  if (question.scope === "produto" && env.subjectMatches === 0) return { rows: [], text: "Não achei esse item no cardápio. Me diga o nome como aparece lá." };
  // Lista ("quais têm bacon?") só com o que já vem no item; adicional é outra coisa e só aparece quando se pergunta por um item.
  const included = hits.filter((hit) => hit.match === "included"), extras = hits.filter((hit) => hit.match === "configurable");
  const extraOnly = question.polarity !== "sem" && question.scope === "produto" && !included.length && extras.length > 0;
  const wanted = question.polarity === "sem" ? hits.filter((hit) => hit.match === "removable")
    : question.polarity === "adicionar" ? [...included, ...extras] : question.scope === "lista" ? included : [...included, ...(extraOnly ? extras : [])];
  const rows = wanted.slice(0, 12).flatMap((hit) => {
    const name = env.nameOf(hit.id); if (!name) return [];
    const detail = hit.match === "configurable" ? `${cap(term)} extra${hit.priceCents !== undefined ? `\u00a0+\u00a0${moneyBR(hit.priceCents)}` : ""}` : undefined;
    const personalize = hit.match === "removable" || hit.match === "configurable";
    return [{ id: hit.id, name, detail, action: personalize ? "Personalizar" : "Ver lanche", kind: personalize ? "personalize" as const : "view" as const }];
  });
  if (!rows.length) {
    const openId = question.scope === "produto" && env.subjectMatches === 1 ? env.singleId : undefined;
    const known = (env.subjectIngredients ?? []).filter(Boolean).slice(0, 12);
    // Em vez de só "não sei", mostra o que o cardápio informa do item: a pessoa vê a lista e decide.
    if (question.polarity === "com" && openId && known.length && !env.subjectComplete) return { rows: [], allergyNote: true,
      text: `${cap(subject)} leva: ${known.join(", ")}. ${cap(term)} não aparece nessa lista, mas ela pode não estar completa. Na dúvida, confira com nossa equipe.` };
    const the = /^(?:o|a)\b/.test(subject) ? "" : "o ";
    const inList = known.some((item) => plain(item).includes(plain(term)));
    // Lista que o dono declarou completa: aí sim dá para dizer que o ingrediente não faz parte.
    if (openId && env.subjectComplete && known.length && !inList) {
      if (question.polarity === "com") return { rows: [], openId, allergyNote: true, text: `Não, ${the}${subject} não leva ${term}.` };
      if (question.polarity === "sem") return { rows: [], openId, allergyNote: true, text: `${cap(subject)} não leva ${term}, então não há o que tirar.` };
    }
    // Retirada: cada situação vem do mesmo cadastro do produto (nunca de uma lista própria do Bão):
    // permitida (já está em `rows`); lanche definido sem retirada; ingrediente confirmado sem retirada decidida; ingrediente fora da lista; sem lista.
    if (question.polarity === "sem" && openId) {
      if (env.subjectNoRemovals) return { rows: [], openId, allergyNote: true, text: `${cap(subject)} sai como está no cardápio, sem retirada de ingredientes. Posso te mostrar os ingredientes.` };
      if (inList) return { rows: [], openId, openLabel: "Deixar observação", allergyNote: true,
        text: `Para tirar ${term} d${/^(?:a|e)\b/.test(subject) ? "a" : "o"} ${subject}, deixe um recado na observação do item. A equipe confere.` };
      if (known.length) return { rows: [], openId, allergyNote: true,
        text: `${cap(subject)} leva: ${known.join(", ")}. ${cap(term)} não aparece nessa lista, mas ela pode não estar completa. Na dúvida, confira com nossa equipe.` };
    }
    if (question.scope === "lista") return { rows: [], text: `Não encontrei item com ${term} confirmado no cardápio. Alguns itens não trazem a lista completa de ingredientes, então vale conferir com a equipe.` };
    const doubt = question.polarity === "sem" ? `se dá para tirar ${term} d${/^(?:a|e)\b/.test(subject) ? "a" : "o"} ${subject}` : question.polarity === "adicionar" ? `se dá para adicionar ${term} ao ${subject}` : `se ${/^(?:o|a)\b/.test(subject) ? "" : "o "}${subject} leva ${term}`;
    return { rows: [], openId, allergyNote: true, text: `Não consegui confirmar ${doubt}. ${openId ? "Posso te mostrar os ingredientes disponíveis ou você pode conferir com nossa equipe." : "Você pode conferir os ingredientes no item ou com nossa equipe."}` };
  }
  const asList = question.scope === "lista" || env.subjectMatches > 1;
  const lead = asList ? (rows.length === 1 ? `Encontrei esta opção que leva ${term} no cardápio:` : `Encontrei estas ${rows.length} opções que levam ${term} no cardápio:`)
    : question.polarity === "sem" ? `Dá sim! ${cap(subject)} pode sair sem ${term}. É só combinar na observação do item.`
    : question.polarity === "adicionar" ? `Dá sim! Você pode personalizar seu ${subject} e adicionar ${term}.`
    : extraOnly ? `${cap(term)} não aparece entre os ingredientes confirmados d${/^a\b/.test(subject) ? "a" : "o"} ${subject}, mas dá para adicionar como adicional.`
    : `Sim, ${subject} leva ${term}.`;
  // ER33: "quais têm X?" vira coleção com foto; só entra quem tem X confirmado na composição.
  const discovery = question.scope === "lista" && question.polarity === "com" && rows.length > 2;
  return { text: lead, rows, allergyNote: question.polarity === "sem", ...(discovery ? { collection: true, contains: term } : {}) };
}

/** Ingredientes que o cardápio informa do item: lista estruturada; na falta dela, a descrição (primeira frase). Nunca inventa. */
export function baoIngredientList(product: { detailsItems?: readonly string[]; description?: string }): string[] {
  const clean = (value: string) => value.replace(/\s+/g, " ").trim().replace(/[.;]+$/, "");
  const structured = (product.detailsItems ?? []).map(clean).filter(Boolean);
  if (structured.length) return structured.map((item, index) => (index === 0 ? item : item.charAt(0).toLowerCase() + item.slice(1)));
  const sentence = clean(String(product.description ?? "").split(/\.\s/)[0]);
  if (!/,| e /.test(sentence)) return [];
  return sentence.split(/\s*,\s*|\s+e\s+/).map(clean).filter(Boolean).map((item, index) => (index === 0 ? item.charAt(0).toUpperCase() + item.slice(1) : item));
}

/** "2 X-Burger", "quero dois X-Burger sem cebola": quantidade + item (+ recado) que a pessoa disse; nada é adicionado à sacola. */
export type BaoQuantityRequest = { quantity: number; subject: string; remove?: string; add?: string };
const NUMBER_WORDS: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10 };
export function parseBaoQuantityRequest(text: string): BaoQuantityRequest | null {
  const t = plain(text).replace(/[^a-z0-9\s-]/g, " ").replace(/\s+/g, " ").trim();
  const m = /^(?:(?:eu )?(?:quero|queria|vou querer|me ve|me manda|manda|preciso de|coloca|ponha|poe|pode ser)\s+)?(?:de\s+)?(\d{1,2}|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez)\s+(.+)$/.exec(t);
  if (!m) return null;
  const quantity = /^\d+$/.test(m[1]) ? Number(m[1]) : NUMBER_WORDS[m[1]];
  if (!quantity || quantity < 1 || quantity > 30) return null;
  let rest = m[2];
  if (/^(?:pessoas?|reais|real|anos|h|horas?|minutos?|km|ml|l|litros?)\b/.test(rest)) return null;
  let remove: string | undefined, add: string | undefined;
  const without = /\s+sem\s+([a-z0-9 -]+?)(?=\s+com\s+|$)/.exec(rest);
  if (without) { remove = without[1].trim(); rest = rest.replace(without[0], ""); }
  const withIt = /\s+com\s+([a-z0-9 -]+?)(?=\s+sem\s+|$)/.exec(rest);
  if (withIt) { add = withIt[1].trim(); rest = rest.replace(withIt[0], ""); }
  const subject = rest.trim();
  if (!subject || subject.split(" ").length > 5) return null;
  return { quantity, subject, remove, add };
}
export function baoQuantityAnswer(request: BaoQuantityRequest, product: { id: string; name: string }): BaoIngredientAnswer {
  const qty = request.quantity === 1 ? "" : `${request.quantity} `;
  const note = request.remove ? ` com o recado "sem ${request.remove}"` : "";
  return {
    text: `Certo! Separei ${qty}${product.name}${note}. É só confirmar no item para colocar na sacola.`,
    rows: [{ id: product.id, name: product.name, action: "Personalizar", kind: "personalize" }],
  };
}

/** "Quanto custa o Bão?", "preço do Trem": o nome do item perguntado. Frete e taxa têm resposta própria. */
export function parseBaoPriceQuestion(text: string): string | null {
  const said = plain(String(text ?? "").slice(0, 240)).replace(/[^a-z0-9]+/g, " ").trim().replace(/ (?:hoje|agora|ai|por favor)$/, "");
  const match = /^(?:e )?(?:quanto (?:que )?(?:custam?|e|sai|ta|esta|fica|sao)|qual (?:e )?(?:o )?(?:preco|valor)(?: d[oae]s?)?|(?:preco|valor) d[oae]s?) (?:o |a |os |as |um |uma )?(.+)$/.exec(said)
    ?? /^(?:o |a )?(.+?) (?:custa quanto|quanto custa|quanto e|quanto sai|quanto ta)$/.exec(said);
  const subject = match?.[1]?.trim();
  return subject && !/\b(?:frete|entrega|taxa|pedido|total)\b/.test(subject) && subject.split(" ").length <= 5 ? subject : null;
}
/** Preço lido do cardápio confirmado no momento da pergunta; nunca um valor fixo no código. */
export function baoPriceAnswer(found: readonly { id: string; name: string; price: number }[]): BaoIngredientAnswer {
  const shown = found.slice(0, 4);
  return {
    text: shown.length === 1 ? `${shown[0].name} custa ${money(shown[0].price)} no cardápio de agora.` : "Achei estes no cardápio de agora:",
    rows: shown.map((item) => ({ id: item.id, name: item.name, action: "Ver", kind: "view" as const })),
  };
}

/** "O que vem no Apruma?", "ingredientes do Trem", "o Uai leva o quê?": o cliente quer a composição de um item. */
export function parseBaoCompositionQuestion(text: string): string | null {
  const said = plain(String(text ?? "").slice(0, 240)).replace(/[^a-z0-9]+/g, " ").trim().replace(/ (?:hoje|agora|ai|por favor)$/, "")
    // "me conta o que vem no…", "queria saber o que tem no…": o pedido de explicação não muda a pergunta.
    .replace(/^(?:(?:voce )?(?:pode )?(?:me )?(?:conta|contar|fala|falar|diz|dizer|explica|explicar|mostra|mostrar)(?: ai| pra mim)? |(?:eu )?(?:queria|quero|gostaria de) saber )/, "");
  const match = /^(?:e )?(?:(?:o que|oque|oq) (?:que )?(?:vem|tem|leva|vai)|(?:quais? (?:sao |e )?(?:os )?)?ingredientes?|do que e feito) (?:(?:no|na|em|do|da|de|o|a) )?(.+)$/.exec(said)
    ?? /^(?:o |a )?(.+?) (?:vem com o que|vem o que|leva o que|tem o que)$/.exec(said);
  const subject = match?.[1]?.replace(/^(?:o |a )?(?:lanche|hamburguer) /, "").trim();
  return subject && subject.split(" ").length <= 5 ? subject : null;
}
/** Composição lida do cardápio confirmado; lista incompleta é declarada, ausência de lista não é inventada. */
export function baoCompositionAnswer(found: readonly { id: string; name: string; detailsItems?: readonly string[]; description?: string; ingredientsComplete?: boolean }[]): BaoIngredientAnswer {
  const rows = found.slice(0, 4).map((item) => ({ id: item.id, name: item.name, action: "Ver", kind: "view" as const }));
  if (found.length > 1) return { text: "Achei mais de um com esse nome. Qual deles você quer ver?", rows };
  const item = found[0], list = baoIngredientList(item);
  if (!list.length) return { text: `A composição do ${item.name} não está publicada. Confirme com a equipe.`, rows };
  return { text: `${item.name} leva: ${list.join(", ")}.${item.ingredientsComplete === true ? "" : " A lista pode não estar completa."}`, rows, allergyNote: true };
}

/** "Tem promoção?", "quais lanches vocês têm?": pede a lista daquela parte do cardápio, sem critério. */
export function parseBaoListQuestion(text: string): "promo" | "lanche" | null {
  const said = plain(String(text ?? "").slice(0, 240)).replace(/[^a-z0-9]+/g, " ").trim().replace(/ (?:hoje|agora|ai|por favor)$/, "");
  const match = /^(?:(?:e )?(?:tem|voces tem|vcs tem|quais(?: sao)?(?: os| as)?|que|me ve|ver|quero ver) )?(?:alguma? |os |as |uma? )?(promocao|promocoes|ofertas?|lanches?|hamburgueres?)(?: (?:mais (?:baratos?|em conta)))?(?: (?:tem|voces tem|vcs tem))?$/.exec(said);
  return match ? /^(promo|oferta)/.test(match[1]) ? "promo" : "lanche" : null;
}
/** Lista lida do cardápio confirmado, sem escolher pelo cliente. */
export function baoListAnswer(kind: "promo" | "lanche", products: readonly { id: string; name: string; price: number; oldPrice?: number | null; category?: string; disponivel?: boolean }[], campaign?: { publicName: string; offerProductIds: readonly string[] } | null): BaoIngredientAnswer {
  // CP05: em campanha, as ofertas cadastradas nela vêm primeiro; nada é anunciado sem estar no cardápio.
  const featured = kind === "promo" && campaign ? products.filter((item) => item.disponivel !== false && campaign.offerProductIds.includes(item.id)) : [];
  // Mesma definição de promoção do cupom e da vitrine: preço anterior maior também é oferta; item pausado não entra.
  const found = products.filter((item) => item.disponivel !== false).filter((item) => kind === "promo" ? isPromotionalProduct(item) : !["promocoes", "combos", "bebidas"].includes(item.category ?? ""))
    .filter((item) => !featured.includes(item)).sort((a, b) => a.price - b.price);
  const shown = [...featured, ...found].slice(0, 8);
  return { text: featured.length ? `Ofertas de ${campaign!.publicName} primeiro, depois as outras promoções:` : !shown.length ? (kind === "promo" ? "Não há promoção no cardápio agora." : "Não há lanche disponível agora.") : kind === "promo" ? "Estas são as promoções de agora:" : "Estes são lanches disponíveis agora:",
    rows: shown.map((item) => ({ id: item.id, name: item.name, action: "Ver", kind: "view" as const })), collection: shown.length > 2 };
}

/** Continuidade da descoberta: a frase e os atalhos saem do que acabou de ser mostrado, nunca repetem o que já foi pedido. */
export function baoDiscoveryFollowUps(term: string, items: readonly { name: string; price: number; ingredients: readonly string[] }[]) {
  const sorted = [...items].sort((a, b) => a.price - b.price);
  const cheapest = sorted[0];
  const said = plain(term);
  const chips: { label: string; ask: string }[] = [];
  if (!cheapest) return { lead: "", chips };
  chips.push({ label: `Mais barato com ${term}`, ask: `qual lanche com ${term} é mais barato?` });
  const limit = [20, 25, 30, 40].find((value) => cheapest.price <= value && sorted[sorted.length - 1].price > value);
  if (limit) chips.push({ label: `Até R$ ${limit}`, ask: `lanche com ${term} até ${limit} reais` });
  // Só oferece tirar o que algum dos mostrados realmente leva.
  const without = ["cebola", "tomate"].find((name) => name !== said && sorted.some((item) => item.ingredients.some((entry) => plain(entry).includes(name))));
  if (without) chips.push({ label: `Sem ${without}`, ask: `lanche com ${term} sem ${without}` });
  if (sorted.length > 1) chips.push({ label: "Comparar dois", ask: `${cheapest.name} ou ${sorted[sorted.length - 1].name}?` });
  chips.push({ label: "Montar um combo", ask: `combo com ${term}` });
  return { lead: sorted.length > 1 && cheapest.price < sorted[1].price ? `O mais em conta é o ${cheapest.name}, por ${moneyBR(Math.round(cheapest.price * 100))}.` : "", chips };
}

export const isBaoThanks = (text: string) => /^(muito )?(obrigad[oa]|obg|brigad[oa]|valeu|vlw|agradecid[oa])( (viu|demais|mesmo|bao))?[\s!.]*$/.test(plain(text).trim());

/** "tem cupom?", "tem algum desconto?": pergunta sobre benefício, não busca de ingrediente. */
export const isBaoCouponQuestion = (text: string) => /\b(cupom|cupons|desconto)\b/.test(plain(text));

/** "Uai x Trem", "Uai ou Trem?", "diferença entre Uai e Trem": os dois nomes que o cliente quer comparar. */
export function parseBaoCompareQuestion(text: string): [string, string] | null {
  // "X-Tudo" é nome de lanche; só o "x" solto entre espaços compara ("Uai x Trem").
  const said = plain(String(text ?? "").slice(0, 240)).replace(/\bx-/g, "x\u0001").replace(/[^a-z0-9\u0001]+/g, " ")
    .replace(/\s+(?:mantendo|mas|so que|e)?\s*sem [a-z]+(?: e [a-z]+)*\s*$/, "").trim();
  const match = (said.match(/\b(?:diferenca (?:entre|do|da)|compar(?:a|ar|e)) (?:o |a )?(.+?) (?:e|com|para|pro|pra|do|da) (?:o |a )?(.+)$/)
    ?? said.match(/^(?:qual (?:e )?(?:o )?(?:melhor|mais barato|mais em conta|mais caro) )?(?:o |a )?(.+?) (?:x|vs|versus|ou) (?:o |a )?(.+)$/))
    ?.map((part) => part?.replace(/\u0001/g, " "));
  if (!match) return null;
  const [first, second] = [match[1].trim(), match[2].trim()];
  return first && second && first !== second ? [first, second] : null;
}

export type BaoComparison = { lines: string[]; partial: boolean };
/** Compara só o que está publicado: preço e itens declarados. Lista incompleta é dita como incompleta. */
export function baoCompareProducts(a: { name: string; price: number; detailsItems?: readonly string[]; description?: string; ingredientsComplete?: boolean }, b: typeof a): BaoComparison {
  const gap = Math.round(Math.abs(a.price - b.price) * 100) / 100;
  const lines = [gap === 0 ? "Os dois custam o mesmo." : `${a.price > b.price ? a.name : b.name} custa ${money(gap)} a mais.`];
  const first = baoIngredientList(a), second = baoIngredientList(b);
  const partial = !(a.ingredientsComplete === true && b.ingredientsComplete === true);
  if (!first.length || !second.length) return { lines: [...lines, "Os ingredientes dos dois não estão publicados para comparar."], partial: true };
  const flat = (value: string) => plain(value).replace(/[^a-z]+/g, " ").replace(/\b(\w+?)s\b/g, "$1").trim();
  const only = (own: string[], other: string[]) => own.filter((item) => !other.some((entry) => flat(entry) === flat(item))).map((item) => item.toLowerCase());
  const onlyA = only(first, second), onlyB = only(second, first);
  if (onlyA.length) lines.push(`Só ${a.name} traz: ${onlyA.join(", ")}.`);
  if (onlyB.length) lines.push(`Só ${b.name} traz: ${onlyB.join(", ")}.`);
  if (!onlyA.length && !onlyB.length) lines.push("Os itens publicados são os mesmos.");
  return { lines, partial };
}

/** Frase de abertura da comparação: só afirma o que preço e listas publicadas mostram. */
export function baoCompareSummary(a: { name: string; price: number; detailsItems?: readonly string[]; description?: string }, b: typeof a) {
  const [low, high] = a.price <= b.price ? [a, b] : [b, a];
  const gap = Math.round((high.price - low.price) * 100) / 100;
  const more = baoIngredientList(high).length > baoIngredientList(low).length;
  const lead = gap === 0 ? "Os dois custam o mesmo." : `O ${low.name} é o mais em conta${more ? `; o ${high.name} leva mais itens` : ""}.`;
  return { lead, saving: gap > 0 ? `Escolhendo o ${low.name}, você economiza ${moneyBR(Math.round(gap * 100))}.` : "" };
}

/** "Sem X" quando todos os lanches levam X: só os que o gestor marcou como "dá pra tirar" cada ingrediente pedido. */
export function baoRemovableFor<T extends { disponivel?: boolean; price: number; removableIngredients?: readonly { label: string }[] }>(products: readonly T[], excluded: readonly string[], limit = 3): T[] {
  if (!excluded.length) return [];
  return products.filter((product) => product.disponivel !== false && excluded.every((term) => (product.removableIngredients ?? []).some((item) => plain(item.label).split(/[^a-z]+/).some((word) => word === plain(term) || word === `${plain(term)}s`))))
    .sort((a, b) => a.price - b.price).slice(0, limit);
}
