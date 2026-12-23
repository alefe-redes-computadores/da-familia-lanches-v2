/**
 * Central de canais oficiais — fonte única de contatos, links, finalidade e disponibilidade.
 * Os padrões abaixo são exatamente os links que já estavam publicados no Site; o Admin pode sobrescrever
 * (ativar, pausar temporariamente, trocar link). Nada aqui inventa número, perfil ou endereço.
 *
 * Disponibilidade: "enabled" = canal ativo no Site; "unavailable" = pausa temporária informada pelo gestor.
 * O Site NÃO consegue verificar se uma plataforma externa está aberta de fato; por isso nunca afirma "aberto agora"
 * para iFood/Keeta/99Food — só o que o gestor informou.
 */
import { BUSINESS_CONTACT } from "@/lib/businessContact";
import { IS_HML } from "@/lib/buildInfo";

export type ChannelKind = "own" | "support" | "social" | "platform" | "assistant";
export type ChannelId = "site" | "whatsapp" | "instagram" | "ifood" | "ifood-premium" | "food99-normal" | "food99-premium" | "keeta" | "bao";
export type ChannelState = "enabled" | "unavailable" | "disabled";

export type OfficialChannel = {
  id: ChannelId;
  label: string;
  kind: ChannelKind;
  /** Para que o cliente deve usar este canal. */
  purpose: string;
  url: string | null;
  enabled: boolean;
  /** Pausa temporária informada pelo gestor (não é verificação automática). */
  temporarilyUnavailable: boolean;
  note: string;
  /** Verdadeiro quando o gestor trocou o link padrão. */
  customUrl: boolean;
};

const DEFAULTS: Array<Omit<OfficialChannel, "enabled" | "temporarilyUnavailable" | "note" | "customUrl">> = [
  { id: "site", label: "Site", kind: "own", purpose: "Pedidos principais, com retirada no balcão.", url: null },
  { id: "whatsapp", label: "WhatsApp", kind: "support", purpose: "Atendimento e suporte.", url: BUSINESS_CONTACT.whatsappUrl },
  { id: "instagram", label: "Instagram", kind: "social", purpose: "Novidades e promoções.", url: BUSINESS_CONTACT.instagramUrl },
  { id: "ifood", label: "iFood", kind: "platform", purpose: "Pedidos externos com entrega.", url: "https://www.ifood.com.br/delivery/patos-de-minas-mg/da-familia-lanches-caramuru/9aadff75-b014-4e7f-a9b4-b3e478e38af8?UTM_Medium=share" },
  // Sem link publicado: só aparece ao cliente depois que o gestor colar o endereço no Admin (nada é inventado).
  { id: "ifood-premium", label: "iFood · Premium", kind: "platform", purpose: "Pedidos externos com entrega.", url: null },
  { id: "food99-normal", label: "99Food · Normal", kind: "platform", purpose: "Pedidos externos com entrega.", url: "https://oia.99app.com/dlp9/4K0zJq" },
  { id: "food99-premium", label: "99Food · Premium", kind: "platform", purpose: "Pedidos externos com entrega.", url: "https://oia.99app.com/dlp9/dR7KYG" },
  { id: "keeta", label: "Keeta", kind: "platform", purpose: "Pedidos externos com entrega.", url: "https://url-eu.mykeeta.com/holO5cUz" },
  { id: "bao", label: "Bão", kind: "assistant", purpose: "Assistente para dúvidas, sugestões e ajuda com o pedido.", url: null },
];

export const CHANNEL_IDS = DEFAULTS.map((d) => d.id);

/** Canais externos cujo link o gestor pode configurar (o Site e o Bão são do próprio domínio). */
export const channelTakesUrl = (kind: ChannelKind) => kind !== "own" && kind !== "assistant";

/** Aceita apenas https público; qualquer outra coisa volta ao padrão. */
export function safeChannelUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text || text.length > 500) return null;
  try {
    const url = new URL(text);
    if (url.protocol !== "https:" || !url.hostname.includes(".") || url.username || url.password) return null;
    return url.toString();
  } catch { return null; }
}

// Homologação: nenhum canal carrega endereço real, nem o padrão nem o colado no Admin.
const fictitious = (id: ChannelId) => `https://${id}.hml.invalid/ficticio`;

export function defaultChannels(): OfficialChannel[] {
  return DEFAULTS.map((d) => ({ ...d, ...(IS_HML && d.url ? { url: fictitious(d.id) } : {}), enabled: true, temporarilyUnavailable: false, note: "", customUrl: false }));
}

/** Mescla a configuração do Admin (`settings/officialChannels`) sobre os padrões, sem confiar em nenhum campo. */
export function normalizeOfficialChannels(raw: unknown): OfficialChannel[] {
  const saved = raw && typeof raw === "object" && (raw as { channels?: unknown }).channels && typeof (raw as { channels?: unknown }).channels === "object"
    ? (raw as { channels: Record<string, unknown> }).channels : {};
  return defaultChannels().map((channel) => {
    const entry = saved[channel.id];
    if (!entry || typeof entry !== "object") return channel;
    const e = entry as Record<string, unknown>;
    const custom = channelTakesUrl(channel.kind) && !IS_HML ? safeChannelUrl(e.url) : null;
    return {
      ...channel,
      enabled: e.enabled !== false,
      temporarilyUnavailable: e.temporarilyUnavailable === true,
      note: typeof e.note === "string" ? e.note.trim().slice(0, 140) : "",
      url: custom ?? channel.url,
      customUrl: Boolean(custom && custom !== channel.url),
    };
  });
}

export function channelState(channel: OfficialChannel): ChannelState {
  if (!channel.enabled) return "disabled";
  return channel.temporarilyUnavailable ? "unavailable" : "enabled";
}

export const channelById = (channels: OfficialChannel[], id: ChannelId) => channels.find((c) => c.id === id);

/** Canais que o cliente pode ver (desativados somem; pausados aparecem como indisponíveis, sem link). */
export const visibleChannels = (channels: OfficialChannel[], kind?: ChannelKind) =>
  channels.filter((c) => c.enabled && (!channelTakesUrl(c.kind) || c.url !== null) && (!kind || c.kind === kind));

export const STATE_LABEL: Record<ChannelState, string> = { enabled: "Ativo", unavailable: "Indisponível por enquanto", disabled: "Desativado" };

/** Texto curto e honesto para o Bão e para a vitrine. */
export function channelSentence(channel: OfficialChannel): string {
  const state = channelState(channel);
  if (state === "disabled") return "";
  if (state === "unavailable") return `${channel.label}: indisponível por enquanto${channel.note ? ` (${channel.note})` : ""}.`;
  return `${channel.label}: ${channel.purpose}`;
}
