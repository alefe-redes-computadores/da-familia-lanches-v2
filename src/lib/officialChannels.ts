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

/** A natureza decide o que se pode dizer: só "platform" recebe pedido e tem expediente lá fora. */
export type ChannelKind = "own" | "support" | "social" | "communication" | "platform" | "assistant";
/** Naturezas que o gestor escolhe num canal novo, com a finalidade que vale quando ele não escreve outra. */
export const CUSTOM_KINDS = [
  { kind: "platform", title: "Aplicativo de pedidos", purpose: "Pedidos externos com entrega." },
  { kind: "social", title: "Rede social", purpose: "Novidades e promoções." },
  { kind: "support", title: "Atendimento", purpose: "Atendimento e suporte." },
  { kind: "communication", title: "Avisos (lista ou comunidade)", purpose: "Avisos da loja." },
] as const;
/** `x-…`: canal que o gestor criou no Admin (plataforma ou rede nova), sem depender de publicação. */
export type ChannelId = "site" | "whatsapp" | "instagram" | "ifood" | "ifood-premium" | "food99-normal" | "food99-premium" | "keeta" | "bao" | `x-${string}`;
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
  const custom = Object.entries(saved).flatMap(([id, value]) => customChannel(id, value)).slice(0, 20);
  return [...defaultChannels().map((channel) => {
    const entry = saved[channel.id];
    if (!entry || typeof entry !== "object") return channel;
    const e = entry as Record<string, unknown>;
    const custom = channelTakesUrl(channel.kind) && !IS_HML ? safeChannelUrl(e.url) : null;
    const label = channelTakesUrl(channel.kind) && typeof e.label === "string" ? e.label.trim().slice(0, 30) : "";
    return {
      ...channel,
      ...(label ? { label } : {}),
      enabled: e.enabled !== false,
      temporarilyUnavailable: e.temporarilyUnavailable === true,
      note: typeof e.note === "string" ? e.note.trim().slice(0, 140) : "",
      url: custom ?? channel.url,
      customUrl: Boolean(custom && custom !== channel.url),
    };
  }), ...custom];
}

export const isCustomChannel = (id: string): id is `x-${string}` => /^x-[a-z0-9-]{1,30}$/.test(id);
export const customChannelId = (label: string) => `x-${label.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 28)}` as `x-${string}`;

function customChannel(id: string, value: unknown): OfficialChannel[] {
  if (!isCustomChannel(id) || !value || typeof value !== "object") return [];
  const e = value as Record<string, unknown>;
  const label = typeof e.label === "string" ? e.label.trim().slice(0, 30) : "";
  if (!label) return [];
  // Sem natureza reconhecida, o canal não vira app de pedidos por adivinhação.
  const nature = CUSTOM_KINDS.find((item) => item.kind === e.kind) ?? CUSTOM_KINDS[3];
  const kind: ChannelKind = nature.kind;
  const url = safeChannelUrl(e.url);
  return [{ id, label, kind, purpose: typeof e.purpose === "string" && e.purpose.trim() ? e.purpose.trim().slice(0, 90) : nature.purpose,
    url: url && IS_HML ? fictitious(id) : url, enabled: e.enabled !== false, temporarilyUnavailable: e.temporarilyUnavailable === true,
    note: typeof e.note === "string" ? e.note.trim().slice(0, 140) : "", customUrl: true }];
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

/** Uma plataforma e as lojas dela. Só agrupa a apresentação: cada loja continua com o próprio cadastro e link. */
export type PlatformStore = { channel: OfficialChannel; name: string; paused: boolean };
export type PlatformGroup = { key: string; name: string; stores: PlatformStore[] };
export const platformName = (label: string) => label.split(" · ")[0].trim();
const platformKey = (label: string) => platformName(label).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "");
/** Nome da loja como o cliente lê: o complemento do cadastro distingue as lojas. */
export const platformStoreName = (label: string) => {
  const suffix = label.split(" · ").slice(1).join(" · ").trim();
  return !suffix || /^normal$/i.test(suffix) ? "Da Família Lanches" : `Da Família Lanches ${suffix}`;
};

export function groupPlatforms(channels: readonly OfficialChannel[]): PlatformGroup[] {
  const groups = new Map<string, PlatformGroup>();
  for (const channel of visibleChannels([...channels], "platform")) {
    if (!channel.url) continue;
    const key = platformKey(channel.label) || channel.id, group = groups.get(key) ?? { key, name: platformName(channel.label), stores: [] };
    group.stores.push({ channel, name: platformStoreName(channel.label), paused: channelState(channel) === "unavailable" });
    groups.set(key, group);
  }
  return [...groups.values()];
}

/** Sem motoboy próprio (Modo Plataforma), o cliente só é levado a quem entrega com logística própria. */
export const channelsForStoreMode = (channels: readonly OfficialChannel[], mode: string | undefined): OfficialChannel[] =>
  mode === "platforms_pickup_only" ? channels.filter((c) => c.kind !== "platform" || c.id === "keeta" || c.id.startsWith("food99-")) : [...channels];
