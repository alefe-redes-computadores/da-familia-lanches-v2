import type { BaoIconName } from "@/components/ui/bao/baoIcons";
/**
 * Contrato semântico das respostas do Bão: a resolução comercial devolve dados estruturados (conclusão, comparação,
 * conta, avisos e ações); quem desenha é `components/ui/bao/BaoResponseView`. Nenhum preço é lido de texto.
 * Puro: não grava, não mexe na sacola e usa só o cadastro recebido.
 */
import type { Product } from "@/data/products";
import { plainSpeech, quoteBaoPlan, type BaoPlan, type BaoAddonsFor } from "@/lib/baoPlan";
import { onDate } from "@/lib/baoMine";
import { baoDrinkChoices, type BaoSuggestion } from "@/lib/baoSuggestions";

export type BaoComparisonItem = { productId: string; name: string; note: string; price: number; /** Sobra (ou falta, se negativa) do orçamento. */ leftover: number | null; tag?: string };
export type BaoCriterion = { hint?: string; key: string; label: string; verdict: string; items: BaoComparisonItem[] };
/** Texto com destaque semântico: o que orienta a decisão vem marcado pela composição, não por palavra fixa na tela. */
export type BaoText = (string | { strong: string })[];
export type BaoInfoRow = { icon: BaoIconName; title: string; detail?: string; value?: string; ok?: boolean };
export type BaoOption = { productId?: string; key: string; label: string; detail: string; price: number | null; plan: BaoPlan };
export type BaoResponse = {
  /** Escolha feita dentro da própria resposta; cada opção leva a simulação já calculada. */
  options?: BaoOption[];
  selected?: string;
  conclusion: string;
  explanation?: string | BaoText;
  /** Lista informativa com ícone (formas de pagamento, horário, endereço). */
  info?: BaoInfoRow[];
  /** Nome da decisão para o seletor. */
  optionsLabel?: string;
  /** Ressalva do próprio assunto, junto da lista. */
  caveat?: string;
  /** Ação principal da resposta; `href` abre um canal oficial. */
  primaryAction?: { key: string; label: string; href?: string; quiet?: boolean };
  /** Produto em destaque. */
  primary?: string;
  /** Recomendação com motivo (GOLD 41): produto, selo e síntese. */
  feature?: { productId: string; kicker?: string; summary?: string };
  alternative?: { productId: string; title: string; note: string; delta: string };
  comparison?: { criteria: BaoCriterion[] };
  money?: { lines: { label: string; value: number; strong?: boolean; good?: boolean }[]; leftover?: { label: string; value: number; used: number } };
  actions: BaoSuggestion[];
  notice?: string;
};

const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const cents = (value: number) => Math.round(value * 100);
const COMMON = new Set(["pao", "hamburguer", "carne", "salada", "molho", "alface", "tomate", "maionese", "milho", "batata palha", "cebola"]);
const ingredientsOf = (product: Product) => (product.detailsItems ?? []).map((item) => item.trim()).filter(Boolean);
const join = (list: string[]) => list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} e ${list[list.length - 1]}`;

const lower = (text: string) => text.toLocaleLowerCase("pt-BR");
/** O que diferencia o item, sem repetir o cadastro inteiro (pão, hambúrguer, salada). */
export function baoHighlights(product: Product, off: readonly string[] = []): string[] {
  const listedItems = ingredientsOf(product).length ? ingredientsOf(product) : (product.description ?? "").split(".")[0].split(/,\s*|\s+e\s+/);
  const gone = new Set(off.map(plainSpeech));
  return listedItems.map((item) => lower(item.trim())).filter((item) => item && !COMMON.has(plainSpeech(item)) && !gone.has(plainSpeech(item)));
}
export function baoSummary(product: Product, off: readonly string[] = []): string {
  const own = baoHighlights(product, off).slice(0, 3);
  return own.length ? `Com ${join(own)}.` : "";
}

/** "Qual desses vale mais a pena?": depende do que importa — a pessoa troca o critério sem sair da conversa. */
export function composeBaoWorth(products: readonly Product[], options: { budget: number | null; people: number | null }): BaoResponse | null {
  const list = products.filter((product) => product.disponivel !== false && Number.isFinite(product.price) && product.price > 0).slice(0, 4);
  if (list.length < 2) return null;
  const count = new Map<string, { label: string; total: number }>();
  for (const product of list) for (const label of new Set(ingredientsOf(product))) {
    const key = plainSpeech(label), found = count.get(key);
    count.set(key, { label: found?.label ?? label, total: (found?.total ?? 0) + 1 });
  }
  // Só vira critério o ingrediente que separa as opções (está em algumas, não em todas).
  const distinct = [...count.entries()].filter(([key, value]) => value.total < list.length && !COMMON.has(key)).sort((a, b) => b[1].total - a[1].total);
  const seats = options.people ?? 1;
  const item = (product: Product): BaoComparisonItem => {
    const own = ingredientsOf(product).filter((label) => distinct.some(([key]) => key === plainSpeech(label))).slice(0, 2);
    return { productId: product.id, name: product.name, price: product.price,
      note: own.length ? `Com ${join(own.map((label) => label.toLocaleLowerCase("pt-BR")))}` : "",
      leftover: options.budget === null ? null : (cents(options.budget) - cents(product.price) * seats) / 100 };
  };
  const byPrice = [...list].sort((a, b) => a.price - b.price || a.name.localeCompare(b.name, "pt-BR"));
  const cheap = byPrice[0];
  const tie = cents(byPrice[1].price) === cents(cheap.price);
  const criteria: BaoCriterion[] = [{ key: "economy", label: "Economia", hint: "Priorizar o menor preço",
    verdict: tie ? `${cheap.name} e ${byPrice[1].name} saem pelo mesmo preço.` : options.budget === null ? `O ${cheap.name} é o mais em conta.` : `O ${cheap.name} deixa mais dinheiro disponível no seu orçamento.`,
    items: byPrice.map((product, index) => ({ ...item(product), ...(index === 0 && !tie ? { tag: "Mais econômico" } : {}) })) }];
  for (const [key, value] of distinct.slice(0, 2)) {
    const have = byPrice.filter((product) => ingredientsOf(product).some((label) => plainSpeech(label) === key));
    const label = value.label.toLocaleLowerCase("pt-BR");
    criteria.push({ key, label: `Com ${label}`, hint: `Ver quais levam ${label}`, verdict: have.length === 1 ? `Destas opções, só o ${have[0].name} leva ${label}.` : `Com ${label}, o ${have[0].name} é o mais em conta.`, items: have.map(item) });
  }
  // Recomendação com motivo: o mais em conta em destaque e o que se ganha pagando um pouco mais.
  const base = new Set(baoHighlights(cheap));
  const next = byPrice.slice(1).map((product) => ({ product, extra: baoHighlights(product).filter((item) => !base.has(item)) })).find((entry) => entry.extra.length);
  const delta = next ? (cents(next.product.price) - cents(cheap.price)) / 100 : 0;
  const explanation: BaoText = next
    ? [`O ${cheap.name} é a escolha mais econômica. Se você gosta de ${next.extra[0]}, `, { strong: delta > 0 ? `vale considerar o ${next.product.name} por ${money(delta)} a mais` : `o ${next.product.name} sai pelo mesmo preço` }, "."]
    : [tie ? "Eles saem pelo mesmo preço." : `O ${cheap.name} é a escolha mais econômica.`];
  return { conclusion: "Depende do que você mais gosta.", explanation, comparison: { criteria },
    feature: { productId: cheap.id, kicker: tie ? "" : "Mais econômico", summary: baoSummary(cheap) },
    alternative: next ? { productId: next.product.id, title: delta > 0 ? "Um pouco mais por mais sabor" : "Pelo mesmo preço", note: `Para quem gosta de ${join(next.extra.slice(0, 2))}.`, delta: delta > 0 ? `+ ${money(delta)} em relação ao ${cheap.name}` : "" } : undefined,
    actions: [{ key: "compare", label: next ? "Comparar os dois" : "Comparar" }, { key: "duo", label: "Montar para 2 pessoas" }, { key: "more", label: "Ver outras opções" }],
    notice: `Valores dos produtos${seats > 1 ? ` (sobra calculada para ${seats} unidades)` : ""}, sem entrega.` };
}

export const isBaoWorthQuestion = (text: string) => /\bqual (?:dess[ea]s|del[ea]s|das (?:duas|opcoes)|dos (?:dois|tres)|deles)?.*\b(?:vale(?: mais)? a pena|compensa|e melhor|escolho|voce escolheria)\b|\bqual (?:vale|compensa) mais\b/.test(plainSpeech(text));

/** Pede mais uma bebida para a conta em andamento ("quero uma bebida", "e se acrescentar um refri"). Recusa não conta. */
export const isBaoDrinkAsk = (text: string) => { const said = plainSpeech(text);
  return /\b(?:acrescent\w+|adicion\w+|coloc\w+|inclu\w+|quero|queria|bota\w*|manda|e se|e (?:um|uma))\b.*\b(?:bebidas?|refri|refrigerantes?|sucos?)\b/.test(said) && !/\b(?:nao|sem|tira\w*|remov\w+)\b/.test(said); };

/** "E se acrescentar uma bebida?": as escolhas ficam na própria resposta, com a conta antes e depois. */
export function composeBaoDrinks(base: BaoPlan, products: readonly Product[], addonsFor: BaoAddonsFor, choice?: string, /** Produto da bebida já escolhida. */ picked?: string): BaoResponse {
  const before = quoteBaoPlan(base, products, addonsFor).subtotal, budget = base.budget ?? 0;
  const drinks = baoDrinkChoices(base, products, addonsFor).map((item): BaoOption => {
    const plan = item.plan!, added = plan.lines[plan.lines.length - 1], product = products.find((entry) => entry.id === added.productId)!;
    return { key: item.key, label: item.key === "share" ? "Para compartilhar" : item.key === "each" ? "Uma para cada" : "Uma bebida",
      productId: product.id, detail: `${added.quantity} × ${product.name}`, price: cents(product.price) * added.quantity / 100, plan };
  }).sort((a, b) => Number(b.key === "share") - Number(a.key === "share"));
  // A escolha feita nunca é trocada em silêncio: se saiu do cardápio, avisa e espera o cliente decidir.
  const chosen = picked ? products.find((entry) => entry.id === picked) : undefined;
  const lost = picked && !drinks.some((item) => item.productId === picked)
    ? chosen && chosen.disponivel !== false ? `${chosen.name} não cabe mais nessa conta.` : `${chosen?.name ?? "A bebida escolhida"} não está disponível agora.` : "";
  if (!drinks.length) return { conclusion: lost || "Nenhuma bebida cabe no que sobrou.", explanation: `Ainda há ${money(Math.max(0, budget - before))} disponíveis.`, actions: [] };
  const options: BaoOption[] = [...drinks, { key: "none", label: "Manter somente os lanches", detail: "", price: null, plan: base }];
  const current = lost ? options[options.length - 1] : options.find((item) => picked && item.productId === picked) ?? options.find((item) => item.key === choice) ?? options[0];
  const total = quoteBaoPlan(current.plan, products, addonsFor).subtotal, left = (cents(budget) - cents(total)) / 100;
  const same = drinks.length > 1 && drinks.every((item) => item.price === drinks[0].price);
  return {
    conclusion: lost ? `${lost} Escolha outra ou siga sem.` : "Que tal completar com uma bebida?",
    explanation: same ? [`As duas opções custam `, { strong: money(drinks[0].price!) }, ". Escolha a que combina mais com vocês."] : "Cabe no seu orçamento. Escolha a que combina mais.",
    optionsLabel: "Escolha a bebida", options, selected: current.key,
    money: {
      lines: current.price === null ? [{ label: "Total", value: total, strong: true }]
        : [{ label: "Simulação anterior", value: before }, { label: "Bebida acrescentada", value: current.price }, { label: "Novo total", value: total, strong: true }],
      leftover: { label: "Ainda disponível", value: left, used: budget > 0 ? total / budget : 0 },
    },
    notice: `${base.people && base.people > 1 ? `${money(Math.round(cents(total) / base.people) / 100)} por pessoa · ` : ""}Sem entrega`,
    actions: [{ key: "review", label: "Revisar e adicionar à sacola" }],
  };
}

/** "O que você me indica?": uma recomendação real na hora, sem abrir com interrogatório. */
export function composeBaoDiscovery(products: readonly Product[]): BaoResponse | null {
  const pool = products.filter((product) => product.disponivel !== false && product.price > 0 && product.category !== "bebidas" && !product.bundleItems?.length)
    .sort((a, b) => a.price - b.price || a.name.localeCompare(b.name, "pt-BR"));
  const chosen = pool.find((product) => product.isSuggestion) ?? pool[0];
  if (!chosen) return null;
  return {
    conclusion: "Tenho uma boa sugestão para você.",
    explanation: chosen.isSuggestion ? `O ${chosen.name} está entre as sugestões da casa.` : `O ${chosen.name} é o lanche mais em conta do cardápio agora.`,
    primary: chosen.id,
    actions: [{ key: "two", label: "Somos 2 pessoas", text: "para 2 pessoas" }, { key: "cheap", label: "Mais econômicos", text: "Mais baratas" }, { key: "promo", label: "Promoções", text: "Promoções" }],
  };
}

const METHOD = { pix: ["Pix", "Pagamento digital"], card: ["Cartão", "Pago"], cash: ["Dinheiro", "Informe se precisar de troco"] } as const;
/** Formas de pagamento aceitas agora (já sem as desligadas pela loja). */
export function composeBaoPayment(methods: readonly ("pix" | "card" | "cash")[], options: { yes: boolean; pickupOnly: boolean; notes?: string }): BaoResponse {
  const where = options.pickupOnly ? "na retirada" : "na entrega";
  return {
    conclusion: options.yes ? "Aceitamos, sim!" : "Formas de pagamento",
    explanation: ["Você escolhe a ", { strong: "forma de pagamento" }, " ao finalizar o pedido."],
    info: methods.map((method) => ({ icon: method, title: METHOD[method][0], detail: method === "card" ? `Pago ${where}` : METHOD[method][1], ok: true })),
    caveat: options.notes || undefined,
    actions: [...(methods.includes("pix") ? [{ key: "pix", label: "Como pagar pelo Pix?" }] : []), ...(methods.includes("cash") ? [{ key: "change", label: "Como pedir troco?" }] : [])],
  };
}

/** Taxa de entrega: com bairro da tabela responde o valor; sem ele, pede só o que falta. */
export function composeBaoFee(found: { district: string; fee: number; saved: boolean } | null, options: { failed: boolean; named: boolean }): BaoResponse {
  const pickup = { key: "pickup", label: "Posso retirar na loja?" };
  if (found) return {
    conclusion: found.fee === 0 ? `Entrega sem taxa para ${found.district}.` : `A taxa para ${found.district} é ${money(found.fee)}.`,
    explanation: [found.saved ? "Usei o bairro do seu endereço principal. " : "", "O checkout ", { strong: "confere de novo com o seu endereço" }, "."].filter(Boolean),
    actions: [pickup],
  };
  return {
    conclusion: "Depende do seu bairro.",
    explanation: [options.failed ? "Não consegui ler a tabela agora. " : options.named ? "Não achei esse bairro na tabela. " : "", "Para calcular o valor certo, preciso saber ", { strong: "onde você quer receber o pedido" }, "."].filter(Boolean),
    info: [{ icon: "address", title: "Endereço de entrega", detail: "Informe o bairro aqui na conversa." }],
    primaryAction: { key: "district", label: "Informar meu bairro", quiet: true },
    actions: [pickup],
  };
}

/** Funcionamento numa data: só o publicado; sem publicação, mostra o expediente habitual sem prometer a data. */
export function composeBaoDate(asked: { name: string }, found: { closed: boolean; open?: string; close?: string } | undefined, weekly: string, contactHref: string): BaoResponse {
  const confirm = { key: "confirm", label: "Confirmar com a equipe", href: contactHref };
  const name = onDate(asked.name);
  if (found?.closed) return { conclusion: `A loja vai estar fechada ${name}.`, actions: [] };
  if (found) return { conclusion: `A loja abre ${name}.`, explanation: found.open && found.close ? ["Das ", { strong: `${found.open} às ${found.close}` }, "."] : "O horário ainda não foi publicado.", actions: [] };
  return {
    conclusion: "O horário especial ainda não foi divulgado.",
    explanation: [`Temos o expediente habitual, mas `, { strong: `o funcionamento ${name} ainda não está confirmado` }, "."],
    info: weekly ? [{ icon: "calendar", title: "Horário habitual", detail: weekly }] : undefined,
    caveat: "Nessa data o expediente pode ser diferente.",
    primaryAction: confirm, actions: [],
  };
}

/** Passo a passo do Pix como a tela do pedido realmente funciona; nada de confirmação automática. */
export function composeBaoPixHow(): BaoResponse {
  return {
    conclusion: "Pix em três passos.",
    explanation: ["Escolha Pix ao finalizar. O pedido fica recebido, e ", { strong: "o pagamento é confirmado pela equipe" }, "."],
    info: [
      { icon: "ok", title: "Confirme o pedido", detail: "A próxima tela mostra o valor e a chave Pix." },
      { icon: "pix", title: "Copie a chave e pague", detail: "No aplicativo do seu banco." },
      { icon: "cash", title: "Envie o comprovante", detail: "Pelo WhatsApp, no botão da mesma tela." },
    ],
    actions: [{ key: "orders", label: "Já fiz o Pix" }],
  };
}

export function composeBaoPickup(address: string): BaoResponse {
  return {
    conclusion: "Pode, sim!",
    explanation: ["Ao finalizar, escolha Retirada. ", { strong: "Não tem taxa de entrega" }, "."],
    info: address ? [{ icon: "address", title: "Onde retirar", detail: address }] : undefined,
    actions: [{ key: "schedule", label: "Qual o horário de vocês?" }],
  };
}
