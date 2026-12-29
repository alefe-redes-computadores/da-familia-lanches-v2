"use client";
import { useCouponQuote } from "@/components/ui/useCouponQuote";
import { couponBaseNote } from "@/lib/couponPolicy";
import styles from "../DFLAssist.module.css";

const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Confere um código com a mesma regra que o pedido usa, sobre a sacola de agora. */
export function BaoCouponAnswer({ code, onOpenCart }: { code: string; onOpenCart?: () => void }) {
  const { quote: current, subtotal, empty } = useCouponQuote(code);
  return <div className={styles.say} role="status" data-bao-coupon={code}>
    {empty ? <><strong>Vou conferir o {code} na sua sacola.</strong><p>Ela está vazia: adicione os itens e eu calculo o desconto.</p></>
      : !current ? <div className={styles.skeletonLine} aria-label={`Conferindo o cupom ${code}`} />
      : current.failed ? <><strong>Não consegui conferir o {code} agora.</strong><p>Ele é validado de novo no passo de pagamento.</p></>
      : current.ok ? <><strong>O {code} vale nesta sacola: {money(current.discount ?? 0)} de desconto.</strong><p data-bao-coupon-base>{couponBaseNote(current.eligible, subtotal) || `Conta feita sobre os itens de agora na sacola: ${money(subtotal)}.`}</p><p>Confira em “Cupom ou benefício”, antes de enviar o pedido.</p></>
      : <><strong>O {code} não vale para a sacola de agora.</strong><p>{current.message ?? "Confira o código."}</p></>}
    <div className={styles.chips}><button type="button" className={styles.chip} onClick={onOpenCart}>Ver sacola</button></div>
  </div>;
}
