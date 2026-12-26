/** R251 — Orientações determinísticas, sem coleta de dados, sem IA remota e sem criar pedidos. */
export type DFLHelpTopic = "order" | "checkout" | "address" | "payment" | "human" | "catalog";
export type DFLHelpAction = "orders" | "cart" | "tour" | "human" | "catalog" | "none";
export type DFLHelpAnswer = {
  /** Escrita pelo administrador em Conhecimento do Bão. */
  taught?: boolean;
  /** Formas de pagamento aceitas, para mostrar com ícone. */
  methods?: ("pix" | "card" | "cash")[];
  /** Ações diretas: abrir canal ou mapa, copiar uma informação, e um segundo caminho. */
  links?: { label: string; href: string }[];
  copy?: { label: string; value: string };
  also?: "orders" | "cart";
  alsoLabel?: string;
  /** Canais oficiais como cartões tocáveis. */
  cards?: { label: string; hint: string; href: string; kind: string }[];
  /** Pergunta composta: um assunto por bloco. */
  sections?: { title: string; text: string }[];
  box?: { title: string; text: string };
  after?: string;
  /** A própria frase abre a resposta, sem título visível. */
  quietTitle?: boolean;
  topic: DFLHelpTopic;
  title: string;
  guidance: string;
  action: DFLHelpAction;
  actionLabel: string;
  caution?: string;
  /** Mensagem já preenchida ao chamar a equipe; sem ela vale a mensagem padrão. */
  whatsappText?: string;
};

const clean = (raw: string) => String(raw ?? "").slice(0, 240)
  .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function classifyDFLHelp(query: string): DFLHelpTopic {
  const text = clean(query);
  if (/(meus pedidos|cade meu pedido|onde (?:esta|ta) meu pedido|acompanhar|rastrear|status do pedido|pedido (sumiu|atrasad[oa]?|demorand[oa]?|nao chegou|chegou|confirmad[oa]?|duplicad[oa]?|foi)|nao recebi|ja pedi|ja fiz|deu certo o pedido)/.test(text)) return "order";
  if (/(whatsapp|atendente|atendimento|humano|falar com|suporte|equipe)/.test(text)) return "human";
  if (/\b(cep|bairro|endereco|rua|numero da casa|localizacao|taxa de entrega|frete|retirada|entregar)\b/.test(text)) return "address";
  if (/\b(pix|pagamento|pagar|cartao|troco|cupom|desconto|comprovante|valor final)\b/.test(text)) return "payment";
  if (/(nao consegui|nao consigo|nao conclui|nao finaliz|travou|travando|erro ao finalizar|nao deu certo|finalizar|checkout|como pedir|fazer pedido|como comprar)/.test(text)) return "checkout";
  return "catalog";
}

const answers: Record<DFLHelpTopic, DFLHelpAnswer> = {
  order: {
    topic: "order", title: "Vamos conferir seu pedido", action: "orders", actionLabel: "Abrir Meus Pedidos",
    guidance: "Consulte Meus Pedidos para verificar se a loja recebeu sua compra e acompanhar as atualizações disponíveis.",
    caution: "Se você já tocou em Confirmar e a resposta demorou, não faça outro pedido antes de verificar o resultado.",
  },
  checkout: {
    topic: "checkout", title: "Vamos finalizar com segurança", action: "tour", actionLabel: "Ver passo a passo",
    guidance: "Escolha seu lanche, confira a sacola, informe entrega ou retirada e revise os valores e a forma de pagamento antes de confirmar uma vez.",
    caution: "Se a confirmação travou ou ficou incerta, consulte Meus Pedidos antes de repetir ou usar o WhatsApp.",
  },
  address: {
    topic: "address", title: "Ajuda com entrega ou endereço", action: "cart", actionLabel: "Ir para a sacola",
    guidance: "No checkout, escolha entrega ou retirada. Para entrega, confira o bairro completo, a rua e o número. O CEP é opcional.",
  },
  payment: {
    topic: "payment", title: "Ajuda com pagamento e descontos", action: "cart", actionLabel: "Ver sacola",
    guidance: "Na revisão final, confira taxa, desconto, total e método de pagamento. O cupom precisa ser validado antes da confirmação.",
    caution: "Não considere um Pix pago ou um cupom aprovado até a confirmação correspondente.",
  },
  human: {
    topic: "human", title: "A equipe pode ajudar você", action: "human", actionLabel: "Conversar pelo WhatsApp",
    guidance: "Você pode pedir ajuda à equipe. Abrir a conversa não envia a sacola nem registra um novo pedido.",
  },
  catalog: {
    topic: "catalog", title: "Vamos encontrar seu lanche", action: "catalog", actionLabel: "Explorar sugestões abaixo",
    guidance: "Você pode pesquisar ingredientes, escolher quantas pessoas vão comer e informar um orçamento. As sugestões usam os itens disponíveis do cardápio.",
    caution: "Em restrições alimentares, confirme a composição do produto com a equipe antes de pedir.",
  },
};

export function getDFLHelpAnswer(query: string): DFLHelpAnswer { return answers[classifyDFLHelp(query)]; }

/** One input: support is selected only by explicit service intent, not generic product words. */
export function resolveDFLAssistHelp(query:string):DFLHelpAnswer|null{
 const text=clean(query);
 if(!text)return null;
 // Purchase uncertainty always wins over generic troubleshooting or commercial terms.
 if(/\b(?:ja (?:paguei|confirmei|enviei|pedi)|pix (?:pago|feito|enviado)|pedido (?:nao confirmou|nao apareceu|nao foi confirmado)|confirmei (?:e|mas)|cobrou (?:duas vezes|duplicado))\b/.test(text))return answers.order;
 if(/\bcomo\b.*\b(?:personaliz\w*|tir(?:o|ar) (?:um )?ingrediente|adicion(?:o|ar) (?:um )?(?:ingrediente|adicional))\b/.test(text))return{topic:"catalog",title:"Para personalizar",action:"none",actionLabel:"",guidance:"Toque no lanche, tire o que não quer, escolha os adicionais e, se precisar, deixe um recado. Depois é só colocar na sacola."};
 if(/\b(?:aceita(?:m)? (?:pix|cartao|dinheiro)|(?:como|posso|pode) pagar|cupom (?:nao funciona|invalido)|como usar (?:o |um )?cupom|formas? de pagamento|preciso de troco)\b/.test(text))return answers.payment;
 if(/\b(?:quanto (?:custa|fica) (?:a |o )?(?:entrega|frete)|entrega (?:no|na|em) bairro|(?:como|posso) retirar|qual (?:o|a) (?:endereco|cep))\b/.test(text))return answers.address;
 if(/(?:\b(?:meus pedidos|meu pedido|pedido (?:sumiu|atrasado|nao chegou|duplicado)|rastrear|acompanhar pedido|status do pedido|ja pedi|ja fiz o pedido|nao recebi|nao consigo|nao consegui|travou|erro ao|como (?:finalizar|pedir|comprar|pagar)|falar com|atendente|suporte|qual (?:o|a) (?:frete|taxa de entrega))\b)/.test(text)){
  const answer=getDFLHelpAnswer(query);
  return answer.topic==="catalog"?answers.checkout:answer;
 }
 return null;
}
export function shouldOpenAssistGuide(mode:unknown){return mode==="guide";}
