// DC02: links curtos de campanha (/p/<codigo>). A configuracao guarda SOMENTE o apontamento para o produto canonico
// e a vigencia. Preco, foto, composicao e disponibilidade vem sempre do catalogo no momento do acesso.
export type CommercialLinkStatus = "active" | "paused";
export type CommercialLinkAfterEnd = "offers" | "menu";
export type CommercialLink = {
  code: string;
  productId: string;
  label: string; // nome interno / titulo curto exibido na faixa da campanha
  status: CommercialLinkStatus;
  startsAt?: string; // ISO com fuso (ex.: 2026-12-20T00:00:00-03:00)
  endsAt?: string;
  afterEnd: CommercialLinkAfterEnd;
};
export type CommercialLinkState = "active" | "paused" | "scheduled" | "expired";

export const COMMERCIAL_LINKS_DOC = "settings/commercialLinks";
export const COMMERCIAL_LINK_CODE = /^[a-z0-9][a-z0-9-]{1,31}$/;
export const MAX_COMMERCIAL_LINKS = 40;

export const DEFAULT_COMMERCIAL_LINKS: CommercialLink[] = [
  { code: "5uai", productId: "combo-5-uai", label: "5 Uai por R$ 49,99", status: "active", afterEnd: "offers" },
  { code: "bitela", productId: "combo-bitela-oferta", label: "4 Bitela + Kuat 2L", status: "active", afterEnd: "offers" },
  { code: "artesanal", productId: "combo-familia-art", label: "4 Peleja + Kuat 2L", status: "active", afterEnd: "offers" },
];

const isoOrUndefined = (value: unknown) => {
  if (typeof value !== "string" || !value.trim()) return undefined;
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : undefined;
};

export function normalizeCommercialLinks(raw: unknown): CommercialLink[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: CommercialLink[] = [];
  for (const entry of raw.slice(0, MAX_COMMERCIAL_LINKS)) {
    if (!entry || typeof entry !== "object") continue;
    const item = entry as Record<string, unknown>;
    const code = typeof item.code === "string" ? item.code.trim().toLowerCase() : "";
    const productId = typeof item.productId === "string" ? item.productId.trim().slice(0, 160) : "";
    if (!COMMERCIAL_LINK_CODE.test(code) || code.startsWith("canal-") || !productId || seen.has(code)) continue;
    seen.add(code);
    out.push({
      code,
      productId,
      label: (typeof item.label === "string" ? item.label.trim() : "").slice(0, 80) || code,
      status: item.status === "paused" ? "paused" : "active",
      startsAt: isoOrUndefined(item.startsAt),
      endsAt: isoOrUndefined(item.endsAt),
      afterEnd: item.afterEnd === "menu" ? "menu" : "offers",
    });
  }
  return out;
}

export function commercialLinkState(link: CommercialLink, now: number = Date.now()): CommercialLinkState {
  if (link.status === "paused") return "paused";
  if (link.startsAt && now < Date.parse(link.startsAt)) return "scheduled";
  if (link.endsAt && now >= Date.parse(link.endsAt)) return "expired";
  return "active";
}

/** "No ar" só vale quando o cliente encontra o que comprar: sem produto, ou com ele pausado, a situação diz isso.
 * `product` indefinido = o link aponta para algo que não está no cardápio. */
export function commercialLinkHealth(link: CommercialLink, product: { disponivel?: boolean } | undefined, now: number = Date.now()): { state: CommercialLinkState; label: string } {
  const state = commercialLinkState(link, now);
  if (state === "active" && !product) return { state: "expired", label: "Sem produto" };
  if (state === "active" && product?.disponivel === false) return { state: "paused", label: "Produto pausado" };
  return { state, label: COMMERCIAL_LINK_STATE_LABEL[state] };
}

export const findCommercialLink = (links: CommercialLink[], code: string) =>
  links.find((link) => link.code === code.trim().toLowerCase());

// Caminho curto oficial de um link (mesmo dominio do site).
/** Public labels never use the saved campaign copy as current catalog facts. */
export function publicCampaignProductLabel(product: { name:string }|undefined, verified:boolean):string {
  return verified&&product?.name.trim()?product.name:"Oferta do cardápio";
}
export const commercialLinkPath = (code: string) => `/p/${code}`;

// Origem guardada no aparelho (so rotulo comercial, nada pessoal). Nunca e autoridade de preco ou desconto.
export const ORIGIN_STORAGE_KEY = "dfl-origin-v1";

// Datas do painel (dia do calendario, horario de Brasilia, sem horario de verao desde 2019).
// "Ate o dia X" vale o dia X inteiro: o fim e a meia-noite do dia seguinte.
const BR_OFFSET = "-03:00";
const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const dayToStartISO = (day: string) => DAY.test(day) ? new Date(`${day}T00:00:00${BR_OFFSET}`).toISOString() : undefined;
export const dayToEndISO = (day: string) => DAY.test(day) ? new Date(Date.parse(`${day}T00:00:00${BR_OFFSET}`) + 86400000).toISOString() : undefined;
const brDay = (ms: number) => new Date(ms - 3 * 3600000).toISOString().slice(0, 10);
export const startISOToDay = (iso?: string) => iso ? brDay(Date.parse(iso)) : "";
export const endISOToDay = (iso?: string) => iso ? brDay(Date.parse(iso) - 60000) : "";

export const COMMERCIAL_LINK_STATE_LABEL: Record<CommercialLinkState, string> = {
  active: "No ar", paused: "Pausado", scheduled: "Agendado", expired: "Encerrado",
};

export const slugifyLinkCode = (value: string) =>
  value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32);

// DC12: origem do pedido. So o codigo do link e a hora da visita, por 7 dias; nunca decide preco nem desconto.
export const ORIGIN_WINDOW_MS = 7 * 24 * 3600 * 1000;
export function writeCampaignOrigin(code: string, now: number = Date.now()) {
  try { localStorage.setItem(ORIGIN_STORAGE_KEY, JSON.stringify({ code, at: now })); } catch { /* sem armazenamento */ }
}
export function readCampaignOrigin(now: number = Date.now()): string | null {
  try {
    const raw = JSON.parse(localStorage.getItem(ORIGIN_STORAGE_KEY) || "null") as { code?: unknown; at?: unknown } | null;
    if (!raw || typeof raw.code !== "string" || typeof raw.at !== "number") return null;
    if (now - raw.at > ORIGIN_WINDOW_MS || raw.at > now + 60000) return null;
    return COMMERCIAL_LINK_CODE.test(raw.code) ? raw.code : null;
  } catch { return null; }
}
export function clearCampaignOrigin() {
  try { localStorage.removeItem(ORIGIN_STORAGE_KEY); } catch { /* sem armazenamento */ }
}
// Servidor: aceita so um codigo bem formado (rotulo comercial); qualquer outra coisa vira "sem origem".
// Nunca influencia preco, desconto ou taxa.
export const sanitizeCampaignOrigin = (value: unknown): string | null =>
  typeof value === "string" && COMMERCIAL_LINK_CODE.test(value.trim().toLowerCase()) ? value.trim().toLowerCase() : null;

export type CommercialLinkResult = { code: string; orders: number; completed: number; cancelled: number; revenue: number; avgTicket: number };
export function summarizeLinkOrders(code: string, orders: { total?: unknown; status?: unknown }[]): CommercialLinkResult {
  let completed = 0, cancelled = 0, revenue = 0, made = 0;
  for (const o of orders) {
    const s = String(o.status || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    if (s.includes("cancel")) { cancelled++; continue; }
    made++;
    if (s.includes("final") || s.includes("conclu") || s.includes("entregue")) { completed++; revenue += Number(o.total) || 0; }
  }
  revenue = Math.round(revenue * 100) / 100;
  return { code, orders: made, completed, cancelled, revenue, avgTicket: completed ? Math.round((revenue / completed) * 100) / 100 : 0 };
}

// DC09/DC12: eventos leves da campanha (so contagem, sem dado pessoal). Visita e conversa iniciada no WhatsApp
// NAO sao venda; aparecem separados de pedidos. Cada aparelho conta no maximo uma vez por 30 minutos.
export type CampaignEventType = "view" | "whatsapp";
export const CAMPAIGN_EVENT_TYPES: CampaignEventType[] = ["view", "whatsapp"];
export const CAMPAIGN_EVENT_DEDUPE_MS = 30 * 60 * 1000;
const EVENTS_KEY = "dfl-origin-events-v1";
export function shouldSendCampaignEvent(code: string, type: CampaignEventType, now: number = Date.now()): boolean {
  try {
    const map = JSON.parse(localStorage.getItem(EVENTS_KEY) || "{}") as Record<string, number>;
    const key = `${code}:${type}`;
    if (typeof map[key] === "number" && now - map[key] < CAMPAIGN_EVENT_DEDUPE_MS && map[key] <= now) return false;
    const fresh = Object.fromEntries(Object.entries(map).filter(([, at]) => typeof at === "number" && now - at < CAMPAIGN_EVENT_DEDUPE_MS));
    fresh[key] = now;
    localStorage.setItem(EVENTS_KEY, JSON.stringify(fresh));
    return true;
  } catch { return false; }
}
export function sendCampaignEvent(code: string, type: CampaignEventType) {
  if (!shouldSendCampaignEvent(code, type)) return;
  try {
    void fetch("/api/public/campaign-event", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code, type }), keepalive: true }).catch(() => undefined);
  } catch { /* medir nunca atrapalha a compra */ }
}
export const campaignWhatsAppMessage = (label: string, code: string) =>
  `Olá! Vim pelo link da oferta "${label}" e quero ajuda para pedir. (ref: ${code})`;

export type CommercialLinkResultFull = CommercialLinkResult & { views: number; whatsapp: number; views7?: { total: number; since: string | null } | null };
export const sevenDaysLabel = (week: { since: string | null }) => week.since ? `Desde ${week.since.slice(8)}/${week.since.slice(5, 7)}` : "Últimos 7 dias";

const dayKey = (at: Date) => at.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
export { dayKey as linkStatDay };
/** Soma os últimos 7 dias. `since` = primeiro dia com contagem diária dentro da janela (nunca apresenta parcial como semana cheia). */
export function lastSevenDays(daily: unknown, type: "view" | "whatsapp", now = new Date()) {
  const map = (daily && typeof daily === "object" ? daily : {}) as Record<string, Partial<Record<string, unknown>>>;
  const window = Array.from({ length: 7 }, (_, index) => dayKey(new Date(now.getTime() - index * 86400000)));
  const first = Object.keys(map).sort()[0];
  if (!first) return null;
  return { total: window.reduce((sum, day) => sum + (Number(map[day]?.[type]) || 0), 0), since: first > window[6] ? first : null };
}
