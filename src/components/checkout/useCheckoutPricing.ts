"use client";

/** Valores e prontidão: frete, cupom vigente, total e o que ainda falta. */
import { roundMoney } from "@/lib/money";
import { couponBaseNote } from "@/lib/couponPolicy";
import { preferredWindows, DROPOFF_PLACES } from "@/lib/orderAgreement";
import { useMemo, useEffect } from "react";
import { couponEvidenceMatches } from "@/lib/cartCommercialEvidence";
import { inspectCheckoutReadiness } from "@/lib/checkoutReadiness";
import { phoneDigitsBR, phoneToE164BR } from "@/lib/userProfile";
import { normalizeDistrict, inspectDistrict } from "@/lib/addressIntelligence";
import { streetNeedsClarification } from "@/lib/streetNameSafety";
import { rewardDiscount } from "@/lib/rewards";
import { projectDeliveryBenefit } from "@/lib/one/deliveryBenefit";
import { money, getDeliveryTableCached } from "@/components/checkout/checkoutShared";
import type { useCheckoutForm } from "@/components/checkout/useCheckoutForm";

export function useCheckoutPricing(m: ReturnType<typeof useCheckoutForm>) {
  const { items, getCartTotal, currentUser, dropoff, preferredWindow, agreementOpen, couponRequestRef, manualRewardOwnerRef, customerName, userPhone, cep, rua, bairro, numero, deliveryFee, confirmedFeeDistrict, configuredDistricts, setConfiguredDistricts, manualAppliedCouponCode, manualAppliedRewardId, manualDiscount, manualEvidence, couponBase, linked, setCouponChecking, commercialSettings, shopClosed, deliveryMode, scheduledFor, wantsSchedule } = m;
  const isScheduledOrderNow = shopClosed || wantsSchedule;
  const windowOptions = useMemo(() => agreementOpen ? preferredWindows(new Date()).map(w => ({ value: `${w.from}-${w.to}`, label: `${w.from} às ${w.to}` })) : [], [agreementOpen]);
  const agreementPayload = () => {
    const [from, to] = preferredWindow.split("-");
    return { ...(dropoff ? { dropoff } : {}), ...(from && to ? { window: { from, to } } : {}) };
  };
  const agreementSummary = [DROPOFF_PLACES.find(p => p.value === dropoff)?.label, !isScheduledOrderNow && preferredWindow ? `${preferredWindow.replace("-", " às ")} (preferência)` : ""].filter(Boolean).join(" · ");
  const subtotal = getCartTotal();
  const isPickup = deliveryMode === "pickup";
  const quoteConfirmed=Boolean(commercialSettings&&confirmedFeeDistrict&&confirmedFeeDistrict===normalizeDistrict(bairro));
  const benefit=projectDeliveryBenefit(commercialSettings,subtotal,{mode:deliveryMode,district:bairro,quoteConfirmed,referenceFee:deliveryFee});
  const freeThreshold=benefit.threshold;
  const freightConfirmed=isPickup||benefit.fee!==null;
  const hasFreeDelivery=benefit.state==="threshold";
  const missingForFreeDelivery=benefit.missing??0;
  const finalFee=benefit.fee??deliveryFee;
  const linkedDiscount = linked.reward ? rewardDiscount(linked.reward, subtotal) : 0;
  const manualOwnerValid = (!manualAppliedRewardId || manualRewardOwnerRef.current === currentUser?.uid)&&couponEvidenceMatches(manualEvidence,currentUser?.uid??"",subtotal);
  const manualReviewNeeded=Boolean(manualAppliedCouponCode&&!manualOwnerValid&&!linked.reward);
  useEffect(()=>{couponRequestRef.current++;setCouponChecking(false);},[currentUser?.uid,subtotal]);
  useEffect(()=>()=>{couponRequestRef.current++;},[]);
  const appliedCouponCode = linked.reward ? (linkedDiscount > 0 ? linked.reward.code : "") : manualOwnerValid ? manualAppliedCouponCode : "";
  const appliedRewardId = linked.reward ? (linkedDiscount > 0 ? linked.reward.id : "") : manualOwnerValid ? manualAppliedRewardId : "";
  const discount = linked.reward ? linkedDiscount : manualOwnerValid ? manualDiscount : 0;
  const safeDiscount = Math.min(Math.max(0, discount), subtotal);
  const discountBaseNote = !linked.reward && manualOwnerValid && safeDiscount > 0 ? couponBaseNote(couponBase, subtotal) : "";
  const linkedMessage = linked.code ? linked.loading ? "Consultando seu benefício…" : linked.error ? "Não foi possível validar o benefício. Confira a conexão ou remova-o para continuar." : !currentUser ? "Entre com sua conta para aproveitar o benefício recebido." : !linked.reward ? "Benefício não disponível nesta conta. Confira se entrou com a conta correta." : linkedDiscount > 0 ? `${money(linkedDiscount)} de benefício aplicado automaticamente.` : `Este benefício exige pedido mínimo de ${money(linked.reward.minOrder)}.` : "";
  const total = roundMoney(Math.max(0, subtotal + finalFee - safeDiscount));
  const phoneDigits = phoneDigitsBR(userPhone);
  // R27: a tabela de frete já está em cache; recompute sugestões apenas se o bairro ou a tabela mudar.
  const districtInspection = useMemo(() => inspectDistrict(bairro, configuredDistricts), [bairro, configuredDistricts]);
  const districtSuggestions = districtInspection.suggestions;
  const districtKnownToTable = configuredDistricts.some(name => normalizeDistrict(name) === normalizeDistrict(bairro));
  /** Bairro fora da tabela: a taxa padrão entra na conta, mas a tela não a apresenta como fechada. */
  const feeProvisional = !isPickup && freightConfirmed && finalFee > 0 && !districtKnownToTable;
  // R38: busca a tabela em cache somente quando o cliente abre a lista.
  // Se a consulta falhar, o preenchimento manual e a lista referencial continuam disponiveis.
  const openDistrictCatalog = () => {
    if (isPickup) return;
    void getDeliveryTableCached().then(({ list }) => {
      setConfiguredDistricts(list.map(item => String(item.nome ?? "")).filter(Boolean));
    }).catch(() => { /* nenhum bloqueio ou taxa inventada */ });
  };
  const addressReady = isPickup || Boolean((cep.replace(/\D/g, "").length === 0 || cep.replace(/\D/g, "").length === 8) && rua.trim().length >= 4 && !streetNeedsClarification(rua) && numero.trim() && districtInspection.valid);
  const phoneReady = Boolean(phoneToE164BR(userPhone));
  const nameReady = customerName.trim().length >= 2;
  const canAdvance = nameReady && phoneReady && addressReady && items.length > 0;
  // R34: checklist informativo, sem substituir validacao nem calculo comercial.
  const readiness = useMemo(() => inspectCheckoutReadiness({
    pickup: isPickup, name: customerName, phone: userPhone,
    district: bairro, districtValid: districtInspection.valid, street: rua,
    number: numero, cep, hasItems: items.length > 0,
    scheduleRequired: shopClosed || wantsSchedule, scheduleSelected: Boolean(scheduledFor),
  }), [isPickup, customerName, userPhone, bairro, districtInspection.valid, rua, numero, cep, items.length, shopClosed, wantsSchedule, scheduledFor]);

  return { ...m, isScheduledOrderNow, windowOptions, agreementPayload, agreementSummary, subtotal, isPickup, benefit, freeThreshold, freightConfirmed, feeProvisional, hasFreeDelivery, missingForFreeDelivery, finalFee, manualReviewNeeded, appliedCouponCode, appliedRewardId, safeDiscount, discountBaseNote, linkedMessage, total, phoneDigits, districtInspection, districtSuggestions, districtKnownToTable, openDistrictCatalog, addressReady, phoneReady, nameReady, canAdvance, readiness };
}
