/** Bão Gestor: o que falta para o Bão responder e o que os clientes têm pedido. Regras puras sobre dados que o Admin
 * já leu; sem consulta nova, sem gravação. Só conta o que está nos pedidos carregados e nunca apresenta isso como total. */
import type { BaoFinding } from "@/lib/baoDomains";
import type { BaoSignalSummary, BaoTopic } from "@/lib/baoSignals";
import type { Product } from "@/data/products";
import { checkOffer } from "@/lib/offerCheck";

export type BaoGap = { key: "horarios" | "ingredientes" | "listas" | "retiradas" | "bandeiras" | "vales" | "contradicao" | "combos" | "vinculo" | "anterior" | "iguais" | "canais" | "links" | "cadastro"; label: string; detail: string; tab: "operacao" | "catalogo" | "campanhas" };
export type BaoDemandOrder = Record<string, unknown>;
export type BaoAsk = { text: string; orders: number };

const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
const first = (list: readonly string[]) => `${list[0]}${list.length > 1 ? ` e mais ${list.length - 1}` : ""}`;
export type BaoOffers = { unlinked: string[]; inflated: string[]; mismatched: string[] };

/** Contradições dos combos à venda, comprovadas pelo próprio cadastro. Não altera preço nem pausa nada. */
export function comboOfferProblems(products: readonly Product[]): BaoOffers {
  const found: BaoOffers = { unlinked: [], inflated: [], mismatched: [] };
  const paired = new Set<string>();
  for (const combo of products) {
    if (combo.disponivel === false || !combo.bundleItems?.length) continue;
    const check = checkOffer({ id: combo.id, name: combo.name, detailsItems: combo.detailsItems, price: combo.price, oldPrice: combo.oldPrice ?? null, disponivel: true, bundleItems: combo.bundleItems }, products);
    if (check.unlinkedItems.length) found.unlinked.push(combo.name);
    if (check.previousAboveSum) found.inflated.push(combo.name);
    for (const other of check.equivalents) {
      const pair = [combo.id, other.id].sort().join("|");
      if (other.difference && !paired.has(pair)) { paired.add(pair); found.mismatched.push(`${combo.name} e ${other.name}`); }
    }
  }
  // Cadastro antigo, sem itens vinculados: o que o cliente vê igual é o nome.
  const named = new Map<string, Product>();
  for (const combo of products) {
    if (combo.disponivel === false || combo.category !== "combos") continue;
    const name = combo.name.toLocaleLowerCase("pt-BR").replace(/\s+/g, " ").trim();
    const other = named.get(name);
    if (!other) { named.set(name, combo); continue; }
    const pair = [other.id, combo.id].sort().join("|");
    if (other.price !== combo.price && !paired.has(pair)) { paired.add(pair); found.mismatched.push(`${other.name} (dois cadastros com o mesmo nome)`); }
  }
  return found;
}

export function baoGaps(input: {
  /** null: o funcionamento ainda não foi lido; não vira lacuna nem "tudo certo". */
  hoursPublished: boolean | null;
  catalog: { eligible: number; missingIngredients: number; toConfirm: number; missingRemovals: number } | null;
  /** Ausente ou null: cadastro de pagamento ainda não lido. */
  payments?: { brands: number; vouchers: number; cardOff?: boolean; acceptedCards?: number } | null;
  /** Faltas do cadastro institucional (storeProfileGaps); null: ainda não lido. */
  profile?: readonly string[] | null;
  /** Combos à venda que levam item pausado; null: cardápio ainda não lido. */
  pausedInCombos?: readonly string[] | null;
  /** Conferência dos combos à venda (mesma regra usada ao salvar a oferta); null: cardápio ainda não lido. */
  offers?: BaoOffers | null;
  /** Canais ativos sem endereço; null: cadastro de canais ainda não lido. */
  channelsWithoutLink?: readonly string[] | null;
  /** Links de anúncio no ar que levam a produto inexistente ou pausado; null: ainda não lidos. */
  brokenLinks?: readonly string[] | null;
}): BaoGap[] {
  const gaps: BaoGap[] = [], catalog = input.catalog;
  if (input.hoursPublished === false) gaps.push({ key: "horarios", label: "Horários não publicados", detail: "Sem isso, não dá para dizer quando abre ou fecha.", tab: "operacao" });
  if (input.profile?.length) gaps.push({ key: "cadastro", label: "Cadastro da loja incompleto", detail: `${input.profile[0]}${input.profile.length > 1 ? ` E mais ${n(input.profile.length - 1, "ponto", "pontos")}.` : ""}`, tab: "operacao" });
  if (catalog?.missingIngredients) gaps.push({ key: "ingredientes", label: n(catalog.missingIngredients, "lanche sem ingredientes", "lanches sem ingredientes"), detail: "Perguntas sobre o que vem no lanche ficam sem resposta.", tab: "catalogo" });
  if (catalog?.toConfirm) gaps.push({ key: "listas", label: n(catalog.toConfirm, "lista de ingredientes por confirmar", "listas de ingredientes por confirmar"), detail: "Não dá para garantir que um ingrediente fica de fora.", tab: "catalogo" });
  if (catalog?.missingRemovals) gaps.push({ key: "retiradas", label: n(catalog.missingRemovals, "lanche sem retiradas definidas", "lanches sem retiradas definidas"), detail: "O cliente só consegue pedir pela observação.", tab: "catalogo" });
  // Contradição entre áreas: o cliente leria que aceita uma bandeira que o fechamento não oferece.
  if (input.payments?.cardOff && input.payments.acceptedCards) gaps.push({ key: "contradicao", label: "Cartão desligado, mas há bandeira ou vale aceito", detail: "O Bão diz que aceita e o fechamento não oferece cartão. Ajuste um dos dois.", tab: "operacao" });
  const combos = input.pausedInCombos ?? [];
  if (combos.length) gaps.push({ key: "combos", label: combos.length === 1 ? "Combo à venda com item pausado" : `${combos.length} combos à venda com item pausado`, detail: `${combos[0]}${combos.length > 1 ? ` e mais ${combos.length - 1}` : ""}: o cliente consegue pedir o que a cozinha pausou.`, tab: "catalogo" });
  const { unlinked = [], inflated = [], mismatched = [] } = input.offers ?? {};
  if (unlinked.length) gaps.push({ key: "vinculo", label: unlinked.length === 1 ? "Combo anuncia item que não está vinculado" : `${unlinked.length} combos anunciam item não vinculado`, detail: `${first(unlinked)}: sem o vínculo, a soma e a disponibilidade do combo saem erradas.`, tab: "catalogo" });
  if (inflated.length) gaps.push({ key: "anterior", label: inflated.length === 1 ? "Preço anterior acima dos itens avulsos" : `${inflated.length} combos com preço anterior acima dos avulsos`, detail: `${first(inflated)}: o “de” é maior que comprar tudo separado. Confira se é isso mesmo.`, tab: "catalogo" });
  if (mismatched.length) gaps.push({ key: "iguais", label: "Combos iguais com preços diferentes", detail: `${mismatched.slice(0, 3).join("; ")}: o cliente vê a mesma oferta por dois valores. Se for proposital, diferencie o nome; se não, pause ou corrija um deles.`, tab: "catalogo" });
  const noLink = input.channelsWithoutLink ?? [], broken = input.brokenLinks ?? [];
  if (broken.length) gaps.push({ key: "links", label: broken.length === 1 ? "Link de anúncio no ar sem oferta disponível" : `${broken.length} links de anúncio sem oferta disponível`, detail: `${first(broken)}: quem clicar no anúncio não encontra o produto.`, tab: "campanhas" });
  if (noLink.length) gaps.push({ key: "canais", label: noLink.length === 1 ? "Canal ativo sem link" : `${noLink.length} canais ativos sem link`, detail: `${first(noLink)}: o cliente não consegue abrir. Cole o endereço ou oculte o canal.`, tab: "operacao" });
  if (input.payments?.brands === 0) gaps.push({ key: "bandeiras", label: "Bandeiras de cartão não informadas", detail: "Quem pergunta pela bandeira não recebe resposta.", tab: "operacao" });
  if (input.payments?.vouchers === 0) gaps.push({ key: "vales", label: "Vale-refeição não informado", detail: "Cadastre se aceita ou não; sem isso, o cliente precisa perguntar à equipe.", tab: "operacao" });
  return gaps;
}

const key = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Observações repetidas (contadas uma vez por pedido) e cancelamentos por item indisponível. */
export function baoDemand(orders: readonly BaoDemandOrder[]): { considered: number; asks: BaoAsk[]; unavailable: number } {
  const asks = new Map<string, BaoAsk>();
  let unavailable = 0;
  for (const order of orders) {
    if (order.cancelReasonCode === "item_unavailable") unavailable += 1;
    const notes = [order.observacao, ...(Array.isArray(order.itens) ? order.itens.map((item: { observation?: unknown }) => item?.observation) : [])];
    const seen = new Set<string>();
    for (const note of notes) {
      if (typeof note !== "string") continue;
      const id = key(note);
      // Recado curto é pedido de preparo; texto longo costuma ser conversa e pode trazer dado pessoal.
      if (id.length < 4 || note.trim().length > 40 || /\d{4,}/.test(id) || seen.has(id)) continue;
      seen.add(id);
      const current = asks.get(id);
      if (current) current.orders += 1; else asks.set(id, { text: note.trim(), orders: 1 });
    }
  }
  return { considered: orders.length, asks: [...asks.values()].filter((ask) => ask.orders > 1).sort((a, b) => b.orders - a.orders).slice(0, 5), unavailable };
}

/** Itens que saem juntos nos pedidos carregados: oportunidade para o gestor avaliar; preço e oferta são dele. */
export function baoPairs(orders: readonly BaoDemandOrder[]): { names: [string, string]; orders: number }[] {
  const pairs = new Map<string, { names: [string, string]; orders: number }>();
  for (const order of orders) {
    const names = [...new Set((Array.isArray(order.itens) ? order.itens : []).map((item: { name?: unknown }) => typeof item?.name === "string" ? item.name.trim() : "").filter((name) => name && !/combo/i.test(name)))].sort().slice(0, 8);
    for (let i = 0; i < names.length; i += 1) for (let j = i + 1; j < names.length; j += 1) {
      const id = `${names[i]}|${names[j]}`, current = pairs.get(id);
      if (current) current.orders += 1; else pairs.set(id, { names: [names[i], names[j]], orders: 1 });
    }
  }
  return [...pairs.values()].filter((pair) => pair.orders >= 3).sort((a, b) => b.orders - a.orders).slice(0, 3);
}

/** Uma manifestação só, pela maior necessidade; sem nada a dizer, silêncio. */
export function baoManagerFinding(gaps: readonly BaoGap[], demand: { unavailable: number }, signals?: { refusals: readonly { label: string; count: number }[]; searches: readonly { term: string; count: number }[] } | null): BaoFinding | null {
  if (demand.unavailable) return { tag: "Atenção", title: "Cliente ficou sem o que pediu", text: `${n(demand.unavailable, "pedido foi cancelado", "pedidos foram cancelados")} por item indisponível entre os carregados. Vale conferir o que está pausado.` };
  const refusal = signals?.refusals[0];
  if (refusal && refusal.count > 2) return { tag: "Atenção", title: "Pedido travando no fechamento", text: `Mais frequente nos últimos 14 dias: ${refusal.label} (${refusal.count} vezes). Vale conferir o cadastro ligado a isso.` };
  const search = signals?.searches[0];
  if (search && search.count > 2) return { title: "Procuraram e não acharam", text: `“${search.term}” foi buscado ${search.count} vezes sem resultado. Se vocês têm, vale ajustar o nome ou a descrição.` };
  if (gaps.length) return { title: "Tem pergunta que eu ainda não sei responder", text: `${gaps[0].label}. ${gaps[0].detail}` };
  return null;
}

export type BaoEvidence = { id: string; tag: string; title: string; figure: string; figureLabel: string; text: string; suggestion?: string; tab?: BaoGap["tab"]; good?: boolean };
const TOPIC_NAME: Record<BaoTopic, string> = { payment: "pagamento", delivery: "entrega e retirada", ingredients: "ingredientes", personalization: "personalização" };
const TOPIC_TAB: Record<BaoTopic, BaoGap["tab"]> = { payment: "operacao", delivery: "operacao", ingredients: "catalogo", personalization: "catalogo" };

/** O que os clientes mostram, com evidência e ação. Conta visitas, não pessoas; sem pedido identificado não é venda perdida.
 * `comboSizes`: quantas pessoas cada combo disponível serve (só composição completa); null = cardápio não conferido. */
export function baoEvidence(signals: BaoSignalSummary | null | undefined, comboSizes: readonly number[] | null): BaoEvidence[] {
  if (!signals) return [];
  const cards: BaoEvidence[] = [];
  const wanted = comboSizes && signals.party?.find((item) => item.count >= 3 && !comboSizes.includes(item.people));
  if (wanted) cards.push({ id: `party:${wanted.people}`, tag: "Oportunidade comercial", title: `Procuram opção para ${wanted.people} pessoas`, figure: String(wanted.count), figureLabel: "visitas",
    text: `Nos últimos 14 dias. Não encontrei combo disponível com composição completa para ${wanted.people} pessoas.`, suggestion: `Avaliar um combo para ${wanted.people} pessoas.`, tab: "catalogo" });
  for (const item of signals.topics ?? []) {
    if (item.unknownPrior >= 3 && item.unknownRecent < item.unknownPrior) cards.push({ id: `better:${item.topic}`, tag: "Evolução do atendimento", title: `Menos perguntas sem resposta sobre ${TOPIC_NAME[item.topic]}`, good: true,
      figure: `−${Math.round((1 - item.unknownRecent / item.unknownPrior) * 100)}%`, figureLabel: "sem resposta", text: `Semana anterior: ${item.unknownPrior}. Últimos 7 dias: ${item.unknownRecent}. É o que foi observado, não prova a causa.` });
  }
  const barriers = (signals.topics ?? []).filter((item) => item.asked >= 3 && (item.unknown > 0 || item.asked - item.ordered >= 3)).sort((a, b) => b.unknown - a.unknown || (b.asked - b.ordered) - (a.asked - a.ordered)).slice(0, 2);
  for (const barrier of barriers) {
    const without = Math.max(0, barrier.asked - barrier.ordered);
    cards.push({ id: `barrier:${barrier.topic}`, tag: "Possível barreira", title: `Dúvidas sobre ${TOPIC_NAME[barrier.topic]}`, figure: String(barrier.asked), figureLabel: "visitas perguntaram",
      text: `${barrier.unknown ? `${barrier.unknown} ${barrier.unknown === 1 ? "ficou" : "ficaram"} sem resposta. ` : ""}Em ${without} não identifiquei pedido depois, o que não quer dizer venda perdida.`,
      suggestion: barrier.topic === "payment" ? "Revisar as formas aceitas e deixá-las claras." : barrier.topic === "delivery" ? "Conferir taxas, bairros e retirada." : "Completar ingredientes e o que pode ser retirado.", tab: TOPIC_TAB[barrier.topic] });
  }
  return cards.slice(0, 3);
}

/** Contradição do cardápio: combo disponível cujo componente está pausado. */
export function combosWithPausedItem(products: readonly { id: string; name: string; disponivel?: boolean; bundleItems?: readonly { productId: string }[] }[]): string[] {
  const paused = new Set(products.filter((product) => product.disponivel === false).map((product) => product.id));
  return products.filter((product) => product.disponivel !== false && product.bundleItems?.some((item) => paused.has(item.productId))).map((product) => product.name);
}

/** Links no ar que apontam para produto que saiu do cardápio ou está pausado. */
export function linksWithoutOffer(links: readonly { label: string; productId: string; status: "active" | "paused"; startsAt?: string; endsAt?: string }[], products: readonly { id: string; disponivel?: boolean }[], now = Date.now()): string[] {
  const sellable = new Set(products.filter((product) => product.disponivel !== false).map((product) => product.id));
  return links.filter((link) => link.status === "active" && !(link.startsAt && now < Date.parse(link.startsAt)) && !(link.endsAt && now >= Date.parse(link.endsAt)) && !sellable.has(link.productId)).map((link) => link.label);
}
