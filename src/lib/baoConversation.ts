/** Bão — memória da conversa: o que o cliente já disse (pessoas, orçamento, ingredientes, restrições, bebida, preço)
 * continua valendo nas perguntas seguintes. Módulo puro: sem rede, sem gravação, sem pedido. Usa a leitura de intenção
 * do assistente (extractDFLIntent) e não duplica regras de recomendação. */
import { extractDFLIntent } from "@/lib/dflAssistRecommendations";
import type { DFLHelpAnswer } from "@/lib/dflAssistGuidance";
import type { DeliveryBenefit } from "@/lib/one/deliveryBenefit";

export type BaoContext = {
  people: number | null; budget: number | null; comboOnly: boolean; withDrink: boolean;
  terms: string[]; excluded: string[]; sort: "relevance" | "cheapest";
};
export const EMPTY_BAO_CONTEXT: BaoContext = { people: null, budget: null, comboOnly: false, withDrink: false, terms: [], excluded: [], sort: "relevance" };
export type BaoDrop = "people" | "budget" | "comboOnly" | "withDrink" | "terms" | "excluded" | "sort";

const plain = (text: string) => String(text ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
// Palavras de conversa que a leitura de intenção devolve como "ingrediente": nunca podem virar filtro de produto.
const CONVERSATION_WORDS = new Set([
  "mais", "barato", "barata", "baratos", "baratas", "tambem", "agora", "mas", "ainda", "outra", "outro", "coisa", "opcao", "opcoes",
  "bebida", "bebidas", "refrigerante", "refrigerantes", "refri", "suco", "sucos", "incluida", "incluido", "junto", "vez", "que",
  "preco", "menor", "economico", "economica", "caro", "cara", "ola", "oii", "valor", "total", "ate", "para", "pessoas",
]);

export function isBaoGreeting(text: string) { return /^(oi+|ola|opa|e ai|bom dia|boa tarde|boa noite|eai)\b[\s!.?]*$/.test(plain(text).trim()); }
export function isBaoRestart(text: string) { return /\b(comecar de novo|comecar do zero|esquece(?:r)? tudo|limpar tudo|outra coisa)\b/.test(plain(text)); }
export const hasBaoConstraint = (ctx: BaoContext) => Boolean(ctx.people || ctx.budget !== null || ctx.comboOnly || ctx.withDrink || ctx.terms.length || ctx.excluded.length || ctx.sort === "cheapest");

/** Junta a nova fala ao que já foi dito. Pessoas e orçamento são substituídos quando repetidos; restrições se acumulam;
 * ingrediente novo troca o anterior, a menos que a frase continue o assunto ("e com…", "também…"). */
export function mergeBaoTurn(previous: BaoContext, text: string): BaoContext {
  if (isBaoRestart(text)) return { ...EMPTY_BAO_CONTEXT };
  const raw = String(text ?? "").slice(0, 100);
  const said = plain(raw);
  const intent = extractDFLIntent(raw);
  const continues = /^\s*(e|tambem|alem disso|mas|agora|com)\b/.test(said);
  const next: BaoContext = { ...previous, terms: [...previous.terms], excluded: [...previous.excluded] };
  if (intent.people) next.people = intent.people;
  if (intent.budget !== null) next.budget = intent.budget;
  const noCombo = /\b(nao quero combo|sem combo|so lanche|lanche solto)\b/.test(said);
  if (noCombo) next.comboOnly = false; else if (intent.comboOnly) next.comboOnly = true;
  if (/\bsem (?:a |uma |nenhuma )?(?:bebidas?|refrigerantes?|refri)\b/.test(said)) next.withDrink = false;
  else if (/\b(?:com|e|incluindo|inclui|incluida|mais uma|tambem)\s+(?:uma |a |um |o )?(?:bebidas?|refrigerantes?|refri|sucos?)\b|\bbebida (?:incluida|junto)\b/.test(said)) next.withDrink = true;
  if (/\b(mais barat[oa]s?|menor preco|mais em conta|economic[oa]s?)\b/.test(said)) next.sort = "cheapest";
  const excluded = intent.excludedTerms.filter((word) => !/^combos?$/.test(word) && !/^bebidas?$/.test(word) && !CONVERSATION_WORDS.has(word));
  next.excluded = [...new Set([...next.excluded, ...excluded])];
  const terms = intent.terms.filter((word) => !CONVERSATION_WORDS.has(word));
  if (terms.length) next.terms = continues ? [...new Set([...next.terms, ...terms])] : terms;
  return next;
}

/** Retira um item do contexto (usado para relaxar uma busca sem resultado). */
export function dropFromBaoContext(ctx: BaoContext, key: BaoDrop): BaoContext {
  const next: BaoContext = { ...ctx, terms: [...ctx.terms], excluded: [...ctx.excluded] };
  if (key === "people") next.people = null; else if (key === "budget") next.budget = null;
  else if (key === "comboOnly") next.comboOnly = false; else if (key === "withDrink") next.withDrink = false;
  else if (key === "terms") next.terms = []; else if (key === "excluded") next.excluded = []; else next.sort = "relevance";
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
    ctx.withDrink ? "com bebida" : "",
    ctx.terms.length ? `com ${ctx.terms.join(", ")}` : "",
    ctx.excluded.length ? `sem ${ctx.excluded.join(", ")}` : "",
    ctx.sort === "cheapest" ? "do mais barato" : "",
    ctx.budget !== null ? `até ${money(ctx.budget)}` : "sem limite de preço informado",
  ].filter(Boolean).join(" · ");
}

/** Resposta de entrega grátis a partir do benefício já calculado pelo carrinho (sempre estimativa; o bairro decide no checkout). */
export function baoDeliveryAnswer(query: string, benefit: DeliveryBenefit | null, cartUnits: number): DFLHelpAnswer | null {
  if (!/\b(entrega|frete)\s+gratis|\bgratis\b.*\b(entrega|frete)\b|falta(?:m)?\b.*\b(entrega|frete)\b/.test(plain(query))) return null;
  const base = { topic: "address", action: "cart", actionLabel: "Ver carrinho" } as const;
  if (benefit?.state === "pickup") return { ...base, title: "Retirada sem taxa de entrega", guidance: "Para retirada não há taxa de entrega. A entrega grátis só vale para pedidos com entrega." };
  if (!benefit || benefit.state === "unavailable" || (benefit.state === "estimate" && benefit.threshold === null)) {
    return { ...base, title: "Entrega grátis", guidance: "Não encontrei uma regra de entrega grátis publicada agora. Confira a taxa no carrinho, depois de informar o bairro." };
  }
  if (benefit.state === "address_needed") return { ...base, title: "Depende do bairro", guidance: "A regra de entrega grátis muda de bairro para bairro. Informe o endereço no carrinho para ver o valor exato." };
  if (benefit.threshold !== null && benefit.missing !== null) {
    if (!cartUnits) return { ...base, title: "Entrega grátis", guidance: `A estimativa de entrega grátis começa em ${money(benefit.threshold)} em pedidos. Escolha seus itens e o carrinho mostra quanto falta.`, caution: "O bairro informado no checkout confirma o valor." };
    if (benefit.missing > 0) return { ...base, title: `Faltam ${money(benefit.missing)}`, guidance: `Faltam cerca de ${money(benefit.missing)} para chegar à estimativa de entrega grátis (${money(benefit.threshold)}).`, caution: "É uma estimativa: o bairro informado no checkout confirma a taxa." };
    return { ...base, title: "Meta estimada alcançada", guidance: "Seu carrinho já alcança a estimativa de entrega grátis.", caution: "O bairro informado no checkout confirma a taxa." };
  }
  return null;
}
