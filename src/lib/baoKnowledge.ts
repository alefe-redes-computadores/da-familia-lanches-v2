/** Central de Conhecimento do Bão: regras puras. Nenhum catálogo paralelo: produtos, pagamentos, horários e endereço
 * continuam nos cadastros próprios. O administrador guarda aqui (área só do servidor, com a cópia pública mínima em
 * `settings/baoKnowledge`) outros
 * nomes para o que já existe e respostas oficiais sobre o que não tem cadastro. Texto de cliente nunca vira fato. */
import type { Product } from "@/data/products";
import type { BaoGap } from "@/lib/baoGestor";
import { isDefaultBaoVoice, normalizeBaoVoiceStyle, type BaoVoiceStyle } from "@/lib/baoTone";
import { relevantSingle } from "@/lib/baoLearning";
import type { BaoSignalSummary } from "@/lib/baoSignals";
import { canonicalSearchQuery, rankCatalogProducts } from "@/lib/catalogSearch";
import { suggestCatalogQueries } from "@/lib/catalogSearchRecovery";
import { activeFacts, factSentence, mentionedFacts, type PaymentFacts } from "@/lib/paymentFacts";

export const BAO_KNOWLEDGE_DOC = "baoKnowledge";
/** Cadastro completo (origem, data, desligados): só o servidor lê e grava. */
export const BAO_KNOWLEDGE_PRIVATE = "store_private/baoKnowledge";
export const BAO_KNOWLEDGE_PUBLIC = `settings/${BAO_KNOWLEDGE_DOC}`;
/** origin: "demanda" quando nasceu de uma procura de cliente; "automatico" quando o Bão aprendeu a abreviação sozinho; at: dia (aaaa-mm-dd) do ensinamento. */
export type BaoAlias = { term: string; target: string; active: boolean; origin?: string; at?: string; before?: number };
export type BaoAnswer = { term: string; answer: string; active: boolean; origin?: string; at?: string; before?: number };
const traced = (item: Record<string, unknown>) => ({ ...(item.origin === "demanda" || item.origin === "automatico" ? { origin: item.origin as string } : {}), ...(typeof item.at === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item.at) ? { at: item.at } : {}), ...(Number.isInteger(item.before) && (item.before as number) > 0 && (item.before as number) < 10_000 ? { before: item.before as number } : {}) });
export type BaoKnowledge = { aliases: BaoAlias[]; answers: BaoAnswer[]; voice?: BaoVoiceStyle };
export const EMPTY_BAO_KNOWLEDGE: BaoKnowledge = { aliases: [], answers: [] };

export const plainTerm = (value: unknown) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const clean = (value: unknown, max: number) => typeof value === "string" ? value.replace(/[<>\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";
const has = (text: string, term: string) => Boolean(term) && ` ${text} `.includes(` ${term} `);

const PAYMENT_WORDS = /\b(pix|cartao|dinheiro|pagamento|pagar|vale|vr|va|bandeira|credito|debito|visa|master|mastercard|elo|hipercard|amex|alelo|sodexo|ticket|pluxee|ben|flash|caju|cupom|desconto)\b/;
const STORE_WORDS = /\b(horario|horas|abre|abrem|aberto|fecha|fechado|domingo|feriado|estacionamento|estacionar|wifi|mesa|mesas|banheiro|reserva|reservar|acessivel|acessibilidade|telefone|whatsapp|endereco|onde)\b/;
/** Assuntos com cadastro próprio: uma resposta escrita aqui poderia contradizer a fonte oficial. */
const OFFICIAL_ONLY = /\b(pix|cartao|dinheiro|pagamento|pagar|vale|bandeira|preco|valor|custa|cupom|desconto|promocao|horario|abre|fecha|aberto|endereco|taxa|entrega|frete)\b/;

export const answerNeedsOfficialRecord = (term: string) => OFFICIAL_ONLY.test(plainTerm(term));
/** O texto ensinado também não pode declarar preço, horário, pagamento, entrega, desconto ou disponibilidade. */
const OFFICIAL_CLAIM = /r\$|\b\d+([.,]\d{2})? ?reais\b|\d ?%|\b\d{1,2} ?h(\d{2})?\b|\b\d{1,2}:\d{2}\b|\b(aceit\w+|pix|cartao|cartoes|frete|gratis|cupom|desconto|promocao|abrimos|fechamos|esgotad\w*|indisponive\w*|acabou|nao temos|entregamos|fazemos entrega)\b/;
export const answerStatesOfficialFact = (answer: string) => OFFICIAL_CLAIM.test(String(answer ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase());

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
  const voice = normalizeBaoVoiceStyle(source.voice);
  return {
    ...(isDefaultBaoVoice(voice) ? {} : { voice }),
    aliases: list<BaoAlias>(source.aliases, (item) => {
      const term = plainTerm(clean(item.term, 32)), target = clean(item.target, 60);
      return term.length >= 3 && plainTerm(target) && plainTerm(target) !== term ? [term, { term, target, active: item.active !== false, ...traced(item) }] : null;
    }),
    answers: list<BaoAnswer>(source.answers, (item) => {
      const term = plainTerm(clean(item.term, 32)), answer = clean(item.answer, 240);
      return term.length >= 3 && answer && !answerNeedsOfficialRecord(term) && !answerStatesOfficialFact(answer) ? [term, { term, answer, active: item.active !== false, ...traced(item) }] : null;
    }),
  };
}

/** O que pode ir para a leitura pública: só ensinamento ativo, só o texto que o Bão precisa (sem origem, data ou desligados). */
export function publicBaoKnowledge(knowledge: BaoKnowledge) {
  return {
    schemaVersion: 1,
    ...(knowledge.voice ? { voice: knowledge.voice } : {}),
    aliases: knowledge.aliases.filter((item) => item.active).map(({ term, target }) => ({ term, target })),
    answers: knowledge.answers.filter((item) => item.active).map(({ term, answer }) => ({ term, answer })),
  };
}

/** Texto que parece dado de alguém (e-mail, telefone, documento, número longo) não é conhecimento da loja. */
export const hasPersonalData = (text: string) => /[^\s@]+@[^\s@]+\.[a-z]{2,}|(?:\d[\s().-]?){8,}/i.test(text);
export const knowledgeHasPersonalData = (knowledge: BaoKnowledge) =>
  [...knowledge.aliases.flatMap((item) => [item.term, item.target]), ...knowledge.answers.flatMap((item) => [item.term, item.answer])].some(hasPersonalData);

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

export type BaoCategory = "cardapio" | "pagamentos" | "loja" | "demanda" | "compra";
export type BaoItemStatus = "pendente" | "respondido" | "ignorado";
export type BaoItem = {
  id: string; category: BaoCategory; status: BaoItemStatus;
  subject: string; title: string; occurrences: string; problem: string; need: string;
  /** Só termos vindos de clientes: permitem ignorar, dar outro nome ou escrever a resposta. */
  term?: string;
  /** De onde veio e que tipo de situação é (nomes do desenho B02). */
  source?: "busca" | "pergunta";
  /** Só apareceu nos últimos 7 dias. */
  fresh?: boolean;
  /** Outras formas em que o mesmo pedido apareceu. */
  variants?: string[];
  kind?: string;
  /** Por que ficou sem resposta (ER23): falta de cadastro, informação não consultada ou frase não compreendida. */
  cause?: "cadastro" | "consulta" | "compreensao";
  tab?: "operacao" | "catalogo" | "campanhas";
  teach: ("alias" | "answer")[];
  count: number;
};

const GAP_CATEGORY: Record<BaoGap["key"], BaoCategory> = { ingredientes: "cardapio", listas: "cardapio", retiradas: "cardapio", bandeiras: "pagamentos", vales: "pagamentos", contradicao: "pagamentos", combos: "cardapio", vinculo: "cardapio", anterior: "cardapio", iguais: "cardapio", canais: "loja", links: "cardapio", horarios: "loja", cadastro: "loja" };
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
  const groups = new Map<string, { term: string; count: number; source: "busca" | "pergunta"; variants: string[] }>();
  const heard = [...(input.signals?.searches ?? []).map((item) => ({ ...item, source: "busca" as const })), ...(input.signals?.unanswered ?? []).map((item) => ({ ...item, source: "pergunta" as const }))];
  heard.push(...(input.signals?.singles ?? []).filter((item) => relevantSingle(item.term, input.products)).map((item) => ({ ...item, count: 1 })));
  for (const found of heard) {
    // Junto ou separado ("x tudo" / "xtudo") é o mesmo pedido.
    const key = (canonicalSearchQuery(applyAliases(found.term, input.knowledge)) || found.term).replace(/\s+/g, "");
    const current = groups.get(key);
    if (current) { current.count += found.count; if (found.term !== current.term && !current.variants.includes(found.term)) current.variants.push(found.term); } else groups.set(key, { term: found.term, count: found.count, source: found.source, variants: [] });
  }
  const available = input.products?.filter((product) => product.disponivel !== false) ?? null;
  for (const { term, count, source, variants } of groups.values()) {
    const said = applyAliases(term, input.knowledge);
    const base = { id: `term:${term}`, term, count, source, fresh: input.signals?.fresh?.includes(term) === true, variants, occurrences: times(count), title: `Procuraram “${term}”`, teach: [] as BaoItem["teach"] };
    const put = (item: Omit<BaoItem, "id" | "term" | "count" | "occurrences" | "title" | "teach"> & { teach?: BaoItem["teach"] }) =>
      items.push({ cause: item.status === "respondido" ? (source === "pergunta" && !["Resposta oficial"].includes(item.subject) ? "consulta" : undefined) : item.category === "pagamentos" || item.category === "loja" ? "cadastro" : item.subject === "Não encontrado" ? "compreensao" : undefined, kind: item.category === "cardapio" || item.subject === "Cardápio" ? "Cardápio" : item.status === "respondido" ? item.subject : "Informação desconhecida", ...base, ...item, status: input.ignored.includes(term) ? "ignorado" : item.status });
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
    if (paused.length) { put({ kind: "Produto pausado", category: "demanda", status: "pendente", subject: "Indisponível agora", problem: `Está no cardápio, mas pausado: ${names(paused)}.`, need: "Disponibilidade", tab: "catalogo" }); continue; }
    // Parecido com um nome do cardápio: provável apelido ou grafia; senão, produto que não encontrei.
    const near = suggestCatalogQueries(available, said, 1)[0];
    put({ kind: near ? "Possível apelido de produto" : "Produto não encontrado", category: "demanda", status: "pendente", subject: "Não encontrado",
      problem: near ? `Parece com “${near}”, que está no cardápio. Ensine o nome se for a mesma coisa.` : "Não achei no cardápio. Pode ser outro nome para algo que vocês têm, ou algo que ainda não vendem.", need: "Sua avaliação", teach: answerNeedsOfficialRecord(term) ? ["alias"] : ["alias", "answer"] });
  }
  for (const refusal of input.signals?.refusals ?? []) items.push({ id: `refusal:${refusal.code}`, category: "compra", status: "pendente", subject: "Dificuldade para pedir", kind: "Dificuldade na compra", title: `Pedido travou: ${refusal.label}`, occurrences: times(refusal.count), problem: "O cliente não conseguiu concluir nesse momento.", need: "Conferir o cadastro ligado", tab: /PRODUCT|ADDON|PRICE/.test(refusal.code) ? "catalogo" : "operacao", teach: [], count: refusal.count });
  return items.sort((a, b) => b.count - a.count);
}

type CoverageInput = {
  hoursPublished: boolean | null;
  profileGaps: number | null;
  payments: PaymentFacts | null;
  catalog: { eligible: number; missingIngredients: number; toConfirm: number; missingRemovals: number } | null;
};
/** Pontos que o cadastro da loja pode ter em falta: cada um resolvido conta. */
const PROFILE_POINTS = 8;
export type BaoCheck = { label: string; share: number; tab: "operacao" | "catalogo" };

/** Os critérios, um a um: o percentual é a média deles. null: alguma fonte ainda não foi lida. */
export function baoCoverageChecks({ hoursPublished, profileGaps, payments, catalog }: CoverageInput): BaoCheck[] | null {
  if (hoursPublished === null || profileGaps === null || !payments || !catalog) return null;
  const share = (missing: number) => catalog.eligible ? Math.max(0, 1 - missing / catalog.eligible) : 1;
  return [
    { label: "Horários publicados", share: hoursPublished ? 1 : 0, tab: "operacao" },
    { label: "Cadastro da loja", share: Math.max(0, 1 - profileGaps / PROFILE_POINTS), tab: "operacao" },
    { label: "Bandeiras de cartão", share: activeFacts(payments, "brand").length ? 1 : 0, tab: "operacao" },
    { label: "Vales e benefícios", share: activeFacts(payments, "voucher").length ? 1 : 0, tab: "operacao" },
    { label: "Prazo de entrega", share: payments.deliveryTime ? 1 : 0, tab: "operacao" },
    { label: "Lanches com ingredientes", share: share(catalog.missingIngredients), tab: "catalogo" },
    { label: "Composições confirmadas", share: share(catalog.toConfirm), tab: "catalogo" },
    { label: "Itens que dá para retirar", share: share(catalog.missingRemovals), tab: "catalogo" },
  ];
}

/** Quanto do que o Bão consegue conferir está preenchido (nunca estimado). */
export function baoCoverage(input: CoverageInput): number | null {
  const checks = baoCoverageChecks(input);
  return checks ? Math.floor(checks.reduce((sum, check) => sum + check.share, 0) / checks.length * 100) : null;
}
