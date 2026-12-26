"use client";

/** Foco no que falta, troco, revisão final e conferência de tentativa. */
import { useMemo, useRef, useEffect, useState } from "react";
import { rememberGuestOrder } from "@/lib/guestContinuity";
import { inspectCheckoutReviewSafety } from "@/lib/checkoutReviewSafety";
import { useCartStore } from "@/store/cart.store";
import { inspectLegacyCartForUnitDraft } from "@/lib/comboUnitCartDraft";
import { resolveCheckoutAttempt } from "@/lib/checkoutAttemptResolver";
import { existingCheckoutFence, listCheckoutFences, clearRecoveredCheckoutCart, releaseCheckoutFence } from "@/lib/checkoutAttemptFence";
import { flagField } from "@/lib/fieldFeedback";
import { clearCheckoutDraft } from "@/lib/checkoutDraft";
import type { useCheckoutCoupon } from "@/components/checkout/useCheckoutCoupon";

export function useCheckoutReview(m: ReturnType<typeof useCheckoutCoupon>) {
  const { openModal, items, clearCart, currentUser, scopeMatches, submittingRef, orderAttemptRef, setPendingAttempts, numberInputRef, r35NameRef, r35PhoneRef, r35StreetRef, districtInputRef, scheduleSectionRef, orderAttemptStorageKey, clearOrderAttempt, setStep, setLoading, chosenDeliveryMode, setCepExpanded, setAddressEditorOpen, troco, setErrorMessage, setFallbackWhatsAppUrl, orderOutcomeUncertain, setOrderOutcomeUncertain, shopClosed, pickupOnly, maintenance, setScheduleSlots, scheduledFor, setScheduledFor, wantsSchedule, setWantsSchedule, isOnline, isPickup, addressReady, phoneReady, nameReady, readiness } = m;
  const focusCheckoutIssue = (kind: "address" | "schedule" | "district") => {
    window.setTimeout(() => {
      const target = kind === "schedule" ? scheduleSectionRef.current : kind === "district" ? districtInputRef.current : numberInputRef.current;
      target?.scrollIntoView({ behavior: "smooth", block: "center" });
      if (kind === "address") numberInputRef.current?.focus();
      if (kind === "district") districtInputRef.current?.focus();
    }, 60);
  };
  const cashValue = useMemo(() => {
    if (!troco.trim()) return null;
    const normalized = troco.replace(/[^\d,.-]/g, "").replace(/\./g, "").replace(",", ".");
    const value = Number(normalized);
    return Number.isFinite(value) ? value : null;
  }, [troco]);
  // R35: acesso ao proximo campo; nao envia pedido nem ignora validacao original.
  const flagPendingRef = useRef(false);
  const focusNextCheckoutField = () => {
    const flag = flagPendingRef.current;
    flagPendingRef.current = false;
    const id = readiness.next?.id;
    if (!id) return;
    if (id === "cart") { openModal("cart"); return; }
    if (id === "schedule") { scheduleSectionRef.current?.scrollIntoView({ block: "center", behavior: "smooth" }); return; }
    if (["district", "street", "number", "cep"].includes(id)) setAddressEditorOpen(true);
    if (id === "cep") setCepExpanded(true);
    window.requestAnimationFrame(() => {
      const ref = id === "name" ? r35NameRef : id === "phone" ? r35PhoneRef
        : id === "district" ? districtInputRef : id === "street" ? r35StreetRef
        : id === "number" ? numberInputRef : null;
      const field = ref?.current ?? (id === "cep" ? document.querySelector<HTMLInputElement>('input[autocomplete="postal-code"]') : null);
      if (flag) flagField(field);
      else field?.focus();
    });
  };
  // R36: feedback read-only para a revisao, sem modificar o POST nem a idempotencia.
  const finalReview = inspectCheckoutReviewSafety({
    hasItems:items.length > 0, personalReady:nameReady && phoneReady,
    addressReady, pickup:isPickup, scheduleRequired:shopClosed || wantsSchedule,
    scheduleSelected:Boolean(scheduledFor), online:isOnline,
    uncertain:orderOutcomeUncertain,
  });
  useEffect(()=>{if(pickupOnly&&chosenDeliveryMode!=="pickup"){setStep(1);setFallbackWhatsAppUrl("");}},[pickupOnly,chosenDeliveryMode]);
  useEffect(()=>{if(maintenance){setWantsSchedule(false);setScheduledFor("");setScheduleSlots([]);setFallbackWhatsAppUrl("");}},[maintenance]);
  const [referenceOpen,setReferenceOpen]=useState(false);
  const [noteOpen,setNoteOpen]=useState(false);
  const [noticesOpen,setNoticesOpen]=useState(false);
  const readableCartSnapshot=()=>{
    const cart=useCartStore.getState().items;
    if(!inspectLegacyCartForUnitDraft(cart).safe)return null;
    return JSON.stringify(cart.map(item=>({id:item.cartId,quantity:item.quantity,price:item.price,addons:item.selectedAddons,observation:item.observation})));
  };
  const recoverAttempt=async(selectedKey?:string)=>{
    if(submittingRef.current||!scopeMatches())return;
    const key=selectedKey||orderAttemptRef.current||existingCheckoutFence(orderAttemptStorageKey)?.key;
    if(selectedKey&&!listCheckoutFences(orderAttemptStorageKey).some(e=>e.key===selectedKey))return;
    if(!key){setErrorMessage("Volte à sessão original para conferir esta tentativa.");return;}
    submittingRef.current=true;setLoading(true);
    try{
      const result=await resolveCheckoutAttempt(key,currentUser?"google":"guest",currentUser?.uid??null);
      if(!scopeMatches())return;
      if(result.outcome!=="found"){setOrderOutcomeUncertain(true);setErrorMessage("Ainda não foi possível confirmar esta tentativa. Você pode tentar novamente com os dados originais, sem gerar outro pedido.");return;}
      if(!currentUser){
        if(!result.receipt||!rememberGuestOrder({...result.receipt,id:result.orderId,trackingKey:key})){setErrorMessage("Pedido #"+result.orderId.slice(-8).toUpperCase()+" confirmado. Não foi possível salvar o comprovante neste aparelho. Guarde a referência; sua tentativa foi preservada.");return;}
      }
      // Só consumir um carrinho se o recibo pertence ao mesmo snapshot e sessão.
      const recoveredCartCleared=await clearRecoveredCheckoutCart(orderAttemptStorageKey,key,readableCartSnapshot,scopeMatches,clearCart);
      if(!scopeMatches())return;
      if(recoveredCartCleared)clearCheckoutDraft(currentUser?.uid??null);
      if(orderAttemptRef.current===key){clearOrderAttempt();}else{releaseCheckoutFence(orderAttemptStorageKey,key);setPendingAttempts(listCheckoutFences(orderAttemptStorageKey));}
      // Uma compra anterior de outro snapshot mantém carrinho e rascunho atuais.
      setOrderOutcomeUncertain(listCheckoutFences(orderAttemptStorageKey).length>0);setErrorMessage("");
      openModal("orders",{orderId:result.orderId,tab:"active"});
    }finally{submittingRef.current=false;setLoading(false)}
  };

  return { ...m, focusCheckoutIssue, cashValue, flagPendingRef, focusNextCheckoutField, finalReview, referenceOpen, setReferenceOpen, noteOpen, setNoteOpen, noticesOpen, setNoticesOpen, recoverAttempt };
}
