/** Central de Conhecimento do Bão: regras puras. Nenhum catálogo paralelo: produtos, pagamentos, horários e endereço
 * continuam nos cadastros próprios. Aqui só entram dois registros do administrador (`settings/baoKnowledge`): outros
 * nomes para o que já existe e respostas oficiais sobre o que não tem cadastro. Texto de cliente nunca vira fato. */
import type { Product } from "@/data/products";
import type { BaoGap } from "@/lib/baoGestor";
import type { BaoSignalSummary } from "@/lib/baoSignals";
import { canonicalSearchQuery, rankCatalogProducts } from "@/lib/catalogSearch";
import { activeFacts, factSentence, mentionedFacts, type PaymentFacts } from "@/lib/paymentFacts";

export const BAO_KNOWLEDGE_DOC = "baoKnowledge";
export type BaoAlias = { term: string; target: string; active: boolean };
export type BaoAnswer = { term: string; answer: string; active: boolean };
export type BaoKnowledge = { aliases: BaoAlias[]; answers: BaoAnswer[] };
export const EMPTY_BAO_KNOWLEDGE: BaoKnowledge = { aliases: [], answers: [] };

export const plainTerm = (value: unknown) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const clean = (value: unknown, max: number) => typeof value === "string" ? value.replace(/[<>\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";
const has = (text: string, term: string) => Boolean(term) && ` ${text} `.includes(` ${term} `);

const PAYMENT_WORDS = /\b(pix|cartao|dinheiro|pagamento|pagar|vale|vr|va|bandeira|credito|debito|visa|master|mastercard|elo|hipercard|amex|alelo|sodexo|ticket|pluxee|ben|flash|caju|cupom|desconto)\b/;
const STORE_WORDS = /\b(horario|horas|abre|abrem|aberto|fecha|fechado|domingo|feriado|estacionamento|estacionar|wifi|mesa|mesas|banheiro|reserva|reservar|acessivel|acessibilidade|telefone|whatsapp|endereco|onde)\b/;
/** Assuntos com cadastro próprio: uma resposta escrita aqui poderia contradizer a fonte oficial. */
const OFFICIAL_ONLY = /\b(pix|cartao|dinheiro|pagamento|pagar|vale|bandeira|preco|valor|custa|cupom|desconto|promocao|horario|abre|fecha|aberto|endereco|taxa|entrega|frete)\b/;

export const answerNeedsOfficialRecord = (term: string) => OFFICIAL_ONLY.test(plainTerm(term));

export function normalizeBaoKnowledge(raw: unknown): BaoKnowledge {
  const source = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
  const list = <T>(value: unknown, build: (item: Record<string, unknown>) => [string, T] | null) => {
    const seen = new Map<string, T>();
    for (const item of Array.isArray(value) ? value.slice(0, 80) : []) {
      const built = item && typeof item === "object" ? build(item as Record<string, unknown>) : null;
      if (built && !seen.has(built[0])) seen.set(built[0], built[1]);
    }
    return [...seen.values()];
  };
  return {
    aliases: list<BaoAlias>(source.aliases, (item) => {
      const term = plainTerm(clean(item.term, 32)), target = clean(item.target, 60);
      return term.length >= 3 && plainTerm(target) && plainTerm(target) !== term ? [term, { term, target, active: item.active !== false }] : null;
    }),
    answers: list<BaoAnswer>(source.answers, (item) => {
      const term = plainTerm(clean(item.term, 32)), answer = clean(item.answer, 240);
      return term.length >= 3 && answer && !answerNeedsOfficialRecord(term) ? [term, { term, answer, active: item.active !== false }] : null;
    }),
  };
}

/** Troca o apelido pelo nome do cadastro; sem apelido no texto, devolve o texto como veio. */
export function applyAliases(text: string, knowledge: BaoKnowledge | null | undefined): string {
  let said = plainTerm(text), changed = false;
  for (const alias of knowledge?.aliases ?? []) {
    if (!alias.active || !has(said, alias.term)) continue;
    said = ` ${said} `.replace(` ${alias.term} `, ` ${plainTerm(alias.target)} `).trim();
    changed = true;
  }
  return changed ? said : text;
}

export function findAnswer(text: string, knowledge: BaoKnowledge | null | undefined): BaoAnswer | null {
  const said = plainTerm(text);
  return knowledge?.answers.find((item) => item.active && has(said, item.term)) ?? null;
}

/** Operadora ou bandeira citada que o cadastro ainda não informa: vira sinal para o gestor (só o nome). */
export function unknownPaymentTerm(text: string, facts: PaymentFacts | null | undefined): string | null {
  if (!facts || mentionedFacts(facts, text).length) return null;
  return plainTerm(text).match(/\b(visa|master|mastercard|elo|hipercard|amex|alelo|sodexo|ticket|pluxee|ben|flash|caju)\b/)?.[0] ?? null;
}

export type BaoCategory = "cardapio" | "pagamentos" | "loja" | "demanda";
export type BaoItemStatus = "pendente" | "respondido" | "ignorado";
export type BaoItem = {
  id: string; category: BaoCategory; status: BaoItemStatus;
  subject: string; title: string; occurrences: string; problem: string; need: string;
  /** Só termos vindos de clientes: permitem ignorar, dar outro nome ou escrever a resposta. */
  term?: string;
  tab?: "operacao" | "catalogo";
  teach: ("alias" | "answer")[];
  count: number;
};

const GAP_CATEGORY: Record<BaoGap["key"], BaoCategory> = { ingredientes: "cardapio", listas: "cardapio", retiradas: "cardapio", bandeiras: "pagamentos", vales: "pagamentos", contradicao: "pagamentos", horarios: "loja", cadastro: "loja" };
const names = (list: readonly { name: string }[]) => list.slice(0, 3).map((item) => item.name).join(", ");
const times = (count: number) => `${count} ${count === 1 ? "vez" : "vezes"} nos últimos 14 dias`;

export function baoLearningItems(input: {
  gaps: readonly BaoGap[];
  signals: BaoSignalSummary | null | undefined;
  /** null: cardápio ou pagamentos ainda não confirmados; nada é declarado ausente. */
  products: readonly Product[] | null;
  payments: PaymentFacts | null;
  hoursPublished: boolean | null;
  knowledge: BaoKnowledge;
  ignored: readonly string[];
}): BaoItem[] {
  const items: BaoItem[] = input.gaps.map((gap) => ({ id: `gap:${gap.key}`, category: GAP_CATEGORY[gap.key], status: "pendente", subject: "Cadastro", title: gap.label, occurrences: "Conferido agora no cadastro", problem: gap.detail, need: "Conhecimento necessário", tab: gap.tab, teach: [], count: 1 }));
  // Formas parecidas de pedir a mesma coisa (plural, sinônimo, apelido ensinado) viram um registro só.
  const groups = new Map<string, { term: string; count: number }>();
  for (const found of [...(input.signals?.searches ?? []), ...(input.signals?.unanswered ?? [])]) {
    const key = canonicalSearchQuery(applyAliases(found.term, input.knowledge)) || found.term;
    const current = groups.get(key);
    if (current) current.count += found.count; else groups.set(key, { term: found.term, count: found.count });
  }
  const available = input.products?.filter((product) => product.disponivel !== false) ?? null;
  for (const { term, count } of groups.values()) {
    const said = applyAliases(term, input.knowledge);
    const base = { id: `term:${term}`, term, count, occurrences: times(count), title: `Procuraram “${term}”`, teach: [] as BaoItem["teach"] };
    const put = (item: Omit<BaoItem, "id" | "term" | "count" | "occurrences" | "title" | "teach"> & { teach?: BaoItem["teach"] }) =>
      items.push({ ...base, ...item, status: input.ignored.includes(term) ? "ignorado" : item.status });
    const taught = findAnswer(said, input.knowledge);
    if (PAYMENT_WORDS.test(said)) {
      const fact = input.payments ? mentionedFacts(input.payments, said)[0] : undefined;
      put(fact ? { category: "pagamentos", status: "respondido", subject: "Pagamento", problem: `O cadastro já responde: ${factSentence(fact)}`, need: "Respondido pelo cadastro" }
        : { category: "pagamentos", status: "pendente", subject: "Pagamento", problem: input.payments ? "O Bão não encontrou uma informação confirmada sobre isso." : "Não consegui conferir o cadastro de pagamentos agora.", need: "Conhecimento necessário", tab: "operacao" });
      continue;
    }
    if (taught) { put({ category: STORE_WORDS.test(said) ? "loja" : "demanda", status: "respondido", subject: "Resposta oficial", problem: `O Bão responde: ${taught.answer}`, need: "Respondido por você" }); continue; }
    if (STORE_WORDS.test(said)) {
      const hours = /\b(horario|horas|abre|abrem|aberto|fecha|fechado)\b/.test(said) && input.hoursPublished === true;
      put(hours ? { category: "loja", status: "respondido", subject: "Horários", problem: "Os horários publicados já respondem.", need: "Respondido pelo cadastro" }
        : { category: "loja", status: "pendente", subject: "Informação da loja", problem: "Não há informação oficial sobre isso.", need: "Conhecimento necessário", tab: "operacao", teach: answerNeedsOfficialRecord(term) ? [] : ["answer"] });
      continue;
    }
    if (!available) { put({ category: "demanda", status: "pendente", subject: "Cardápio", problem: "Não consegui conferir o cardápio agora.", need: "Conferir depois" }); continue; }
    const found = rankCatalogProducts([...available], said);
    if (found.length) { put({ category: "cardapio", status: "respondido", subject: "Cardápio", problem: `Hoje a busca encontra: ${names(found)}.`, need: "Respondido pelo cardápio" }); continue; }
    const paused = rankCatalogProducts(input.products!.filter((product) => product.disponivel === false), said);
    if (paused.length) { put({ category: "demanda", status: "pendente", subject: "Indisponível agora", problem: `Está no cardápio, mas pausado: ${names(paused)}.`, need: "Disponibilidade", tab: "catalogo" }); continue; }
    put({ category: "demanda", status: "pendente", subject: "Não encontrado", problem: "Não achei no cardápio. Pode ser outro nome para algo que vocês têm, ou algo que ainda não vendem.", need: "Sua avaliação", teach: answerNeedsOfficialRecord(term) ? ["alias"] : ["alias", "answer"] });
  }
  for (const refusal of input.signals?.refusals ?? []) items.push({ id: `refusal:${refusal.code}`, category: "demanda", status: "pendente", subject: "Dificuldade para pedir", title: `Pedido travou: ${refusal.label}`, occurrences: times(refusal.count), problem: "O cliente não conseguiu concluir nesse momento.", need: "Conferir o cadastro ligado", tab: /PRODUCT|ADDON|PRICE/.test(refusal.code) ? "catalogo" : "operacao", teach: [], count: refusal.count });
  return items.sort((a, b) => b.count - a.count);
}

/** Quanto do que o Bão consegue conferir está preenchido. null: alguma fonte ainda não foi lida (nunca estimado). */
export function baoCoverage(input: {
  hoursPublished: boolean | null;
  profileGaps: number | null;
  payments: PaymentFacts | null;
  catalog: { eligible: number; missingIngredients: number; toConfirm: number; missingRemovals: number } | null;
}): number | null {
  const { hoursPublished, profileGaps, payments, catalog } = input;
  if (hoursPublished === null || profileGaps === null || !payments || !catalog) return null;
  const share = (missing: number) => catalog.eligible ? Math.max(0, 1 - missing / catalog.eligible) : 1;
  const checks = [hoursPublished ? 1 : 0, profileGaps ? 0 : 1, activeFacts(payments, "brand").length ? 1 : 0, activeFacts(payments, "voucher").length ? 1 : 0, payments.deliveryTime ? 1 : 0, share(catalog.missingIngredients), share(catalog.toConfirm), share(catalog.missingRemovals)];
  return Math.floor(checks.reduce((sum, value) => sum + value, 0) / checks.length * 100);
}
