"use client";
import { useEffect, useState } from "react";
import { useCartStore } from "@/store/cart.store";
import { useAuthStore } from "@/store/auth.store";
import { couponCartLines } from "@/lib/couponCart";
import { fetchCouponQuote } from "@/lib/couponQuoteClient";

export type LiveCouponQuote = { ok: boolean; discount?: number; eligible?: number | null; message?: string; failed?: boolean };

/** Sacola e Bão perguntam ao mesmo servidor, sobre os itens de agora: uma conta só para o cliente. */
export function useCouponQuote(code: string) {
  const items = useCartStore((state) => state.items);
  const user = useAuthStore((state) => state.currentUser);
  const [quote, setQuote] = useState<(LiveCouponQuote & { key: string }) | null>(null);
  const lines = couponCartLines(items);
  const subtotal = useCartStore((state) => state.getCartTotal());
  const key = JSON.stringify([code, user?.uid ?? "", lines]);
  useEffect(() => {
    if (!code || !lines.length) return;
    const abort = new AbortController();
    // Sem resposta (rede presa, sessão que não renova), a conferência termina com aviso em vez de girar para sempre.
    const limit = window.setTimeout(() => { setQuote({ key, ok: false, failed: true }); abort.abort(); }, 8000);
    void (async () => {
      try {
        const token = user ? await user.getIdToken() : "";
        setQuote({ key, ...await fetchCouponQuote(code, lines, token, abort.signal) });
      } catch {
        if (!abort.signal.aborted) setQuote({ key, ok: false, failed: true });
      } finally {
        window.clearTimeout(limit);
      }
    })();
    return () => { window.clearTimeout(limit); abort.abort(); };
    // `key` resume código, conta e sacola.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { quote: quote?.key === key ? quote : null, subtotal, empty: !lines.length };
}
