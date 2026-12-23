/** Bão — atendimento institucional, pagamento antecipado, perguntas compostas e passagem para a equipe.
 * Conhecimento permanente (como orientar) fica aqui; fatos vêm sempre dos cadastros recebidos por parâmetro. */
import type { DFLHelpAnswer } from "@/lib/dflAssistGuidance";
import { channelState, visibleChannels, type OfficialChannel } from "@/lib/officialChannels";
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

/** Contatos, endereço, redes, plataformas e quem é a loja: informação concreta com ação para usar. */
export function resolveBaoInstitutional(text: string, profile: StoreProfile, channels: readonly OfficialChannel[]): DFLHelpAnswer | null {
  const said = baoSpeech(text);
  // Problema com o pedido vem antes de qualquer contato.
  if (/\b(nao (chegou|veio|recebi|respond\w*)|sem resposta|reclam\w*|cancel\w*|errad[oa]|faltou|meu pedido|cobr\w*|estorno)\b/.test(said)) return null;
  const channel = (id: string) => channels.find((item) => item.id === id);
  const usable = (item: OfficialChannel | undefined) => item && channelState(item) === "enabled" && item.url ? item : null;
  const paused = (item: OfficialChannel | undefined) => item && channelState(item) === "unavailable" ? `${item.label} está indisponível por enquanto${item.note ? ` (${item.note})` : ""}.` : "";

  const platforms = [/\bifood\b/.test(said) && ["ifood", "ifood-premium"], /\b99( ?food)?\b(?! reais)/.test(said) && ["food99-normal", "food99-premium"], /\bkeeta\b/.test(said) && ["keeta"]].flatMap((ids) => ids || []);
  if (platforms.length) {
    const found = platforms.map(channel).filter((item): item is OfficialChannel => Boolean(item && channelState(item) !== "disabled"));
    if (!found.length) return answer("Plataformas de entrega", "Esse canal não está ativo na loja agora. O pedido pelo Site continua valendo.");
    const links = found.flatMap((item) => usable(item) ? [{ label: `Abrir ${item.label}`, href: item.url! }] : []);
    const notes = found.map(paused).filter(Boolean);
    return answer("Plataformas de entrega", links.length ? `Estamos lá, sim. ${notes.join(" ")} ${NOT_VERIFIABLE}`.replace(/\s+/g, " ") : notes.join(" ") || "Ainda não tenho o link desse canal.", { links });
  }
  if (/\binstagram\b|\binsta\b|\bredes? socia\w+/.test(said)) {
    const item = usable(channel("instagram"));
    if (!item) return answer("Instagram", paused(channel("instagram")) || "O Instagram da loja não está publicado agora.");
    const handle = handleFrom(item.url);
    return answer("Instagram da loja", handle ? `É o ${handle}.` : "Abra pelo botão abaixo.", { links: [{ label: "Abrir Instagram", href: item.url! }], ...(handle ? { copy: { label: "Copiar usuário", value: handle } } : {}) });
  }
  if (/\b((telefone|numero|contato|whatsapp) (de voces|da loja|de contato|da lanchonete)|qual (e )?(o )?(numero|telefone|whatsapp)|(tem|passa|manda) (o )?(numero|telefone|whatsapp)|como (falo|entro em contato))\b/.test(said)) {
    const item = usable(channel("whatsapp"));
    if (!item) return answer("WhatsApp da loja", paused(channel("whatsapp")) || "O WhatsApp da loja não está publicado agora.");
    const phone = phoneFrom(item.url);
    return answer("WhatsApp da loja", phone ? `O número é ${phone}.` : "Abra pelo botão abaixo.", { links: [{ label: "Abrir WhatsApp", href: item.url! }], ...(phone ? { copy: { label: "Copiar número", value: phone } } : {}) });
  }
  if (/\b(onde (voces )?(ficam|fica|e|esta|estao)( a (loja|lanchonete))?$|onde (voces )?(ficam|fica|estao)|endereco (de voces|da loja|da lanchonete)|qual (e )?(o )?endereco|localizacao|como (chego|chegar)|fica (onde|em que)|\bcep da loja)\b/.test(said)) {
    const line = storeAddressLine(profile), cep = profile.cep ? ` CEP ${profile.cep}.` : "";
    return answer("Onde estamos", `${line}.${cep}${profile.reference ? ` Referência: ${profile.reference}.` : ""} A retirada é no balcão.`, { links: [{ label: "Abrir no mapa", href: storeMapsUrl(profile) }], copy: { label: "Copiar endereço", value: line } });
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
  if (!facts) return answer("Pagar antes", "Não consegui conferir as formas de pagamento agora. Confirme com a equipe.", { action: "human", actionLabel: "Falar com a equipe", whatsappText });
  const link = activeFacts(facts).find((fact) => /\blink\b/.test(plain(fact.name)));
  const pix = !facts.disabledMethods.includes("pix");
  return answer("Pagar antes", [
    order ? `No seu pedido ${order.code}: ${order.payment}` : "",
    pix ? "Dá pra pagar antes por Pix: escolha Pix ao finalizar." : "Hoje o pedido pelo Site não está recebendo Pix.",
    link ? factSentence(link) : "Não tenho confirmação de pagamento por link.",
    "Se o pedido já foi enviado com outra forma, peça a troca à equipe antes de ele sair: eu não altero o pedido.",
  ].filter(Boolean).join(" "), { action: "human", actionLabel: "Falar com a equipe", whatsappText, also: "orders" });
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
  const lead = unique.find((item) => item.action !== "none") ?? unique[0];
  return { ...lead, title: "Sobre o que você perguntou", guidance: unique.map((item) => `${item.title}: ${item.guidance}`).join("\n"), links, copy: unique.find((item) => item.copy)?.copy, caution: unique.find((item) => item.caution)?.caution };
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
  if (!paused || products.some((item) => item.disponivel !== false && named(item) && item.name.length >= paused.name.length)) return null;
  const similar = products.filter((item) => item.disponivel !== false && item.category === paused.category)
    .sort((a, b) => Math.abs(a.price - paused.price) - Math.abs(b.price - paused.price)).slice(0, 3);
  const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  return { topic: "catalog", title: `${paused.name} está indisponível agora`, action: "catalog", actionLabel: "Explorar sugestões abaixo",
    guidance: similar.length ? `Do mesmo tipo, hoje tem ${similar.map((item) => `${item.name} (${money(item.price)})`).join(", ")}.` : "Não há outro do mesmo tipo disponível agora." };
}
