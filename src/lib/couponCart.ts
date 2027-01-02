/** Cupom visto pelo cliente: linhas da sacola para a regra do servidor, código citado na conversa e o
 * último código conferido nesta visita. Elegibilidade e valor continuam só em couponPolicy / servidor. */
import { isPromotionalProduct, type CouponLine } from "@/lib/couponPolicy";

type CartLike = { id: string; category?: unknown; price: number; quantity: number; oldPrice?: number | null; upsellSourceId?: string; selectedAddons?: Array<{ price?: number }> };

export const couponCartLines = (items: readonly CartLike[]): CouponLine[] => items.map((item) => {
  const addons = (item.selectedAddons || []).reduce((n, a) => n + (Number(a.price) || 0), 0);
  return { productId: item.id, category: String(item.category ?? ""), unitPrice: item.price, quantity: item.quantity,
    promotional: isPromotionalProduct({ price: item.price - addons, oldPrice: item.oldPrice ?? undefined, category: String(item.category ?? "") }, Boolean(item.upsellSourceId)) };
});

/** "HML10", "o cupom natal vale?": só devolve algo que parece código; palavra comum não vira cupom. */
export function mentionedCouponCode(text: string): string {
  const upper = text.match(/\b[A-Z]{3,}[0-9]{1,4}\b/);
  if (upper) return upper[0];
  if (!/\b(cupom|cupons|desconto|c[oó]digo)\b/i.test(text)) return "";
  const coded = text.match(/\b[A-Za-z]{3,}[0-9]{1,4}\b/) ?? text.match(/\b(?:cupom|c[oó]digo)\s+(?:o\s+)?([A-Z][A-Z0-9_-]{2,31})\b/);
  return coded ? (coded[1] ?? coded[0]).toUpperCase() : "";
}

const KEY = "dfl:coupon-seen-v1";
export function rememberCoupon(code: string): void {
  try { if (code) window.sessionStorage.setItem(KEY, code); else window.sessionStorage.removeItem(KEY); } catch { /* sem armazenamento */ }
}
export function rememberedCoupon(): string {
  try { return window.sessionStorage.getItem(KEY) ?? ""; } catch { return ""; }
}
