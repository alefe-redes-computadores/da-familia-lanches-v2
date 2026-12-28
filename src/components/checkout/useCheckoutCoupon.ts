"use client";

/** Cupom e benefício: digitar, reaplicar e conferir. */
import { couponCartLines, rememberCoupon } from "@/lib/couponCart";
import { useEffect } from "react";
import { getDocFromServer, doc } from "firebase/firestore";
import { couponEvidenceMatches } from "@/lib/cartCommercialEvidence";
import { useCartStore } from "@/store/cart.store";
import { useAuthStore } from "@/store/auth.store";
import { db } from "@/lib/firebase";
import { findCustomerRewardByCode, rewardIsExpired, rewardDiscount } from "@/lib/rewards";
import { setRetentionIntent } from "@/lib/customerEmail/retentionIntent";
import { normalizeCoupon, couponAvailability, couponDiscount } from "@/lib/coupons";
import { couponBaseNote, parseCouponRules, isAdvancedCoupon } from "@/lib/couponPolicy";
import { money } from "@/components/checkout/checkoutShared";
import type { useCheckoutAddress } from "@/components/checkout/useCheckoutAddress";

export function useCheckoutCoupon(m: ReturnType<typeof useCheckoutAddress>) {
  const { manualReviewNeeded, items, currentUser, scopeMatches, profileLoading, submittingRef, couponRequestRef, couponCodeRef, manualRewardOwnerRef, couponCode, setCouponCode, reapplyCouponRef, manualAppliedCouponCode, setAppliedCouponCode, setAppliedRewardId, setDiscount, setCouponBase, setManualEvidence, linked, setCouponMessage, couponChecking, setCouponChecking, subtotal } = m;
  const changeCouponCode = (value: string) => {
    if (linked.code) setRetentionIntent("");
    const next = value.toUpperCase().slice(0, 32);
    couponCodeRef.current = next;
    couponRequestRef.current += 1;
    setCouponChecking(false);
    setCouponCode(next);
    // Digitar outro código não derruba o que já vale: a troca só acontece quando o novo for aceito.
    setCouponMessage("");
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
    // Benefício válido de outro código fica de pé se este for recusado; o mesmo código recusado sai.
    const kept = manualAppliedCouponCode && manualAppliedCouponCode !== code && !manualReviewNeeded ? manualAppliedCouponCode : "";
    const refuse = (message: string) => setCouponMessage(kept ? `${message} O cupom ${kept} continua aplicado.` : message);
    setCouponMessage("");
    if (!kept) {
      setAppliedCouponCode("");
      setAppliedRewardId("");
      setDiscount(0);
      setManualEvidence(null);
      setCouponBase(null);
    }
    if (!code) {
      refuse("Digite um cupom antes de validar.");
      return;
    }
    if (!/^[A-Z0-9_-]{1,32}$/.test(code)) {
      refuse("Código inválido. Use letras, números, hífen ou underline, sem espaços.");
      return;
    }
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      refuse("Sem conexão. Reconecte para consultar este cupom.");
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
          const lines = couponCartLines(items);
          const token = currentUser ? await currentUser.getIdToken() : "";
          const response = await couponTimeout(fetch("/api/coupons/quote", { method: "POST", headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ code, lines }) }));
          const quote = await response.json().catch(() => null) as { ok?: boolean; discount?: number; eligible?: number; message?: string } | null;
          if (!stillCurrent()) return;
          if (quote?.ok && Number(quote.discount) > 0) {
            const bounded = Number(quote.discount);
            setCouponCode(code); setAppliedCouponCode(code); setAppliedRewardId(""); setDiscount(bounded); setManualEvidence(evidence); rememberCoupon(code); setCouponBase(Number(quote.eligible) > 0 ? Number(quote.eligible) : null);
            setCouponMessage(`${money(bounded)} de desconto aplicado. ${couponBaseNote(Number(quote.eligible), subtotal)}`.trim());
            return;
          }
          return refuse(quote?.message || "Não foi possível validar este cupom agora. Tente novamente.");
        }
        const availability = couponAvailability(coupon, subtotal);
        if (availability.ok) {
          const bounded = couponDiscount(coupon, subtotal);
          if (bounded > 0) {
            setCouponCode(code);
            setAppliedCouponCode(code);
            setAppliedRewardId("");
            rememberCoupon(code);
            setDiscount(bounded);
            setManualEvidence(evidence);
            setCouponBase(null);
            setCouponMessage(`${money(bounded)} de desconto aplicado.`);
            return;
          }
        }
        if (availability.reason === "min-order") return refuse(`Este cupom exige pedido mínimo de ${money(coupon.minOrder)}.`);
        if (availability.reason === "not-started") return refuse("Este cupom ainda não começou.");
        if (availability.reason === "expired") return refuse("Este cupom expirou.");
        if (availability.reason === "inactive") return refuse("Este cupom está pausado.");
        if (availability.reason === "invalid") return refuse("Este cupom está configurado de forma inválida.");
      }
      if (currentUser) {
        const reward = await couponTimeout(findCustomerRewardByCode(currentUser.uid, code, true));
        if (!stillCurrent()) return;
        if (reward) {
          if (reward.used) return refuse("Este benefício já foi utilizado.");
          if (rewardIsExpired(reward)) return refuse("Este benefício expirou.");
          if (subtotal < reward.minOrder) return refuse(`Este benefício exige pedido mínimo de ${money(reward.minOrder)}.`);
          const bounded = rewardDiscount(reward, subtotal);
          if (bounded > 0) {
            setCouponCode(code);
            setAppliedCouponCode(code);
            manualRewardOwnerRef.current = currentUser.uid;
            setAppliedRewardId(reward.id);
            setDiscount(bounded);
            setManualEvidence(evidence);
            setCouponBase(null);
            setCouponMessage(`${money(bounded)} de benefício aplicado.`);
            return;
          }
        }
      }
      refuse(publicCoupon.exists()
        ? "Este cupom não oferece desconto para este pedido."
        : currentUser
          ? "Código não encontrado. Confira as letras e números e tente novamente."
          : "Cupom não encontrado. Benefícios de fidelidade exigem entrar com sua conta.");
    } catch (error) {
      console.error("Erro ao validar cupom", error);
      if (stillCurrent()) refuse(error instanceof Error && error.message === "COUPON_CHECK_TIMEOUT"
        ? "A consulta demorou demais. Confira a conexão e tente novamente."
        : "Não foi possível consultar o cupom agora. Tente novamente.");
    } finally {
      if (requestId===couponRequestRef.current) setCouponChecking(false);
    }
  };

  return { ...m, changeCouponCode, applyCoupon };
}
