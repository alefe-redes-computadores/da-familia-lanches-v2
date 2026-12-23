// DC13: Meta Pixel opcional. DESLIGADO por padrao: so existe se NEXT_PUBLIC_META_PIXEL_ID estiver definido E o visitante
// aceitar a medicao de anuncios. Nunca envia nome, telefone, e-mail, endereco, pedido ou valor de pedido: pedidos
// confirmados continuam sendo medidos so pelo sistema proprio. Recusar nao muda nada na compra.
const RAW_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID || "";
export const META_PIXEL_ID = /^\d{8,20}$/.test(RAW_ID.trim()) ? RAW_ID.trim() : "";
export const ADS_CONSENT_KEY = "dfl-ads-consent-v1";
export type AdsConsent = "granted" | "denied" | null;

// Nunca mede anúncio a partir da homologação.
export const metaPixelConfigured = () => META_PIXEL_ID !== "" && process.env.NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION !== "1";

export function readAdsConsent(): AdsConsent {
  try {
    const value = localStorage.getItem(ADS_CONSENT_KEY);
    return value === "granted" || value === "denied" ? value : null;
  } catch { return null; }
}
export function writeAdsConsent(value: "granted" | "denied") {
  try { localStorage.setItem(ADS_CONSENT_KEY, value); } catch { /* sem armazenamento */ }
  try { window.dispatchEvent(new CustomEvent("dfl:ads-consent", { detail: value })); } catch { /* ignore */ }
}

// Apenas parametros genericos de catalogo. Qualquer outra chave e descartada.
const ALLOWED_PARAMS = new Set(["content_ids", "content_name", "content_type", "content_category"]);
export function safePixelParams(params: Record<string, unknown> | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(params || {})) {
    if (!ALLOWED_PARAMS.has(key)) continue;
    if (key === "content_ids") { if (Array.isArray(value)) out[key] = value.filter((v) => typeof v === "string").slice(0, 10).map((v) => String(v).slice(0, 80)); }
    else if (typeof value === "string") out[key] = value.slice(0, 120);
  }
  return out;
}

type Fbq = ((...args: unknown[]) => void) & { callMethod?: (...args: unknown[]) => void; queue?: unknown[][]; loaded?: boolean; version?: string; push?: unknown };
let loaded = false;
export function loadMetaPixel(): boolean {
  if (!META_PIXEL_ID || typeof window === "undefined" || readAdsConsent() !== "granted") return false;
  if (loaded) return true;
  loaded = true;
  const w = window as unknown as { fbq?: Fbq; _fbq?: Fbq };
  const fbq: Fbq = function (...args: unknown[]) { if (fbq.callMethod) fbq.callMethod(...args); else (fbq.queue as unknown[][]).push(args); } as Fbq;
  fbq.queue = []; fbq.loaded = true; fbq.version = "2.0"; fbq.push = fbq;
  w.fbq = fbq; w._fbq = fbq;
  // Sem correspondencia avancada automatica (ela le campos de formulario).
  fbq("set", "autoConfig", false, META_PIXEL_ID);
  fbq("init", META_PIXEL_ID);
  const script = document.createElement("script");
  script.async = true; script.src = "https://connect.facebook.net/en_US/fbevents.js";
  document.head.appendChild(script);
  return true;
}

export function trackPixel(event: "PageView" | "ViewContent", params?: Record<string, unknown>) {
  if (!META_PIXEL_ID || typeof window === "undefined" || readAdsConsent() !== "granted") return;
  if (!loadMetaPixel()) return;
  try { (window as unknown as { fbq?: Fbq }).fbq?.("track", event, safePixelParams(params)); } catch { /* medir nunca atrapalha a compra */ }
}
