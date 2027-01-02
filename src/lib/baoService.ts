/** Bão — atendimento: reconhece pedidos de ajuda e de pós-venda ANTES de tratá-los como busca no cardápio.
 * Módulo puro e determinístico. Responde só com o que o Site sabe (formas de pagamento do checkout, telas que existem) e,
 * quando a informação não está publicada, diz isso e leva à equipe. Nunca promete estorno, prazo, bandeira ou benefício,
 * e nunca registra pedido, reclamação ou alteração por conta própria. */
import { categorySentence, factSentence, mentionedFacts, paymentLine, type PaymentFacts } from "@/lib/paymentFacts";
import type { DFLHelpAnswer } from "@/lib/dflAssistGuidance";
import type { RewardsConfig } from "@/lib/rewards";

const plain = (text: string) => String(text ?? "").slice(0, 240).normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export type BaoServiceKind =
  | "pix_done" | "voucher" | "card_brand" | "no_card" | "payment" | "charge_issue" | "no_messages" | "complaint"
  | "half_portion" | "feedback" | "cancel" | "reschedule" | "change_order" | "drink_swap" | "swap" | "delivery_issue" | "arrangement" | "delivery_fee" | "delivery_time" | "cash_change" | "pay_on_delivery" | "catering" | "how_it_works" | "address" | "contact";

/** A ordem importa: o problema do cliente vem antes da pergunta comercial. */
const RULES: readonly [BaoServiceKind, RegExp][] = [
  ["charge_issue", /\b(cobrou|cobraram|cobranca|cobrado|cobrada)\b.*\b(errad\w*|duas vezes|dobro|duplicad\w*|a mais)\b|\bcobranca (errada|indevida|duplicada)\b|\b(estorno|reembolso|meu dinheiro de volta)\b/],
  ["pix_done", /\b(ja )?(fiz|paguei|enviei|mandei|transferi)\b.{0,20}\bpix\b|\bpix (ja )?(feito|enviado|pago)\b|\bja paguei\b|\bmandei o comprovante\b/],
  ["no_messages", /\b(nao|nunca)\b.{0,25}\b(receb\w*|chega\w*|chegou)\b.{0,20}\b(mensage\w*|notificac\w*|aviso\w*|whats\w*|zap)\b|\b(sem|nao tive) (retorno|resposta)\b/],
  ["cancel", /\b(cancelar|cancela|cancelamento|desistir|desisti)\b/],
  ["reschedule", /\b(reagend\w*|remarc\w*)\b|\b(mudar|trocar|alterar)\b.{0,20}\b(horario|dia|data)\b.{0,20}\b(pedido|agendamento|agendado)\b/],
  ["delivery_issue", /\b(entregador|motoboy|motoqueiro)\b.{0,40}\b(nao|errou|perdid\w*)\b|\b(nao (me )?(achou|encontrou|entregaram|recebi a entrega))\b|\b(entregar|tentar) (de novo|novamente|outra vez)\b|\b(nova tentativa|reentrega|voltou pra loja|voltou para a loja)\b|\bpedido (nao chegou|atrasad\w*|demorando)\b/],
  ["change_order", /\b(mudar|trocar|alterar|corrigir|errei)\b.{0,30}\b(endereco|pedido|pagamento|troco|numero)\b|\b(endereco|numero) errado\b|\besqueci de (pedir|colocar|tirar)\b/],
  ["half_portion", /\b(meio a meio|meia porcao|metade (d[aeo]s? )?(?!preco|valor|dobro)[a-z]{3,})\b/],
  ["drink_swap", /\b(troc\w+|mud[ae]\w*)\b.{0,30}\b(bebida|refri\w*|kuat|coca\w*|fanta|suco|guarana)\b|\b(no lugar|em vez) (do|da|de) (refri\w*|bebida|kuat|coca\w*|fanta|suco|guarana)\b/],
  ["swap", /\b(trocar|troca|trocando|substituir)\b(?!.{0,20}\btroco\b).{1,40}\bpor\b/],
  ["complaint", /\b(reclamacao|reclamar|reclamo|pessim\w*|horrivel|decepcionad\w*)\b|\b(veio|chegou|estava|esta)\b.{0,20}\b(fri[oa]|errad\w*|faltando|queimad\w*|cru|crua|amassad\w*|revirad\w*|estragad\w*)\b|\b(faltou|faltando)\b|\bnao gostei\b/],
  ["feedback", /\b(sugiro|sugestao para (voces|a loja)|minha sugestao|podiam|poderiam|voces deveriam)\b|\b(adorei|amei|parabens|muito bom|otimo atendimento|excelente|elogi\w*)\b/],
  ["voucher", /\b(vale|vr|va)\b.{0,12}\b(refeicao|alimentacao)\b|\b(vale refeicao|vale alimentacao|sodexo|ticket|alelo|pluxee|visa vale|ben visa)\b/],
  ["no_card", /\b(nao tenho|sem|esqueci|perdi)\b.{0,15}\b(o )?(cartao( fisico)?)\b|\baproximacao\b|\b(apple|google|samsung) ?pay\b|\bcartao (virtual|no celular|pelo celular)\b|\bnfc\b/],
  ["card_brand", /\b(visa|master|mastercard|elo|hipercard|amex|american express)\b|\bbandeiras?\b/],
  ["payment", /\b((da pra|da para|posso|pode|consigo) pagar\b(?!.{0,12}\b(na|no ato da) (entrega|porta))|tem (pix|maquininha)\b|formas? de pagamento|como (posso |eu )?pag\w+|aceita\w* (pix|cartao|dinheiro|debito|credito)|parcela\w*|debito|credito)\b/],
  // Onde deixar ou quando prefere receber: é o "Combinado para a entrega" do checkout.
  ["arrangement", /\b(?:deixa\w*|entreg\w+)\b.{0,30}\b(?:portaria|recepcao|na porta|vizinho)\b|\b(?:receber|entreg\w+)\b.{0,20}\b(?:depois das|antes das|entre as)\b/],
  ["delivery_fee", /\b(quanto (e|custa|fica|sai)|qual( e)?( o| a)?|tem|cobra\w*|valor d[ao]?)\b.{0,15}\b(entrega|frete|taxa de entrega)\b|\btaxa (pra|para|no|na|do|da|ate)\b|\b(entregam|voces entregam|fazem entrega|voces? entrega)\b|^entrega\w* (no|na|em) [a-z]+/],
  ["delivery_time", /\b(quanto tempo|demora (quanto|muito)|quanto demora|prazo de entrega|tempo de entrega)\b/],
  ["cash_change", /\btroco\b/],
  ["pay_on_delivery", /\b(pag\w+) (na|no ato da) (entrega|porta)\b/],
  ["catering", /\b(encomenda|festa|evento|aniversario|confraternizacao|atacado)\b/],
  ["address", /\b(onde (voces )?(ficam|fica|e a loja|estao)|qual (e )?o endereco|endereco (de voces|da loja)|localizacao|como chego|fica onde)\b/],
  ["contact", /\b((telefone|numero|contato|whats ?app|zap|instagram) (de voces|da loja)|qual (e )?o (telefone|whats ?app|zap|instagram))\b/],
  ["how_it_works", /\b(como (que )?funciona|como faco (um |o )?pedido|como e que funciona)\b/],
];

export function classifyBaoService(text: string): BaoServiceKind | null {
  const said = plain(text);
  if (!said) return null;
  return RULES.find(([, rule]) => rule.test(said))?.[0] ?? null;
}

/** "Aceita Visa e vale?" são duas perguntas: cada uma precisa da sua resposta. "Visa vale" junto é um vale. */
function cardAndVoucher(text: string) {
  const said = plain(text);
  const voucher = /\b(vale|vr|va|sodexo|ticket|alelo|pluxee)\b/.test(said);
  const card = /\b(visa|master|mastercard|elo|hipercard|amex|bandeiras?|cartao)\b/.test(said.replace(/\b(visa vale|ben visa)\b/g, ""));
  return voucher && card;
}

const PAYMENT_LINE = "Aqui dá pra pagar com Pix, dinheiro ou cartão na entrega.";
/** Sem leitura confirmada do cadastro, o Bão não afirma quais meios valem. */
const UNCONFIRMED_PAYMENT = "Não consegui conferir agora as formas de pagamento ativas; elas aparecem na hora de finalizar.";
const PICKUP_ONLY = "Hoje o pedido pelo Site é só para retirada no balcão, sem entrega.";
/** Pedido para receber em casa. Problema com pedido já feito segue o atendimento normal. */
function asksHomeDelivery(text: string) {
  const found = classifyBaoService(text);
  if (found === "delivery_issue" || found === "address") return false;
  return found === "arrangement" || found === "delivery_fee" || found === "delivery_time" || /\b(delivery|deliveri|entrega|entregam|entregar|motoboy|motoqueiro|em casa|levar ate)\b/.test(plain(text));
}
function homeDelivery(platforms: readonly { name: string; url: string; label?: string }[]): DFLHelpAnswer {
  const names = [...new Set(platforms.map((p) => p.name))];
  return {
    topic: "address", title: "Para receber em casa", action: "cart", actionLabel: "Pedir para retirar",
    guidance: names.length ? `${PICKUP_ONLY} Para receber em casa, peça pela ${names.join(" ou pela ")}.` : PICKUP_ONLY,
    ...(platforms.length ? { links: platforms.map((p) => ({ label: `Pedir: ${p.label ?? p.name}`, href: p.url })) } : {}),
  };
}
const team = (title: string, guidance: string, whatsappText: string, caution?: string): DFLHelpAnswer =>
  ({ topic: "human", title, guidance, action: "human", actionLabel: "Falar com a equipe", whatsappText, ...(caution ? { caution } : {}) });
const orders = (title: string, guidance: string, whatsappText?: string, caution?: string): DFLHelpAnswer =>
  ({ topic: "order", title, guidance, action: "orders", actionLabel: "Abrir Meus Pedidos", ...(whatsappText ? { whatsappText } : {}), ...(caution ? { caution } : {}) });

const ANSWERS: Record<BaoServiceKind, DFLHelpAnswer> = {
  pix_done: orders("Vamos conferir seu Pix", "Veja em Meus Pedidos se o pagamento já foi confirmado. Se ainda não, mande o comprovante para a equipe.", "Olá! Já fiz o Pix do meu pedido e quero enviar o comprovante.", "Não faça outro Pix. Pedido recebido ainda não quer dizer pagamento confirmado."),
  voucher: team("Vale-refeição", `${PAYMENT_LINE} Ainda não tenho a informação sobre vale-refeição ou alimentação: confirme com a equipe antes de pedir.`, "Olá! Vocês aceitam vale-refeição ou vale-alimentação?"),
  card_brand: team("Bandeiras de cartão", `${PAYMENT_LINE} A lista de bandeiras aceitas não está publicada aqui, então confirme a sua com a equipe.`, "Olá! Quero confirmar se vocês aceitam a bandeira do meu cartão."),
  no_card: team("Sem o cartão na mão", "Você pode pagar com Pix ou dinheiro. Se quiser pagar por aproximação com o celular, confirme antes com a equipe.", "Olá! Quero confirmar se posso pagar por aproximação na entrega."),
  payment: { topic: "payment", title: "Formas de pagamento", guidance: `${PAYMENT_LINE} Você escolhe na hora de finalizar.`, action: "cart", actionLabel: "Ver sacola" },
  charge_issue: team("Vamos resolver essa cobrança", "Fale com a equipe e, se puder, mande o comprovante e o número do pedido. Quem confere a cobrança e decide sobre devolução é a loja.", "Olá! Tenho um problema com a cobrança do meu pedido."),
  no_messages: orders("As mensagens não chegaram?", "Seu pedido continua em Meus Pedidos, mesmo sem mensagem. Confira se o número do seu cadastro está certo; se precisar, chame a equipe.", "Olá! Não estou recebendo as mensagens sobre o meu pedido."),
  complaint: team("Poxa, sinto muito por isso", "Conta pra equipe o que aconteceu, com o número do pedido e, se tiver, uma foto. Assim eles conferem e respondem você.", "Olá! Quero relatar um problema com o meu pedido."),
  feedback: team("Que bão saber disso!", "Manda para a equipe pelo WhatsApp: é por lá que o seu recado chega até quem prepara.", "Olá! Quero deixar um recado sobre o meu pedido."),
  delivery_time: orders("Tempo de entrega", "Não tenho um horário confirmado para te passar antes do pedido. Depois de pedir, acompanhe o andamento em Meus Pedidos."),
  cash_change: { topic: "checkout", title: "Troco", guidance: "Ao finalizar, escolha dinheiro e informe para quanto precisa de troco.", action: "cart", actionLabel: "Ver sacola" },
  pay_on_delivery: { topic: "payment", title: "Pagar na entrega", guidance: "Na entrega dá pra pagar em dinheiro ou cartão. Pix também vale; você escolhe ao finalizar.", action: "cart", actionLabel: "Ver sacola" },
  cancel: orders("Sobre cancelar", "Abra o pedido em Meus Pedidos. Quando o cancelamento ainda é possível, o botão aparece ali; se não aparecer, fale com a equipe.", "Olá! Preciso cancelar um pedido."),
  reschedule: orders("Reagendar", "Abra o pedido agendado em Meus Pedidos e toque em Reagendar para escolher o novo dia e horário. Se o botão não aparecer, fale com a equipe.", "Olá! Preciso reagendar um pedido."),
  change_order: orders("Mudar um pedido", "Antes de confirmar, é só voltar e ajustar na sacola. Se o pedido já foi enviado, avise a equipe o quanto antes: eles dizem se ainda dá tempo.", "Olá! Preciso corrigir um pedido que já enviei.", "Não faça um segundo pedido só para corrigir o primeiro."),
  delivery_issue: orders("Vamos ver sua entrega", "Veja a situação em Meus Pedidos e fale com a equipe: passe o endereço com um ponto de referência. Nova tentativa só vale depois que a loja confirmar.", "Olá! Preciso de ajuda com a entrega do meu pedido."),
  drink_swap: team("Trocar a bebida", "A bebida que vem no combo é fixa na loja on-line. Dá para montar os lanches e escolher a bebida à parte (me diga quantos lanches e qual bebida) ou confirmar a troca com a equipe antes de pedir. Retiradas, como sem cebola, você marca em Personalizar.", "Olá! Quero saber se dá para trocar a bebida de um combo."),
  swap: team("Trocar ingrediente", "Ao personalizar o lanche dá pra tirar o que o cardápio libera e colocar adicionais, com o preço à vista. Para trocar um ingrediente por outro, confirme com a equipe antes de pedir.", "Olá! Quero saber se dá para trocar um ingrediente."),
  arrangement: { topic: "address", title: "Combinado para a entrega", guidance: "Dá para pedir: ao finalizar uma entrega, abra “Combinado para a entrega” e escolha onde deixar ou o horário de preferência. O horário é um pedido seu, a loja não confirma.", action: "cart", actionLabel: "Ver sacola" },
  delivery_fee: { topic: "address", title: "Taxa de entrega", guidance: "A taxa depende do bairro. Informe o endereço ao finalizar e o valor aparece antes de você confirmar.", action: "cart", actionLabel: "Ver sacola" },
  half_portion: team("Meia porção", "O cardápio vende a porção inteira: não tenho meia porção nem meio a meio publicados. A equipe confirma se dá para fazer.", "Olá! Vocês fazem meia porção ou meio a meio?"),
  catering: team("Encomendas e eventos", "Não tenho informação publicada sobre encomendas. A equipe diz se dá para atender e como combinar.", "Olá! Quero saber sobre encomenda para um evento."),
  address: team("Onde estamos", "O endereço da loja aparece no rodapé do site.", "Olá! Qual é o endereço da loja?"),
  contact: team("Fale com a loja", "O atendimento é pelo WhatsApp, no botão abaixo.", "Olá! Quero falar com a loja."),
  how_it_works: { topic: "checkout", title: "Funciona assim", guidance: "Escolha no cardápio, confira a sacola, informe entrega ou retirada, escolha como pagar e confirme uma vez.", action: "tour", actionLabel: "Ver passo a passo" },
};

/** Resposta a partir do cadastro vigente; null quando o cadastro não tem nada sobre o assunto. */
function fromFacts(text: string, kind: BaoServiceKind | null, facts: PaymentFacts): DFLHelpAnswer | null {
  if (kind === "delivery_time") return facts.deliveryTime ? orders("Tempo de entrega", `${facts.deliveryTime.replace(/[.!?]*$/, ".")} Depois de pedir, acompanhe o andamento em Meus Pedidos.`) : null;
  // Problema, cancelamento ou outro assunto vem antes de citar uma forma de pagamento.
  if (kind && !["voucher", "card_brand", "no_card", "payment"].includes(kind)) return null;
  const named = mentionedFacts(facts, text), both = cardAndVoucher(text);
  const categories = both ? ["brand", "voucher"] as const : kind === "voucher" ? ["voucher"] as const : kind === "card_brand" ? ["brand"] as const : kind === "payment" ? ["brand", "voucher", "modality"] as const : [];
  const lines = [...named.map(factSentence)];
  for (const category of categories) {
    if (named.some((fact) => fact.category === category)) continue;
    const summary = categorySentence(facts, category);
    if (summary) lines.push(summary);
    else if (kind !== "payment") lines.push(category === "brand" ? "Ainda não tenho a lista de bandeiras." : "Ainda não tenho a informação sobre vale.");
  }
  // Perguntou por uma bandeira ou vale que não está cadastrado: não é o mesmo que recusar.
  if (!named.length && (kind === "card_brand" || kind === "voucher") && /\b(visa|master|mastercard|elo|hipercard|amex|sodexo|ticket|alelo|pluxee|vr|va)\b/.test(plain(text)) && lines.length && categorySentence(facts, kind === "voucher" ? "voucher" : "brand"))
    lines.unshift("Sobre essa que você falou, não tenho informação.");
  if (!named.length && !categories.some((category) => categorySentence(facts, category))) return null;
  // Recusado não encerra a conversa: diz o que de fato resolve.
  const resolved = named.length > 0 && named.every((fact) => fact.status === "refused") && kind !== "payment";
  if (resolved) lines.push(paymentLine(facts));
  // Recusa já respondida com a alternativa: não precisa chamar a equipe.
  return { ...(resolved ? { topic: "payment", action: "none", actionLabel: "" } as const : kind === "payment" ? { topic: "payment", action: "cart", actionLabel: "Ver sacola" } as const : { topic: "human", action: "human", actionLabel: "Falar com a equipe", whatsappText: "Olá! Quero confirmar uma forma de pagamento." } as const),
    title: kind === "voucher" ? "Vale-refeição" : kind === "card_brand" && !both ? "Bandeiras de cartão" : "Formas de pagamento", guidance: `${kind === "payment" ? `${paymentLine(facts)} ` : ""}${lines.join(" ")}` };
}

/** `facts`: cadastro vigente; null = não foi possível conferir agora. */
export function resolveBaoService(text: string, store?: { address: string; reference?: string; pickupOnly?: boolean; platforms?: readonly { name: string; url: string; label?: string }[] }, facts?: PaymentFacts | null): DFLHelpAnswer | null {
  if (store?.pickupOnly && asksHomeDelivery(text)) return homeDelivery(store.platforms ?? []);
  const direct = resolveService(text, store, facts);
  // "Vocês aceitam Pix?" começa pela resposta: sim, e como.
  const asked = /\b(?:aceit\w+|(?:pode|posso|da pra|da para) pagar (?:com|no|em)|\btem)\s+(?:o )?(pix|dinheiro|cartao)\b/.exec(plain(text))?.[1];
  const raw = asked && direct?.title === "Formas de pagamento" && plain(direct.guidance).includes(asked)
    ? { ...direct, title: "Aceitamos, sim!", methods: (["pix", "card", "cash"] as const).filter((method) => plain(direct.guidance).includes(method === "card" ? "cartao" : method === "cash" ? "dinheiro" : "pix")) } : direct;
  // Sem motoboy próprio nada se paga "na entrega" pelo Site.
  const answer = raw && store?.pickupOnly ? { ...raw, guidance: raw.guidance.split("na entrega").join("na retirada") } : raw;
  if (!answer) return answer;
  const found = classifyBaoService(text);
  if (store?.pickupOnly && found === "pay_on_delivery") return { ...answer, title: "Só retirada por enquanto", guidance: PICKUP_ONLY };
  if (!facts) {
    if (found === "cash_change") return { ...answer, guidance: "Se pagar em dinheiro estiver disponível ao finalizar, informe para quanto precisa de troco." };
    if (found === "no_card" || found === "pay_on_delivery") return { ...answer, guidance: `${UNCONFIRMED_PAYMENT} Em caso de dúvida, fale com a equipe.` };
    return { ...answer, guidance: answer.guidance.split(PAYMENT_LINE).join(UNCONFIRMED_PAYMENT) };
  }
  if (!facts.disabledMethods.length) return answer;
  // Meio desligado pelo administrador não é repetido por nenhuma resposta escrita de antemão.
  const kind = classifyBaoService(text), off = (method: "pix" | "cartao" | "dinheiro") => facts.disabledMethods.includes(method);
  if (kind === "cash_change" && off("dinheiro")) return { ...answer, guidance: `Hoje o pedido pelo Site não aceita dinheiro. ${paymentLine(facts)}` };
  if (kind === "no_card" || kind === "pay_on_delivery") return { ...answer, guidance: `${paymentLine(facts)} Você escolhe na hora de finalizar.` };
  return { ...answer, guidance: answer.guidance.split(PAYMENT_LINE).join(paymentLine(facts)) };
}

function resolveService(text: string, store?: { address: string; reference?: string }, facts?: PaymentFacts | null): DFLHelpAnswer | null {
  const found = classifyBaoService(text);
  if (facts) {
    const answer = fromFacts(text, cardAndVoucher(text) ? "card_brand" : found, facts);
    if (answer) return answer;
  } else if (facts === null && (found === "voucher" || found === "card_brand" || cardAndVoucher(text))) {
    return team("Formas de pagamento", `${PAYMENT_LINE} Não consegui conferir os detalhes agora: confirme com a equipe antes de pedir.`, "Olá! Quero confirmar uma forma de pagamento.");
  }
  if (cardAndVoucher(text)) return team("Cartão e vale", `${PAYMENT_LINE} Não tenho publicada a lista de bandeiras nem a informação sobre vale-refeição ou alimentação: confirme as duas com a equipe antes de pedir.`, "Olá! Quero confirmar a bandeira do meu cartão e se aceitam vale-refeição ou alimentação.");
  const kind = classifyBaoService(text);
  // O endereço é o cadastrado no Admin; sem ele, o Bão não repete um valor antigo.
  if (kind === "address" && store?.address) return { ...ANSWERS.address, guidance: `${store.address}.${store.reference ? ` Referência: ${store.reference}.` : ""} A retirada é no balcão.` };
  return kind ? ANSWERS[kind] : null;
}

/** Assuntos em que o cadastro oficial responde e um texto ensinado à mão não pode passar na frente. */
export function baoOfficialFirst(text: string, has: { address: boolean; deliveryTime: boolean }): boolean {
  const kind = classifyBaoService(text);
  if (!kind) return false;
  if (kind === "address") return has.address;
  if (kind === "delivery_time") return has.deliveryTime;
  return ["voucher", "card_brand", "no_card", "payment", "delivery_fee", "cash_change", "pay_on_delivery"].includes(kind);
}

/** Fidelidade lida do cadastro vigente (`RecompensasConfig/loyalty`). `rule`: null = não foi possível conferir. */
export function resolveBaoLoyalty(text: string, rule: RewardsConfig | null): DFLHelpAnswer | null {
  if (!/\b(fidelidade|pontos|pontuacao|recompensa|cartao fidelidade|programa de beneficios|ganho (um )?(brinde|desconto) (a cada|depois))\b/.test(plain(text))) return null;
  const base = { topic: "payment", action: "none", actionLabel: "" } as const;
  if (!rule) return { ...base, title: "Fidelidade", guidance: "Não consegui conferir o programa agora. Ele aparece na aba Fidelidade quando está disponível." };
  if (!rule.active) return { ...base, title: "Fidelidade", guidance: "No momento não há programa de fidelidade ativo." };
  const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const benefit = rule.discountType === "percent" ? `${rule.discountValue}% de desconto` : `${money(rule.discountValue)} de desconto`;
  return { ...base, title: rule.title, guidance: `A cada ${rule.everyOrders} pedidos finalizados na sua conta, você ganha ${benefit}${rule.minOrder > 0 ? ` em pedidos a partir de ${money(rule.minOrder)}` : ""}, válido por ${rule.expiresDays} dias.` };
}

/** Última saída honesta: nada do que foi dito é do cardápio nem de um assunto conhecido. */
export function baoUnknownAnswer(subject: string | null): DFLHelpAnswer {
  const guidance = "Posso procurar no cardápio por nome, ingrediente, preço ou quantidade de pessoas, e ajudar com pedido, entrega e pagamento. Para outros assuntos, a equipe responde.";
  return subject
    ? team(`Uai, não achei “${subject}” no cardápio`, guidance, "Olá! Tenho uma dúvida sobre o cardápio.")
    : team("Não entendi direito", guidance, "Olá! Tenho uma dúvida.");
}
