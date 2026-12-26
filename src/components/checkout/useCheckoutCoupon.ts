"use client";

/** Cupom e benefício: digitar, reaplicar e conferir. */
import { useEffect } from "react";
import { getDocFromServer, doc } from "firebase/firestore";
import { couponEvidenceMatches } from "@/lib/cartCommercialEvidence";
import { useCartStore } from "@/store/cart.store";
import { useAuthStore } from "@/store/auth.store";
import { db } from "@/lib/firebase";
import { findCustomerRewardByCode, rewardIsExpired, rewardDiscount } from "@/lib/rewards";
import { setRetentionIntent } from "@/lib/customerEmail/retentionIntent";
import { normalizeCoupon, couponAvailability, couponDiscount } from "@/lib/coupons";
import { parseCouponRules, isAdvancedCoupon, type CouponLine, isPromotionalProduct } from "@/lib/couponPolicy";
import { money } from "@/components/checkout/checkoutShared";
import type { useCheckoutAddress } from "@/components/checkout/useCheckoutAddress";

export function useCheckoutCoupon(m: ReturnType<typeof useCheckoutAddress>) {
  const { items, currentUser, scopeMatches, profileLoading, submittingRef, couponRequestRef, couponCodeRef, manualRewardOwnerRef, couponCode, setCouponCode, reapplyCouponRef, manualAppliedCouponCode, setAppliedCouponCode, setAppliedRewardId, setDiscount, setManualEvidence, linked, setCouponMessage, couponChecking, setCouponChecking, subtotal } = m;
  const changeCouponCode = (value: string) => {
    if (linked.code) setRetentionIntent("");
    const next = value.toUpperCase().slice(0, 32);
    couponCodeRef.current = next;
    couponRequestRef.current += 1;
    setCouponChecking(false);
    setCouponCode(next);
    if (manualAppliedCouponCode && next.trim() !== manualAppliedCouponCode) {
      setAppliedCouponCode("");
      setAppliedRewardId("");
      setDiscount(0);
      setCouponMessage("Cupom alterado. Valide novamente para aplicar o desconto.");
    }
  };
  // Cupom que estava aplicado volta aplicado depois de recarregar (conferido de novo, nunca presumido).
  useEffect(() => {
    const code = reapplyCouponRef.current;
    if (!code || !items.length || subtotal <= 0 || profileLoading || couponChecking || linked.reward) return;
    reapplyCouponRef.current = "";
    if (couponCodeRef.current === code) void applyCoupon();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [couponCode, items.length, subtotal, profileLoading, currentUser?.uid]);
  const applyCoupon = async () => {
    if (couponChecking || submittingRef.current || linked.reward) return;
    const code = couponCodeRef.current.trim().toUpperCase() || couponCode.trim().toUpperCase();
    const requestId = ++couponRequestRef.current;
    const evidence={uid:currentUser?.uid??"",subtotal};
    const stillCurrent = () => requestId === couponRequestRef.current && couponCodeRef.current.trim().toUpperCase() === code && scopeMatches() && couponEvidenceMatches(evidence,useAuthStore.getState().currentUser?.uid??"",useCartStore.getState().getCartTotal());
    setCouponMessage("");
    setAppliedCouponCode("");
    setAppliedRewardId("");
    setDiscount(0);
    setManualEvidence(null);
    if (!code) {
      setCouponMessage("Digite um cupom antes de validar.");
      return;
    }
    if (!/^[A-Z0-9_-]{1,32}$/.test(code)) {
      setCouponMessage("Código inválido. Use letras, números, hífen ou underline, sem espaços.");
      return;
    }
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setCouponMessage("Sem conexão. Reconecte para consultar este cupom.");
      return;
    }
    setCouponChecking(true);
    const couponTimeout = async <T,>(request: Promise<T>): Promise<T> => {
      let timer: number | undefined;
      try {
        return await Promise.race([
          request,
          new Promise<T>((_, reject) => {
            timer = window.setTimeout(() => reject(new Error("COUPON_CHECK_TIMEOUT")), 8000);
          }),
        ]);
      } finally {
        if (timer !== undefined) window.clearTimeout(timer);
      }
    };
    try {
      const publicCoupon = await couponTimeout(getDocFromServer(doc(db, "Cupons", code)));
      if (!stillCurrent()) return;
      if(publicCoupon.metadata.fromCache||publicCoupon.metadata.hasPendingWrites)throw Error("COUPON_UNCONFIRMED");
      if (publicCoupon.exists()) {
        const coupon = normalizeCoupon(publicCoupon.id, publicCoupon.data());
        const rules = parseCouponRules(publicCoupon.id, publicCoupon.data() as Record<string, unknown>, v => (v && typeof (v as { toMillis?: () => number }).toMillis === "function") ? (v as { toMillis: () => number }).toMillis() : null);
        if (isAdvancedCoupon(rules)) {
          // Regras avançadas (primeira compra, limites, itens elegíveis): quem decide é o servidor; o pedido revalida na transação.
          const lines: CouponLine[] = items.map(item => {
            const addons = (item.selectedAddons || []).reduce((n, a) => n + (Number(a.price) || 0), 0);
            return { productId: item.id, category: String(item.category ?? ""), unitPrice: item.price, quantity: item.quantity,
              promotional: isPromotionalProduct({ price: item.price - addons, oldPrice: item.oldPrice, category: String(item.category ?? "") }, Boolean(item.upsellSourceId)) };
          });
          const token = currentUser ? await currentUser.getIdToken() : "";
          const response = await couponTimeout(fetch("/api/coupons/quote", { method: "POST", headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ code, lines }) }));
          const quote = await response.json().catch(() => null) as { ok?: boolean; discount?: number; message?: string } | null;
          if (!stillCurrent()) return;
          if (quote?.ok && Number(quote.discount) > 0) {
            const bounded = Number(quote.discount);
            setCouponCode(code); setAppliedCouponCode(code); setDiscount(bounded); setManualEvidence(evidence);
            setCouponMessage(`${money(bounded)} de desconto aplicado.`);
            return;
          }
          return setCouponMessage(quote?.message || "Não foi possível validar este cupom agora. Tente novamente.");
        }
        const availability = couponAvailability(coupon, subtotal);
        if (availability.ok) {
          const bounded = couponDiscount(coupon, subtotal);
          if (bounded > 0) {
            setCouponCode(code);
            setAppliedCouponCode(code);
            setDiscount(bounded);
            setManualEvidence(evidence);
            setCouponMessage(`${money(bounded)} de desconto aplicado.`);
            return;
          }
        }
        if (availability.reason === "min-order") return setCouponMessage(`Este cupom exige pedido mínimo de ${money(coupon.minOrder)}.`);
        if (availability.reason === "not-started") return setCouponMessage("Este cupom ainda não começou.");
        if (availability.reason === "expired") return setCouponMessage("Este cupom expirou.");
        if (availability.reason === "inactive") return setCouponMessage("Este cupom está pausado.");
        if (availability.reason === "invalid") return setCouponMessage("Este cupom está configurado de forma inválida.");
      }
      if (currentUser) {
        const reward = await couponTimeout(findCustomerRewardByCode(currentUser.uid, code, true));
        if (!stillCurrent()) return;
        if (reward) {
          if (reward.used) return setCouponMessage("Este benefício já foi utilizado.");
          if (rewardIsExpired(reward)) return setCouponMessage("Este benefício expirou.");
          if (subtotal < reward.minOrder) return setCouponMessage(`Este benefício exige pedido mínimo de ${money(reward.minOrder)}.`);
          const bounded = rewardDiscount(reward, subtotal);
          if (bounded > 0) {
            setCouponCode(code);
            setAppliedCouponCode(code);
            manualRewardOwnerRef.current = currentUser.uid;
            setAppliedRewardId(reward.id);
            setDiscount(bounded);
            setManualEvidence(evidence);
            setCouponMessage(`${money(bounded)} de benefício aplicado.`);
            return;
          }
        }
      }
      setCouponMessage(publicCoupon.exists()
        ? "Este cupom não oferece desconto para este pedido."
        : currentUser
          ? "Código não encontrado. Confira as letras e números e tente novamente."
          : "Cupom não encontrado. Benefícios de fidelidade exigem entrar com sua conta.");
    } catch (error) {
      console.error("Erro ao validar cupom", error);
      if (stillCurrent()) setCouponMessage(error instanceof Error && error.message === "COUPON_CHECK_TIMEOUT"
        ? "A consulta demorou demais. Confira a conexão e tente novamente."
        : "Não foi possível consultar o cupom agora. Tente novamente.");
    } finally {
      if (requestId===couponRequestRef.current) setCouponChecking(false);
    }
  };

  return { ...m, changeCouponCode, applyCoupon };
}
