"use client";
import { useState } from "react";
import { useCouponQuote } from "@/components/ui/useCouponQuote";
import { readCheckoutDraft } from "@/lib/checkoutDraft";
import { useAuthStore } from "@/store/auth.store";
import { useCartStore } from "@/store/cart.store";
import styles from "../DFLAssist.module.css";

const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Total da sacola de agora, com o cupom que a pessoa aplicou. A entrega só é fechada no checkout. */
export function BaoBagAnswer({ onOpenCart }: { onOpenCart?: () => void }) {
  const uid = useAuthStore((state) => state.currentUser?.uid ?? null);
  const units = useCartStore((state) => state.items.reduce((total, item) => total + item.quantity, 0));
  const [code] = useState(() => {
    const draft = readCheckoutDraft(uid);
    return draft?.couponApplied ? draft.couponCode : "";
  });
  const { quote, subtotal, empty } = useCouponQuote(code);
  const discount = code && quote?.ok ? Math.min(quote.discount ?? 0, subtotal) : 0;
  return <div className={styles.say} role="status" data-bao-bag>
    {empty ? <><strong>Sua sacola está vazia.</strong><p>Escolha os itens e eu somo para você.</p></>
      : <><strong>Sua sacola: {money(subtotal - discount)}{code && !quote ? "" : " antes da entrega"}.</strong>
        <p>{units === 1 ? "1 item" : `${units} itens`}: {money(subtotal)}.{discount > 0 ? ` Cupom ${code}: menos ${money(discount)}.` : ""}
          {code && quote && !quote.ok ? (quote.failed ? ` Não consegui conferir o cupom ${code} agora.` : ` O cupom ${code} não vale para estes itens: ${quote.message ?? "confira o código."}`) : ""}
          {code && !quote ? ` Conferindo o cupom ${code}…` : ""}</p>
        <p>A taxa de entrega depende do endereço e aparece antes de você confirmar.</p></>}
    {!empty && <div className={styles.chips}><button type="button" className={styles.chip} onClick={onOpenCart}>Ver sacola</button></div>}
  </div>;
}
