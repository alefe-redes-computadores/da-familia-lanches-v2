"use client";
import { useEffect, useState } from "react";
import { useCouponQuote } from "@/components/ui/useCouponQuote";
import { rememberedCoupon } from "@/lib/couponCart";
import { couponBaseNote } from "@/lib/couponPolicy";
import { roundMoney } from "@/lib/money";
import styles from "./CartCouponLine.module.css";

const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** O cupom que o cliente já aplicou continua visível na sacola, com o mesmo desconto do checkout. */
export function CartCouponLine() {
  const [code, setCode] = useState("");
  useEffect(() => setCode(rememberedCoupon()), []);
  const { quote, subtotal } = useCouponQuote(code);
  if (!code || !quote || quote.failed) return null;
  if (!quote.ok) return <p className={styles.note} data-cart-coupon={code}>O cupom {code} não vale para a sacola de agora. {quote.message}</p>;
  const discount = Math.min(quote.discount ?? 0, subtotal);
  return <div className={styles.coupon} data-cart-coupon={code}>
    <div><span>Cupom {code}</span><strong>− {money(discount)}</strong></div>
    <div><span>Com cupom, sem a entrega</span><strong data-cart-coupon-total>{money(roundMoney(subtotal - discount))}</strong></div>
    {couponBaseNote(quote.eligible, subtotal) && <p>{couponBaseNote(quote.eligible, subtotal)}</p>}
  </div>;
}
