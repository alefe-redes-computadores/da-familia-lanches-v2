// Rotas comerciais próprias: saída para os canais oficiais (/ir/<canal>) e entrada no Site por origem (/de/<origem>).
// Sem encurtador externo. A origem é só um rótulo comercial: nunca decide preço, desconto ou taxa.
import { CHANNEL_IDS, channelById, channelState, channelTakesUrl, type ChannelId, type OfficialChannel } from "@/lib/officialChannels";

/** Prefixo reservado: links de campanha criados no Admin não podem usá-lo. */
export const CHANNEL_CODE_PREFIX = "canal-";
export const ENTRY_ORIGINS = ["instagram", "whatsapp", "direto"] as const;
export type EntryOrigin = (typeof ENTRY_ORIGINS)[number];
/** Parâmetro que leva a origem até o cardápio (ex.: `/?origem=instagram`). */
export const ORIGIN_PARAM = "origem";

export const isEntryOrigin = (value: string): value is EntryOrigin => (ENTRY_ORIGINS as readonly string[]).includes(value);
export const entryCode = (origin: EntryOrigin) => CHANNEL_CODE_PREFIX + "de-" + origin;
/** Endereços curtos divulgados nas redes: `/insta` e `/pedir` (o WhatsApp usa `/pedir?origem=whatsapp`). */
export const entryPath = (origin: EntryOrigin) => origin === "instagram" ? "/insta" : origin === "whatsapp" ? "/pedir?origem=whatsapp" : "/pedir";
export const channelCode = (id: ChannelId) => CHANNEL_CODE_PREFIX + id;
/** Endereço curto de cada canal externo; `/ir/<canal>` é só a tela de aviso quando ele não está disponível. */
const SHORT_PATHS: Partial<Record<ChannelId, string>> = { whatsapp: "/whats", ifood: "/ifood", "ifood-premium": "/ifood-premium", "food99-normal": "/99food", "food99-premium": "/99food-premium", keeta: "/keeta" };
export const channelPath = (id: ChannelId) => SHORT_PATHS[id] ?? `/ir/${id}`;
/** Link para divulgar: o Site e o Instagram divulgam a ENTRADA no cardápio; o Bão não tem link próprio. */
export const sharePath = (id: ChannelId) => id === "site" ? entryPath("direto") : id === "instagram" ? entryPath("instagram") : id === "bao" ? null : channelPath(id);

const RESERVED = new Set<string>([...ENTRY_ORIGINS.map(entryCode), ...CHANNEL_IDS.map(channelCode)]);
/** Só códigos conhecidos criam contador: nada inventado pelo visitante. */
export const isChannelStatCode = (code: string) => RESERVED.has(code);

/** Entrada no Site: mantém os parâmetros recebidos e acrescenta a origem. */
export function entryRedirectPath(route: "insta" | "pedir", search: URLSearchParams): { path: string; origin: EntryOrigin } {
  const params = new URLSearchParams(search);
  const asked = params.get(ORIGIN_PARAM) ?? "";
  const origin: EntryOrigin = route === "insta" ? "instagram" : isEntryOrigin(asked) ? asked : "direto";
  params.set(ORIGIN_PARAM, origin);
  return { path: "/?" + params.toString(), origin };
}

/** Saída para o canal: acrescenta ao destino os parâmetros recebidos, sem trocar os que o gestor configurou. */
export function withQuery(destination: string, search: URLSearchParams): string {
  const url = new URL(destination);
  search.forEach((value, key) => { if (!url.searchParams.has(key)) url.searchParams.append(key, value); });
  return url.toString();
}

/** Destino de /ir/<canal>: o link configurado, ou o motivo de não haver destino. */
export function channelDestination(channels: OfficialChannel[], id: string): { url: string; id: ChannelId } | { url: null; reason: "unknown" | "unavailable"; note: string } {
  const channel = channelById(channels, id as ChannelId);
  if (!channel || !channelTakesUrl(channel.kind) || !channel.enabled || !channel.url) return { url: null, reason: "unknown", note: "" };
  if (channelState(channel) === "unavailable") return { url: null, reason: "unavailable", note: channel.note };
  return { url: channel.url, id: channel.id };
}

/** Robôs de pré-visualização (WhatsApp, Instagram, buscadores) não contam como clique de cliente. */
export const isPreviewBot = (userAgent: string) => /bot|crawler|spider|preview|facebookexternalhit|whatsapp\/|slurp/i.test(userAgent);
