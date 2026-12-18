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
    if (!COMMERCIAL_LINK_CODE.test(code) || !productId || seen.has(code)) continue;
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

export const findCommercialLink = (links: CommercialLink[], code: string) =>
  links.find((link) => link.code === code.trim().toLowerCase());

// Caminho curto oficial de um link (mesmo dominio do site).
export const commercialLinkPath = (code: string) => `/p/${code}`;

// Origem guardada no aparelho (so rotulo comercial, nada pessoal). Nunca e autoridade de preco ou desconto.
export const ORIGIN_STORAGE_KEY = "dfl-origin-v1";
