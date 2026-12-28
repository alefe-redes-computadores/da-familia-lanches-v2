"use client";
import { useEffect, useState } from "react";
import { useCartStore } from "@/store/cart.store";
import { useAuthStore } from "@/store/auth.store";
import { couponCartLines } from "@/lib/couponCart";
import { fetchCouponQuote } from "@/lib/couponQuoteClient";
import styles from "../DFLAssist.module.css";

type Quote = { code: string; key: string; ok: boolean; discount?: number; message?: string; failed?: boolean };
const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Confere um código com a mesma regra que o pedido usa, sobre a sacola de agora. */
export function BaoCouponAnswer({ code, onOpenCart }: { code: string; onOpenCart?: () => void }) {
  const items = useCartStore((state) => state.items);
  const user = useAuthStore((state) => state.currentUser);
  const [quote, setQuote] = useState<Quote | null>(null);
  const lines = couponCartLines(items);
  const key = JSON.stringify([code, user?.uid ?? "", lines]);
  useEffect(() => {
    if (!lines.length) return;
    const abort = new AbortController();
    // Sem resposta (rede presa, sessão que não renova), a conferência termina com aviso em vez de girar para sempre.
    const limit = window.setTimeout(() => { setQuote({ code, key, ok: false, failed: true }); abort.abort(); }, 8000);
    void (async () => {
      try {
        const token = user ? await user.getIdToken() : "";
        setQuote({ code, key, ...await fetchCouponQuote(code, lines, token, abort.signal) });
      } catch {
        if (!abort.signal.aborted) setQuote({ code, key, ok: false, failed: true });
      } finally {
        window.clearTimeout(limit);
      }
    })();
    return () => { window.clearTimeout(limit); abort.abort(); };
    // `key` resume código, conta e sacola.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const current = quote?.key === key ? quote : null;
  return <div className={styles.say} role="status" data-bao-coupon={code}>
    {!lines.length ? <><strong>Vou conferir o {code} na sua sacola.</strong><p>Ela está vazia: adicione os itens e eu calculo o desconto.</p></>
      : !current ? <div className={styles.skeletonLine} aria-label={`Conferindo o cupom ${code}`} />
      : current.failed ? <><strong>Não consegui conferir o {code} agora.</strong><p>Ele é validado de novo no passo de pagamento.</p></>
      : current.ok ? <><strong>O {code} vale nesta sacola: {money(current.discount ?? 0)} de desconto.</strong><p data-bao-coupon-base>Conta feita sobre os itens de agora na sacola: {money(lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0))}.</p><p>Confira em “Cupom ou benefício”, antes de enviar o pedido.</p></>
      : <><strong>O {code} não vale para a sacola de agora.</strong><p>{current.message ?? "Confira o código."}</p></>}
    <div className={styles.chips}><button type="button" className={styles.chip} onClick={onOpenCart}>Ver sacola</button></div>
  </div>;
}
