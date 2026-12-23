/** Bão — atendimento: reconhece pedidos de ajuda e de pós-venda ANTES de tratá-los como busca no cardápio.
 * Módulo puro e determinístico. Responde só com o que o Site sabe (formas de pagamento do checkout, telas que existem) e,
 * quando a informação não está publicada, diz isso e leva à equipe. Nunca promete estorno, prazo, bandeira ou benefício,
 * e nunca registra pedido, reclamação ou alteração por conta própria. */
import type { DFLHelpAnswer } from "@/lib/dflAssistGuidance";

const plain = (text: string) => String(text ?? "").slice(0, 160).normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export type BaoServiceKind =
  | "pix_done" | "voucher" | "card_brand" | "no_card" | "payment" | "charge_issue" | "no_messages" | "complaint"
  | "feedback" | "cancel" | "change_order" | "delivery_issue" | "delivery_fee" | "delivery_time" | "cash_change" | "pay_on_delivery" | "catering" | "how_it_works" | "address" | "contact";

/** A ordem importa: o problema do cliente vem antes da pergunta comercial. */
const RULES: readonly [BaoServiceKind, RegExp][] = [
  ["charge_issue", /\b(cobrou|cobraram|cobranca|cobrado|cobrada)\b.*\b(errad\w*|duas vezes|dobro|duplicad\w*|a mais)\b|\bcobranca (errada|indevida|duplicada)\b|\b(estorno|reembolso|meu dinheiro de volta)\b/],
  ["pix_done", /\b(ja )?(fiz|paguei|enviei|mandei|transferi)\b.{0,20}\bpix\b|\bpix (ja )?(feito|enviado|pago)\b|\bja paguei\b|\bmandei o comprovante\b/],
  ["no_messages", /\b(nao|nunca)\b.{0,25}\b(receb\w*|chega\w*|chegou)\b.{0,20}\b(mensage\w*|notificac\w*|aviso\w*|whats\w*|zap)\b|\b(sem|nao tive) (retorno|resposta)\b/],
  ["cancel", /\b(cancelar|cancela|cancelamento|desistir|desisti)\b/],
  ["delivery_issue", /\b(entregador|motoboy|motoqueiro)\b.{0,40}\b(nao|errou|perdid\w*)\b|\b(nao (me )?(achou|encontrou|entregaram|recebi a entrega))\b|\b(entregar|tentar) (de novo|novamente|outra vez)\b|\b(nova tentativa|reentrega|voltou pra loja|voltou para a loja)\b|\bpedido (nao chegou|atrasad\w*|demorando)\b/],
  ["change_order", /\b(mudar|trocar|alterar|corrigir|errei)\b.{0,30}\b(endereco|pedido|pagamento|troco|numero)\b|\b(endereco|numero) errado\b|\besqueci de (pedir|colocar|tirar)\b/],
  ["complaint", /\b(reclamacao|reclamar|reclamo|pessim\w*|horrivel|decepcionad\w*)\b|\b(veio|chegou|estava|esta)\b.{0,20}\b(fri[oa]|errad\w*|faltando|queimad\w*|cru|crua|amassad\w*|revirad\w*|estragad\w*)\b|\b(faltou|faltando)\b|\bnao gostei\b/],
  ["feedback", /\b(sugiro|sugestao para (voces|a loja)|minha sugestao|podiam|poderiam|voces deveriam)\b|\b(adorei|amei|parabens|muito bom|otimo atendimento|excelente|elogi\w*)\b/],
  ["voucher", /\b(vale|vr|va)\b.{0,12}\b(refeicao|alimentacao)\b|\b(vale refeicao|vale alimentacao|sodexo|ticket|alelo|pluxee|visa vale|ben visa)\b/],
  ["no_card", /\b(nao tenho|sem|esqueci|perdi)\b.{0,15}\b(o )?(cartao( fisico)?)\b|\baproximacao\b|\b(apple|google|samsung) ?pay\b|\bcartao (virtual|no celular|pelo celular)\b|\bnfc\b/],
  ["card_brand", /\b(visa|master|mastercard|elo|hipercard|amex|american express)\b|\bbandeiras?\b/],
  ["payment", /\b(formas? de pagamento|como (posso |eu )?pag\w+|aceita\w* (pix|cartao|dinheiro|debito|credito)|parcela\w*|debito|credito)\b/],
  ["delivery_fee", /\b(quanto (e|custa|fica|sai)|qual( e)?( o| a)?|tem|cobra\w*|valor d[ao]?)\b.{0,15}\b(entrega|frete|taxa de entrega)\b|\b(entregam|voces entregam|fazem entrega)\b/],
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
  change_order: orders("Mudar um pedido", "Antes de confirmar, é só voltar e ajustar na sacola. Se o pedido já foi enviado, avise a equipe o quanto antes: eles dizem se ainda dá tempo.", "Olá! Preciso corrigir um pedido que já enviei.", "Não faça um segundo pedido só para corrigir o primeiro."),
  delivery_issue: orders("Vamos ver sua entrega", "Veja a situação em Meus Pedidos e fale com a equipe: passe o endereço com um ponto de referência. Nova tentativa só vale depois que a loja confirmar.", "Olá! Preciso de ajuda com a entrega do meu pedido."),
  delivery_fee: { topic: "address", title: "Taxa de entrega", guidance: "A taxa depende do bairro. Informe o endereço ao finalizar e o valor aparece antes de você confirmar.", action: "cart", actionLabel: "Ver sacola" },
  catering: team("Encomendas e eventos", "Não tenho informação publicada sobre encomendas. A equipe diz se dá para atender e como combinar.", "Olá! Quero saber sobre encomenda para um evento."),
  address: team("Onde estamos", "O endereço da loja aparece no rodapé do site.", "Olá! Qual é o endereço da loja?"),
  contact: team("Fale com a loja", "O atendimento é pelo WhatsApp, no botão abaixo.", "Olá! Quero falar com a loja."),
  how_it_works: { topic: "checkout", title: "Funciona assim", guidance: "Escolha no cardápio, confira a sacola, informe entrega ou retirada, escolha como pagar e confirme uma vez.", action: "tour", actionLabel: "Ver passo a passo" },
};

export function resolveBaoService(text: string, store?: { address: string; reference?: string }): DFLHelpAnswer | null {
  if (cardAndVoucher(text)) return team("Cartão e vale", `${PAYMENT_LINE} Não tenho publicada a lista de bandeiras nem a informação sobre vale-refeição ou alimentação: confirme as duas com a equipe antes de pedir.`, "Olá! Quero confirmar a bandeira do meu cartão e se aceitam vale-refeição ou alimentação.");
  const kind = classifyBaoService(text);
  // O endereço é o cadastrado no Admin; sem ele, o Bão não repete um valor antigo.
  if (kind === "address" && store?.address) return { ...ANSWERS.address, guidance: `${store.address}.${store.reference ? ` Referência: ${store.reference}.` : ""} A retirada é no balcão.` };
  return kind ? ANSWERS[kind] : null;
}

/** Última saída honesta: nada do que foi dito é do cardápio nem de um assunto conhecido. */
export function baoUnknownAnswer(subject: string | null): DFLHelpAnswer {
  const guidance = "Posso procurar no cardápio por nome, ingrediente, preço ou quantidade de pessoas, e ajudar com pedido, entrega e pagamento. Para outros assuntos, a equipe responde.";
  return subject
    ? team(`Uai, não achei “${subject}” no cardápio`, guidance, "Olá! Tenho uma dúvida sobre o cardápio.")
    : team("Não entendi direito", guidance, "Olá! Tenho uma dúvida.");
}
