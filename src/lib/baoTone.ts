/** Voz configurável do Bão (prancha ER22): muda só o jeito de dizer. Nenhuma frase daqui carrega preço, horário,
 * pagamento ou promessa; os fatos continuam vindo de quem responde. A primeira frase de "natural" é a redação padrão. */
export type BaoTone = "formal" | "natural" | "descontraido";
export type BaoVoiceStyle = { tone: BaoTone; vary: boolean };
export const DEFAULT_BAO_VOICE: BaoVoiceStyle = { tone: "natural", vary: true };
export const BAO_TONES: ReadonlyArray<readonly [BaoTone, string]> = [["formal", "Formal"], ["natural", "Natural"], ["descontraido", "Descontraído"]];

export function normalizeBaoVoiceStyle(raw: unknown): BaoVoiceStyle {
  const source = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
  return { tone: BAO_TONES.some(([tone]) => tone === source.tone) ? source.tone as BaoTone : "natural", vary: source.vary !== false };
}
export const isDefaultBaoVoice = (style: BaoVoiceStyle) => style.tone === DEFAULT_BAO_VOICE.tone && style.vary === DEFAULT_BAO_VOICE.vary;

export type BaoPhrase = "found" | "foundGroup" | "empty" | "received" | "preparing" | "readyPickup" | "readyDelivery" | "onTheWay";
const PHRASES: Record<BaoPhrase, Record<BaoTone, readonly string[]>> = {
  found: { formal: ["Selecionei uma opção para você.", "Encontrei uma opção adequada para você."], natural: ["Separei uma opção pra você!", "Olha o que separei pra você!"], descontraido: ["Achei um trem bão pra você!", "Espia só o que separei!"] },
  foundGroup: { formal: ["Selecionei uma opção para vocês.", "Encontrei uma opção adequada para vocês."], natural: ["Separei uma opção pra vocês!", "Olha o que separei pra vocês!"], descontraido: ["Achei um trem bão pra turma!", "Espia só o que separei pra vocês!"] },
  empty: { formal: ["Não encontrei uma opção com esse pedido.", "Não há opção que atenda a esse pedido."], natural: ["Uai, não achei opção com esse pedido.", "Uai, com esse pedido não encontrei opção."], descontraido: ["Uai, desse jeito não saiu nada.", "Vixe, com esse pedido não achei nada."] },
  received: { formal: ["Seu pedido foi recebido e aguarda a confirmação da equipe.", "Registramos seu pedido; a equipe ainda irá confirmá-lo."], natural: ["Recebemos seu pedido e ele aguarda confirmação da equipe.", "Seu pedido chegou pra gente e a equipe ainda vai confirmar."], descontraido: ["Seu pedido chegou aqui! Falta a equipe confirmar.", "Recebemos, uai! Agora é a equipe confirmar."] },
  preparing: { formal: ["Seu pedido está em preparação.", "A cozinha está preparando o seu pedido."], natural: ["A cozinha já está preparando seu pedido.", "Seu pedido já está sendo preparado!"], descontraido: ["Seu pedido já tá no preparo!", "A cozinha já tá caprichando no seu pedido!"] },
  readyPickup: { formal: ["Seu pedido está pronto para retirada no balcão.", "O seu pedido já pode ser retirado no balcão."], natural: ["Seu pedido está pronto no balcão.", "Prontinho: seu pedido está no balcão."], descontraido: ["Tá pronto no balcão, pode vir!", "Prontim! Tá no balcão esperando você."] },
  readyDelivery: { formal: ["Seu pedido está pronto e aguarda despacho.", "O pedido foi finalizado na cozinha e aguarda a saída."], natural: ["Seu pedido está pronto e aguarda despacho.", "Seu pedido ficou pronto, falta sair pra entrega."], descontraido: ["Ficou pronto! Falta só sair.", "Prontim! Agora é esperar ele sair."] },
  onTheWay: { formal: ["O pedido saiu para o endereço informado.", "Seu pedido está a caminho do endereço informado."], natural: ["O pedido está a caminho do endereço informado.", "Seu pedido saiu pro endereço informado!"], descontraido: ["Já saiu, tá indo pro seu endereço!", "Pegou estrada rumo ao seu endereço!"] },
};

/** `seed` é o número da resposta: escolha estável entre renderizações, sem sorteio. */
export function baoPhrase(key: BaoPhrase, style: BaoVoiceStyle = DEFAULT_BAO_VOICE, seed = 0) {
  const list = PHRASES[key][style.tone];
  return list[style.vary ? Math.abs(Math.trunc(seed)) % list.length : 0];
}
export function baoStatusKey(status: string, pickup: boolean): BaoPhrase | null {
  if (status === "Pendente") return "received";
  if (status === "Em Produção") return "preparing";
  if (status === "Pronto") return pickup ? "readyPickup" : "readyDelivery";
  return status === "Saiu para Entrega" && !pickup ? "onTheWay" : null;
}

/** ER22 em todas as famílias de resposta: o tom muda a moldura (abertura curta e tratamento), nunca o fato.
 * "Natural" é a redação escrita. Aviso crítico (pagamento, falha, indisponibilidade, alergia) não passa por aqui. */
export type BaoFamily = "options" | "answer" | "price" | "compare" | "delivery" | "help" | "coupon" | "clarify";
const OPENERS: Record<BaoFamily, Record<Exclude<BaoTone, "natural">, readonly string[]>> = {
  options: { formal: ["Consultei o cardápio.", "Estas são as opções."], descontraido: ["Espia só!", "Olha esse trem!"] },
  answer: { formal: ["Conferi no cardápio.", "Segue a informação."], descontraido: ["Ó só!", "Conferi aqui!"] },
  price: { formal: ["Segue o valor.", "Fiz a conta."], descontraido: ["Olha a conta!", "Fiz a continha!"] },
  compare: { formal: ["Comparando os dois.", "Segue a comparação."], descontraido: ["Bora comparar!", "Dá uma olhada nos dois!"] },
  delivery: { formal: ["Sobre a entrega.", "Quanto à entrega."], descontraido: ["Da entrega é o seguinte!", "Bora ver a entrega!"] },
  help: { formal: ["Posso informar o seguinte.", "Segue a orientação."], descontraido: ["Deixa comigo!", "Ó só!"] },
  coupon: { formal: ["Sobre os descontos.", "Conferi os cupons."], descontraido: ["Olha o desconto aí!", "Bora ver o cupom!"] },
  clarify: { formal: ["Para continuar, preciso de um detalhe.", "Só mais um detalhe, por gentileza."], descontraido: ["Me conta mais!", "Só falta um trem!"] },
};
export function baoOpener(family: BaoFamily, style: BaoVoiceStyle = DEFAULT_BAO_VOICE, seed = 0) {
  if (style.tone === "natural") return "";
  const list = OPENERS[family][style.tone];
  return list[style.vary ? Math.abs(Math.trunc(seed)) % list.length : 0];
}
/** Frase do Bão no tom escolhido. No formal, o coloquial da redação vira tratamento formal; números e nomes ficam. */
export function baoFrame(family: BaoFamily, text: string, style: BaoVoiceStyle = DEFAULT_BAO_VOICE, seed = 0) {
  if (style.tone === "natural" || !text) return text;
  const body = style.tone === "formal" ? text.replace(/^Dá sim! /, "Sim. ").replace(/\bpra\b/g, "para").replace(/\bPra\b/g, "Para") : text;
  return `${baoOpener(family, style, seed)} ${body}`;
}
/** Cumprimento e agradecimento no tom escolhido. */
export function baoSmallTalk(kind: "hello" | "thanks", style: BaoVoiceStyle = DEFAULT_BAO_VOICE): readonly [string, string] {
  const ask = "Me diga quantas pessoas vão comer, quanto quer gastar ou um ingrediente.";
  if (kind === "thanks") return style.tone === "formal" ? ["De nada.", "Permaneço à disposição."] : style.tone === "descontraido" ? ["Nada, uai!", "Precisando, é só gritar."] : ["Por nada!", "Precisando, é só chamar."];
  return style.tone === "formal" ? ["Olá! É um prazer receber você.", ask] : style.tone === "descontraido" ? ["Ô, chega mais!", ask] : ["Oi! Que bão ter você por aqui.", ask];
}
