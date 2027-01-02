/** Aprendizado e maturidade do Bão: regras puras sobre contagens e cadastros que o Admin já leu. Sem consulta, sem
 * gravação e sem modelo generativo. Nada aqui vira fato comercial: só liga um jeito de falar ao que já existe. */
import type { Product } from "@/data/products";
import { applyAliases } from "@/lib/baoAliases";
import type { BaoItem, BaoKnowledge } from "@/lib/baoKnowledge";
import type { BaoSignalSummary, BaoQuality } from "@/lib/baoSignals";
import { catalogVocabulary, correctQuery, singularWord } from "@/lib/catalogLexicon";
import { rankCatalogProducts } from "@/lib/catalogSearch";
import { suggestCatalogQueries } from "@/lib/catalogSearchRecovery";

const plain = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** Assuntos com cadastro próprio: nunca viram equivalência automática. */
const RESERVED = /\b(pix|cartao|dinheiro|pagamento|pagar|vale|bandeira|preco|valor|cupom|desconto|horario|abre|fecha|aberto|endereco|taxa|entrega|frete|troco)\b/;
const consonants = (word: string) => word.replace(/[aeiou]/g, "").replace(/(.)\1+/g, "$1");

export type BaoInterpretation = { target: string; confidence: "alta" | "média"; why: string; auto: boolean };

/** O que o cliente provavelmente quis dizer. `auto` só para abreviação sem vogais com um único destino no cardápio. */
export function interpretTerm(term: string, products: readonly Product[]): BaoInterpretation | null {
  const said = plain(term), available = products.filter((product) => product.disponivel !== false);
  if (!said || RESERVED.test(said) || rankCatalogProducts([...available], said).length) return null;
  const finds = (target: string) => rankCatalogProducts([...available], target).length > 0;
  if (!said.includes(" ") && said.length >= 3 && !/[aeiou0-9]/.test(said)) {
    const matches = [...new Set([...catalogVocabulary(available).keys()].filter((word) => word.length > said.length && consonants(word) === consonants(said)).map(singularWord))];
    if (matches.length === 1 && finds(matches[0])) return { target: matches[0], confidence: "alta", why: "É a palavra do cardápio sem as vogais.", auto: true };
  }
  const fixed = correctQuery(said, available);
  if (fixed.changed && finds(fixed.query)) return { target: fixed.query, confidence: "alta", why: "Parece erro de digitação.", auto: false };
  const near = suggestCatalogQueries(available, said, 1)[0];
  return near && plain(near) !== said && finds(near) ? { target: near, confidence: "média", why: "É o nome mais parecido do cardápio.", auto: false } : null;
}

/** Pergunta vista uma vez só aparece quando fala de algo que a loja conhece; o resto pode ser engano ou dado pessoal. */
export function relevantSingle(term: string, products: readonly Product[] | null): boolean {
  const said = plain(term);
  if (!said) return false;
  if (RESERVED.test(said)) return true;
  if (!products) return false;
  const vocabulary = catalogVocabulary(products), known = (word: string) => vocabulary.has(word) || vocabulary.has(singularWord(word));
  const words = said.split(" ");
  return words.every(known) || (words.length === 1 && interpretTerm(said, products) !== null);
}

/** O que vale aprender sem perguntar: repetido, abreviação inequívoca e que funciona dentro de frases. */
export function autoLearnable(items: readonly BaoItem[], products: readonly Product[], knowledge: BaoKnowledge): { term: string; target: string }[] {
  return items.flatMap((item) => {
    if (!item.term || item.status !== "pendente" || item.count < 3 || knowledge.aliases.some((alias) => alias.term === item.term)) return [];
    const found = interpretTerm(item.term, products);
    if (!found?.auto) return [];
    // Validação antes de incorporar: a troca funciona dentro de frases e não mexe em palavra parecida.
    const next: BaoKnowledge = { ...knowledge, aliases: [{ term: item.term, target: found.target, active: true }] };
    const valid = applyAliases(`quero ${item.term}`, next) === `quero ${found.target}` && applyAliases(`tem ${item.term} ai`, next) === `tem ${found.target} ai` && applyAliases(`${item.term}x`, next) === `${item.term}x`;
    return valid ? [{ term: item.term, target: found.target }] : [];
  }).slice(0, 5);
}

const WEIGHT: Record<BaoItem["category"], number> = { compra: 3, pagamentos: 2, cardapio: 1.5, demanda: 1.5, loja: 1 };
/** Prioridade: quanto se repetiu, o que isso atrapalha e se é novidade da semana. */
export const opportunityScore = (item: BaoItem) => item.count * WEIGHT[item.category] * (item.fresh ? 1.5 : 1);

export type BaoLessonEffect = { used: number; missed: number; review: string | null };
export function lessonEffect(lesson: { term: string; type: "alias" | "answer"; value: string; active: boolean }, signals: BaoSignalSummary | null | undefined, products: readonly Product[] | null): BaoLessonEffect {
  const counted = signals?.learned?.[lesson.term] ?? { ok: 0, miss: 0 };
  const gone = lesson.type === "alias" && products && !rankCatalogProducts(products.filter((product) => product.disponivel !== false), lesson.value).length;
  return { used: counted.ok, missed: counted.miss, review: !lesson.active ? null : gone ? "O que ele indica não está disponível no cardápio agora." : counted.miss > 0 && counted.miss >= counted.ok ? "Continua sem resolver." : null };
}

export type BaoMeasure = { key: "understood" | "answered" | "helped" | "ordered" | "learned"; label: string; value: string | null; detail: string; trend: "subiu" | "caiu" | null };
/** Amostra menor que isto é mostrada como "x de y", sem percentual nem tendência. */
export const BAO_MIN_SAMPLE = 10;
const rate = (part: number, whole: number) => whole ? Math.round(part / whole * 100) : 0;

/** Como o Bão está atendendo, separado do cadastro: cada linha é uma contagem observada; sobe e desce com ela. */
export function baoMaturity(signals: BaoSignalSummary | null | undefined, lessons: number): BaoMeasure[] | null {
  if (!signals?.quality) return null;
  const all = signals.quality, recent = signals.qualityRecent;
  const prior = recent ? Object.fromEntries(Object.entries(all).map(([key, value]) => [key, Math.max(0, value - recent[key as keyof BaoQuality])])) as BaoQuality : null;
  const measure = (key: BaoMeasure["key"], label: string, of: (q: BaoQuality) => [number, number], unit: string): BaoMeasure => {
    const [part, whole] = of(all);
    let trend: BaoMeasure["trend"] = null;
    if (recent && prior) {
      const [a, b] = of(recent), [c, d] = of(prior);
      if (b >= BAO_MIN_SAMPLE && d >= BAO_MIN_SAMPLE && Math.abs(rate(a, b) - rate(c, d)) >= 5) trend = rate(a, b) > rate(c, d) ? "subiu" : "caiu";
    }
    return { key, label, trend, value: !whole ? null : whole < BAO_MIN_SAMPLE ? `${part} de ${whole}` : `${rate(part, whole)}%`, detail: !whole ? "Ainda sem dados" : `${part} de ${whole} ${unit}${whole < BAO_MIN_SAMPLE ? " · pouco para concluir" : ""}` };
  };
  const asked = (signals.topics ?? []).reduce((sum, item) => sum + item.asked, 0), ordered = (signals.topics ?? []).reduce((sum, item) => sum + Math.min(item.ordered, item.asked), 0);
  const uses = Object.values(signals.learned ?? {}).reduce((sum, item) => sum + item.ok, 0);
  return [
    measure("understood", "Entendi a pergunta", (q) => [q.answered + q.handoff, q.answered + q.unknown + q.handoff], "perguntas"),
    measure("answered", "Respondi sem chamar a equipe", (q) => [q.answered, q.answered + q.handoff], "entendidas"),
    measure("helped", "Ajudou quem avaliou", (q) => [q.helped, q.helped + q.not_helped], "avaliações"),
    { key: "ordered", label: "Perguntou e pediu", trend: null, value: !asked ? null : asked < BAO_MIN_SAMPLE ? `${ordered} de ${asked}` : `${rate(ordered, asked)}%`, detail: asked ? "Visitas com dúvida e pedido depois. Não prova a causa." : "Ainda sem dados" },
    { key: "learned", label: "Aprendizados em uso", trend: null, value: String(lessons), detail: uses ? `Resolveram ${uses} ${uses === 1 ? "conversa" : "conversas"} em 14 dias` : "Sem uso contado ainda" },
  ];
}
