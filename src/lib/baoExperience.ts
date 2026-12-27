/** Bão — atendimento institucional, pagamento antecipado, perguntas compostas e passagem para a equipe.
 * Conhecimento permanente (como orientar) fica aqui; fatos vêm sempre dos cadastros recebidos por parâmetro. */
import type { DFLHelpAnswer } from "@/lib/dflAssistGuidance";
import { channelState, visibleChannels, type OfficialChannel } from "@/lib/officialChannels";
import { conceptSearch } from "@/lib/catalogSearch";
import { activeFacts, factSentence, type PaymentFacts } from "@/lib/paymentFacts";
import { storeAddressLine, storeMapsUrl, type StoreProfile } from "@/lib/storeProfile";
import type { Product } from "@/data/products";

const plain = (text: string) => String(text ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const SPEECH: Record<string, string> = { vc: "voce", vcs: "voces", ces: "voces", q: "que", oq: "o que", pq: "porque", hr: "hora", hrs: "horas", qto: "quanto", qnto: "quanto", tbm: "tambem", tb: "tambem", pgto: "pagamento", pag: "pagamento", msg: "mensagem", num: "nao", ta: "esta", to: "estou", cartaum: "cartao", enderco: "endereco", endereso: "endereco", instragam: "instagram", istagram: "instagram", watsapp: "whatsapp", whats: "whatsapp", zap: "whatsapp", zapzap: "whatsapp", ifod: "ifood", aifood: "ifood" };
/** Fala de balcão e de teclado: abreviações e trocas comuns viram a palavra que as regras conhecem. */
export const baoSpeech = (text: string) => plain(text).split(" ").map((word) => SPEECH[word] ?? word).join(" ");

export type BaoLink = { label: string; href: string };

const phoneFrom = (url: string | null) => {
  const digits = url?.match(/(?:wa\.me\/|phone=)(\d{10,15})/)?.[1]?.replace(/^55(?=\d{10,11}$)/, "");
  return digits && (digits.length === 10 || digits.length === 11) ? `(${digits.slice(0, 2)}) ${digits.slice(2, -4)}-${digits.slice(-4)}` : "";
};
const handleFrom = (url: string | null) => { const name = url?.match(/instagram\.com\/([A-Za-z0-9._]+)/)?.[1]; return name ? `@${name}` : ""; };
const answer = (title: string, guidance: string, extra: Partial<DFLHelpAnswer> = {}): DFLHelpAnswer => ({ topic: "human", title, guidance, action: "none", actionLabel: "", ...extra });
const NOT_VERIFIABLE = "Não consigo conferir daqui se está aberto lá agora.";

const SPOKEN: Record<string, RegExp> = { ifood: /\bifood\b/, "ifood-premium": /\bifood\b/, "food99-normal": /\b99( ?food)?\b(?! reais)/, "food99-premium": /\b99( ?food)?\b(?! reais)/, keeta: /\bkeeta\b/, instagram: /\b(instagram|insta)\b/ };
/** Nome atual do cadastro (inclusive o de um canal novo) e os jeitos conhecidos de falar. */
const mentions = (said: string, item: OfficialChannel) => {
  const name = plain(item.label.split(" · ")[0]);
  return Boolean(SPOKEN[item.id]?.test(said)) || (name.length > 2 && ` ${said} `.includes(` ${name} `)) || (name.includes(" ") && said.includes(name.replace(/ /g, "")));
};

/** Contatos, endereço, redes, plataformas e quem é a loja: informação concreta com ação para usar. */
export function resolveBaoInstitutional(text: string, profile: StoreProfile, channels: readonly OfficialChannel[]): DFLHelpAnswer | null {
  const said = baoSpeech(text);
  // Problema com o pedido vem antes de qualquer contato.
  if (/\b(nao (chegou|veio|recebi|respond\w*)|sem resposta|reclam\w*|cancel\w*|errad[oa]|faltou|meu pedido|cobr\w*|estorno)\b/.test(said)) return null;
  const channel = (id: string) => channels.find((item) => item.id === id);
  const usable = (item: OfficialChannel | undefined) => item && channelState(item) === "enabled" && item.url ? item : null;
  const paused = (item: OfficialChannel | undefined) => item && channelState(item) === "unavailable" ? `${item.label} está indisponível por enquanto${item.note ? ` (${item.note})` : ""}.` : "";

  // O nome cadastrado é conferido também no texto original: a troca de fala ("zap") não pode esconder um nome.
  const asked = channels.filter((item) => item.kind !== "own" && item.kind !== "assistant" && item.id !== "whatsapp" && (mentions(said, item) || mentions(plain(text), item)));
  if (/\bredes? socia\w+/.test(said)) asked.push(...channels.filter((item) => item.kind === "social" && !asked.includes(item)));
  const soloInstagram = asked.length === 1 && asked[0].id === "instagram";
  if (soloInstagram) {
    const item = usable(asked[0]);
    if (!item) return answer("Instagram", paused(asked[0]) || "O Instagram da loja não está publicado agora.");
    const handle = handleFrom(item.url);
    return answer("Instagram da loja", handle ? `É o ${handle}.` : "Abra pelo botão abaixo.", { links: [{ label: "Abrir Instagram", href: item.url! }], ...(handle ? { copy: { label: "Copiar usuário", value: handle } } : {}) });
  }
  if (asked.length) {
    const live = asked.filter((item) => channelState(item) !== "disabled");
    const names = (list: readonly OfficialChannel[]) => list.map((item) => item.label.split(" · ")[0]).filter((name, index, all) => all.indexOf(name) === index).join(" e ");
    const off = asked.filter((item) => channelState(item) === "disabled" && !live.some((other) => names([other]) === names([item])));
    const gone = off.length ? `Hoje não estamos ${off.length > 1 ? "nessas plataformas" : `no ${names(off)}`}.` : "";
    if (!live.length) return answer("Canais oficiais", `${gone || "Esse canal não está ativo agora."} O pedido pelo Site continua valendo.`, { quietTitle: true });
    const cards = [...live].sort((a, b) => Number(b.kind === "platform") - Number(a.kind === "platform")).flatMap((item) => usable(item) ? [{ label: item.label, hint: item.kind === "platform" ? "Consultar a loja na plataforma" : item.purpose.replace(/\.$/, ""), href: item.url!, kind: item.id === "instagram" ? "instagram" : item.kind }] : []);
    // Expediente só existe onde se faz pedido; rede social e avisos falam da própria finalidade.
    const reachable = live.filter((item) => usable(item)), orderApps = reachable.filter((item) => item.kind === "platform"), others = reachable.filter((item) => item.kind !== "platform");
    const purposes = others.map((item) => `${item.label}: ${item.purpose.replace(/\.$/, "").toLowerCase()}.`).join(" ");
    const lead = !cards.length ? "" : !others.length ? `Temos, sim! ${NOT_VERIFIABLE}`
      : !orderApps.length ? `Temos! ${purposes}`
      : `Temos, sim! Para pedir: ${names(orderApps)}. ${NOT_VERIFIABLE} ${purposes}`;
    return answer("Canais oficiais", [lead, ...live.map(paused), gone].filter(Boolean).join(" ") || "Ainda não tenho o link desse canal.", { quietTitle: true, cards });
  }
  const elsewhere = said.match(/\b(?:voces (?:estao|tao|vendem)|tem loja) (?:no|na|pelo|pela) (rappi|aiqfome|uber ?eats|delivery much|[a-z0-9]{3,20} ?(?:food|eats|delivery))\b/);
  if (elsewhere) return answer("Canais oficiais", `Não tenho ${elsewhere[1]} entre os canais oficiais da loja. O pedido pelo Site continua valendo.`, { quietTitle: true });
  if (/\b((telefone|numero|contato|whatsapp) (de voces|da loja|de contato|da lanchonete)|qual (e )?(o )?(numero|telefone|whatsapp)|(tem|passa|manda) (o )?(numero|telefone|whatsapp)|como (falo|entro em contato))\b/.test(said)) {
    const item = usable(channel("whatsapp"));
    if (!item) return answer("WhatsApp da loja", paused(channel("whatsapp")) || "O WhatsApp da loja não está publicado agora.");
    const phone = phoneFrom(item.url);
    return answer("WhatsApp da loja", phone ? `O número é ${phone}.` : "Abra pelo botão abaixo.", { links: [{ label: "Abrir WhatsApp", href: item.url! }], ...(phone ? { copy: { label: "Copiar número", value: phone } } : {}) });
  }
  if (/\b(onde (voces )?(ficam|fica|e|esta|estao)( a (loja|lanchonete))?$|onde (voces )?(ficam|fica|estao)|endereco (de voces|da loja|da lanchonete)|qual (e )?(o )?endereco|localizacao|como (chego|chegar)|fica (onde|em que)|\bcep da loja)\b/.test(said)) {
    const line = storeAddressLine(profile), cep = profile.cep ? ` CEP ${profile.cep}.` : "";
    return answer("Nossa localização", `${line}.${cep}${profile.reference ? ` Referência: ${profile.reference}.` : ""} A retirada é no balcão.`, { links: [{ label: "Abrir no mapa", href: storeMapsUrl(profile) }], copy: { label: "Copiar endereço", value: line } });
  }
  if (/\b(quem (sao voces|e a (da familia|loja|lanchonete))|sobre a (loja|empresa|lanchonete)|o que e (a )?da familia|nome da (loja|empresa|lanchonete))\b/.test(said))
    return answer(profile.name, profile.description ? profile.description : `Somos a ${profile.name}, em ${profile.city}/${profile.state}.`);
  return null;
}

/** Links dos canais para a resposta geral "quais canais vocês têm". */
export const channelLinks = (channels: readonly OfficialChannel[]): BaoLink[] =>
  visibleChannels([...channels]).flatMap((item) => item.url && channelState(item) === "enabled" ? [{ label: `Abrir ${item.label}`, href: item.url }] : []);

const PREPAY = /\b(pagar (antes|antecipad\w*|adiantad\w*)|pagamento antecipad\w*|adiantar (o )?pagamento|link (de|para|pra) (pagamento|pagar)|nao (vou )?(estar|estarei) (em casa|la|no local)|nao vou estar)\b/;
/** Pagar antes: só oferece o que existe hoje. Não cobra, não confirma e não altera pedido. */
export const isBaoPrepay = (text: string) => PREPAY.test(baoSpeech(text));

/** `order`: o único pedido aberto do próprio cliente, com a linha de pagamento que consta nele. */
export function resolveBaoPrepay(text: string, facts: PaymentFacts | null, order?: { code: string; payment: string } | null): DFLHelpAnswer | null {
  if (!isBaoPrepay(text)) return null;
  const whatsappText = "Olá! Quero pagar antes o meu pedido. Quais opções vocês têm?";
  const base = { action: "human" as const, actionLabel: "Combinar pagamento com a equipe", whatsappText, also: "orders" as const, alsoLabel: "Consultar meus pedidos", quietTitle: true };
  if (!facts) return answer("Pagar antes", "Não consegui conferir as formas de pagamento agora. Confirme com a equipe.", base);
  const link = activeFacts(facts).find((fact) => /\blink\b/.test(plain(fact.name)));
  const pix = !facts.disabledMethods.includes("pix");
  return answer("Pagar antes", [
    order ? `No seu pedido ${order.code}: ${order.payment}` : "",
    pix || link ? "Consegue, sim! Dá pra combinar a antecipação do pagamento." : "Pelo Site não dá pra pagar antes agora. A equipe diz se há outro jeito.",
  ].filter(Boolean).join(" "), { ...base,
    box: { title: "Pagamento antecipado", text: [pix ? "Por Pix: escolha Pix ao finalizar ou peça à equipe para trocar a forma do pedido." : "Hoje o pedido pelo Site não está recebendo Pix.", link ? factSentence(link) : "Não tenho confirmação de pagamento por link."].join(" ") },
    after: "Se o pedido já foi feito, não precisa fazer outro. Eu não altero o pedido: a equipe confirma." });
}

/** "Aceita vale e que horas abre?" são duas perguntas: cada uma recebe a sua resposta, num cartão só. */
export function composeBaoAnswers(text: string, one: (part: string) => DFLHelpAnswer | null): DFLHelpAnswer | null {
  const parts = String(text ?? "").split(/[?;]+|\.\s+|,?\s+e\s+(?=(?:que|qual|quais|voc|vcs|vc|tem|aceita|como|onde|quanto|posso|d[aá] pra)\b)|,\s*(?:e\s+)?(?=(?:que|qual|onde|quanto|como|tem|aceita)\b)/i)
    .map((part) => part.trim()).filter((part) => part.length > 3).slice(0, 3);
  if (parts.length < 2) return one(text);
  const answers = parts.map(one).filter((item): item is DFLHelpAnswer => Boolean(item));
  const unique = answers.filter((item, index) => answers.findIndex((other) => other.guidance === item.guidance) === index);
  if (unique.length < 2) return one(text);
  const links = unique.flatMap((item) => item.links ?? []).filter((link, index, all) => all.findIndex((other) => other.href === link.href) === index);
  // Dúvidas já respondidas não ganham atendimento humano de brinde; só quando algum assunto depende da equipe.
  const lead = unique.find((item) => item.action !== "none") ?? unique[0];
  return { ...lead, title: "Sobre o que você perguntou", quietTitle: true, guidance: unique.map((item) => `${item.title}: ${item.guidance}`).join("\n"),
    sections: unique.map((item) => ({ title: item.title, text: item.guidance })), cards: unique.flatMap((item) => item.cards ?? []), box: unique.find((item) => item.box)?.box, after: unique.find((item) => item.after)?.after,
    links, copy: unique.find((item) => item.copy)?.copy, caution: unique.find((item) => item.caution)?.caution };
}

/** A equipe recebe o que o cliente já contou; ele vê e edita antes de enviar. */
export function handoffText(base: string, question: string, orderCode?: string | null): string {
  const said = question.replace(/\s+/g, " ").trim().slice(0, 240);
  return [base, orderCode ? `Pedido ${orderCode}.` : "", said ? `Minha pergunta: “${said}”` : ""].filter(Boolean).join(" ");
}

/** Citou um item que está pausado: diz isso e oferece o que há do mesmo tipo. Não põe nada na sacola. */
export function resolveBaoPaused(text: string, products: readonly Product[]): DFLHelpAnswer | null {
  const said = ` ${baoSpeech(text)} `;
  const named = (item: Product) => said.includes(` ${baoSpeech(item.name)} `);
  const paused = products.find((item) => item.disponivel === false && named(item));
  if (!paused && !products.some(named)) {
    // Pedido pelo tipo ("tem hot dog?"): se tudo daquele tipo está pausado, diz isso em vez de "não entendi".
    // Dois itens na mesma frase ("x-tudo e coca") não são um "tipo": deixa a recomendação responder.
    const group = /\s(e|com|mais)\s/.test(said) ? null : conceptSearch([...products], text);
    if (group?.length && group.every((item) => item.disponivel === false)) {
      // Sempre pelo nome: "isso está indisponível" não diz ao cliente o que saiu.
      const hotdog = group.every((item) => item.category === "hotdogs" || item.category === "promocoes") && group.some((item) => item.category === "hotdogs");
      const names = group.slice(0, 3).map((item) => item.name);
      const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} e ${names[names.length - 1]}` : names[0];
      return { topic: "catalog", action: "catalog", actionLabel: "Explorar o cardápio",
        title: hotdog ? "Cachorro-quente está indisponível agora" : `${list} ${group.length > 1 ? "estão indisponíveis" : "está indisponível"} agora`,
        guidance: "Os outros lanches do cardápio seguem disponíveis." };
    }
  }
  if (!paused || products.some((item) => item.disponivel !== false && named(item) && item.name.length >= paused.name.length)) return null;
  const similar = products.filter((item) => item.disponivel !== false && item.category === paused.category)
    .sort((a, b) => Math.abs(a.price - paused.price) - Math.abs(b.price - paused.price)).slice(0, 3);
  const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  return { topic: "catalog", title: `${paused.name} está indisponível agora`, action: "catalog", actionLabel: "Explorar sugestões abaixo",
    guidance: similar.length ? `Do mesmo tipo, hoje tem ${similar.map((item) => `${item.name} (${money(item.price)})`).join(", ")}.` : "Não há outro do mesmo tipo disponível agora." };
}
