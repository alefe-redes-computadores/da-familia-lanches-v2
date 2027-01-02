/** Só leitura: pergunta ao servidor quanto um código vale para estas linhas. Não cria, reserva nem altera nada. */
import type { CouponLine } from "@/lib/couponPolicy";

export async function fetchCouponQuote(code: string, lines: CouponLine[], token: string, signal: AbortSignal) {
  const response = await fetch("/api/coupons/quote", { method: "POST", signal, headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ code, lines }) });
  const data = await response.json() as { ok?: boolean; discount?: number; eligible?: number; message?: string };
  if (!response.ok && !data.message) throw new Error("QUOTE_FAILED");
  return { ok: data.ok === true, discount: Number(data.discount) || 0, eligible: Number(data.eligible) || null, message: data.message };
}
