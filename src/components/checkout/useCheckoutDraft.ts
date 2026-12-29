"use client";

/** Consulta de frete, identidade do convidado, rascunho e recuperação de tentativa anterior. */
import { DROPOFF_PLACES } from "@/lib/orderAgreement";
import { useEffect } from "react";
import { saveGuestIdentity, readGuestIdentity } from "@/lib/guestContinuity";
import { inspectDistrict, normalizeDistrict, matchDeliveryRate } from "@/lib/addressIntelligence";
import { listCheckoutFences, readLegacyCheckoutAttempt } from "@/lib/checkoutAttemptFence";
import { getCommercialSettings } from "@/lib/commercialSettings";
import { type CheckoutDraft, checkoutDraftAgeMinutes, migrateGuestCheckoutDraft, readCheckoutDraft, takePreferredDeliveryMode, saveCheckoutDraft } from "@/lib/checkoutDraft";
import { getDeliveryTableCached, money } from "@/components/checkout/checkoutShared";
import type { useCheckoutPricing } from "@/components/checkout/useCheckoutPricing";

export function useCheckoutDraft(m: ReturnType<typeof useCheckoutPricing>) {
  const { items, currentUser, scopeMatches, customerEditingRef, orderAttemptRef, dropoff, setDropoff, setPendingAttempts, couponCodeRef, deliveryFeeRequestRef, orderAttemptStorageKey, step, setStep, chosenDeliveryMode, setDeliveryMode, customerName, setCustomerName, userPhone, setUserPhone, cep, setCep, rua, setRua, bairro, setBairro, numero, setNumero, complemento, setComplemento, referencia, setReferencia, setManualMode, setAddressEditorOpen, setDeliveryFee, setDeliveryStatus, setConfirmedFeeDistrict, setConfiguredDistricts, method, setMethod, pixMoment, setPixMoment, troco, setTroco, orderObservation, setOrderObservation, receiveOrderEmail, setReceiveOrderEmail, emailChoiceExplicit, setEmailChoiceExplicit, couponCode, setCouponCode, reapplyCouponRef, manualAppliedCouponCode, setCommercialSettings, setErrorMessage, setOrderOutcomeUncertain, deliveryMode, scheduledFor, setScheduledFor, setWantsSchedule, setDraftRecovered, setDraftRecoveredAge, draftHydratedRef, guestDraftOffer, setGuestDraftOffer, setGuestDraftError, isPickup, addressReady, phoneReady, nameReady } = m;
  // R54: somente apresentacao. Identificadores e tabela comercial nao mudam.
  const displayDistrict = (value: string) => value.trim().toLocaleLowerCase("pt-BR")
    .replace(/(^|[\s-])([a-zà-ÿ])/g, (_whole, separator: string, letter: string) => separator + letter.toLocaleUpperCase("pt-BR"));
  // DFL-R23-ADDRESS-FEEDBACK
  // DFL-R24-SAFE-WHATSAPP
  const calculateDeliveryFee = async (district: string) => {
    const requestId = ++deliveryFeeRequestRef.current;
    setConfirmedFeeDistrict("");
    if (!inspectDistrict(district).valid) {
      setDeliveryStatus("Bairro incompleto. Selecione a sugestão ou informe o nome completo.");
      return;
    }

    try {
      const { list, defaultFee: configuredDefaultFee } = await getDeliveryTableCached();
      if (requestId !== deliveryFeeRequestRef.current) return;
      setConfiguredDistricts(list.map(item => String(item.nome ?? "")).filter(Boolean));
      setConfirmedFeeDistrict(normalizeDistrict(district));
      if (!list.length) {
        setDeliveryFee(configuredDefaultFee);
        setDeliveryStatus("Não há bairros configurados na tabela. A taxa será validada antes de registrar o pedido.");
        return;
      }
      const found = matchDeliveryRate(district, list);

      const rate = Number(found?.taxa);
      if (found && Number.isFinite(rate) && rate >= 0) {
        setDeliveryFee(rate);
        setDeliveryStatus(`Taxa de referência para ${displayDistrict(found.nome || district)}: ${money(rate)}.`);
      } else {
        setDeliveryFee(configuredDefaultFee);
        setDeliveryStatus("Não encontramos esse bairro na tabela de entrega. Confira o nome ou escolha uma sugestão. O valor exibido ainda precisa de confirmação.");
      }
    } catch (error) {
      if (requestId !== deliveryFeeRequestRef.current) return;
      console.error("Erro ao buscar taxas", error);
      setConfirmedFeeDistrict("");
      setDeliveryStatus("Não conseguimos consultar as taxas agora. Seu endereço foi preservado; tente novamente antes de confirmar.");
    }
  };
  const retryFreight=async()=>{if(isPickup)return;await Promise.allSettled([getCommercialSettings().then(setCommercialSettings),calculateDeliveryFee(bairro)]);};
  useEffect(() => {
    if (currentUser || !nameReady || !phoneReady) return;
    const timer = window.setTimeout(() => {
      const completeAddress = chosenDeliveryMode === "delivery" && addressReady;
      saveGuestIdentity({
        name: customerName.trim(), phone: userPhone.trim(), lastDeliveryMode: chosenDeliveryMode, paymentPreference: method,
        ...(completeAddress ? { cep: cep.trim(), street: rua.trim(), number: numero.trim(), district: bairro.trim(), complement: complemento.trim(), reference: referencia.trim() } : {}),
      });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [currentUser, nameReady, phoneReady, addressReady, customerName, userPhone, deliveryMode, method, cep, rua, numero, bairro, complemento, referencia]);
  useEffect(() => { let alive=true;void getCommercialSettings().then(value=>{if(alive)setCommercialSettings(value)}).catch(()=>{});return()=>{alive=false}; }, []);
  const hydrateDraft=(draft:CheckoutDraft)=>{
    customerEditingRef.current = true;

    setStep(draft.step === 2 && (draft.deliveryMode === "pickup" || inspectDistrict(draft.bairro).valid) ? 2 : 1);
    setDeliveryMode(draft.deliveryMode);
    setCustomerName(draft.customerName || "");
    setUserPhone(draft.userPhone || "");
    setCep(draft.cep || "");
    setRua(draft.rua || "");
    setBairro(draft.bairro || "");
    setNumero(draft.numero || "");
    setComplemento(draft.complemento || "");
    setReferencia(draft.referencia || "");
    setMethod(draft.method);
    setPixMoment(draft.method === "pix" && draft.pixMoment === "antecipado" ? "antecipado" : "entrega");
    setTroco(draft.troco || "");
    setOrderObservation(draft.orderObservation || "");
    setDropoff(DROPOFF_PLACES.find(p => p.value === draft.dropoff)?.value ?? "");
    // Rascunhos antigos gravavam o antigo default (true) sem escolha: só uma escolha explícita registrada reativa o e-mail.
    const restoredEmail=draft.receiveOrderEmail===true&&draft.receiveOrderEmailExplicit===true;
    setReceiveOrderEmail(restoredEmail);setEmailChoiceExplicit(draft.receiveOrderEmailExplicit===true);
    // Só volta o cupom que chegou a valer; um código recusado não reaparece preenchido.
    const recoveredCoupon = draft.couponApplied === false ? "" : (draft.couponCode || "").toUpperCase();
    couponCodeRef.current = recoveredCoupon;
    setCouponCode(recoveredCoupon);
    reapplyCouponRef.current = draft.couponApplied ? recoveredCoupon : "";
    // Horário que já passou não volta do rascunho: o cliente escolhe outro.
    const draftSchedule = draft.scheduledFor && !(Date.parse(draft.scheduledFor) < Date.now()) ? draft.scheduledFor : "";
    setScheduledFor(draftSchedule);
    // Sem isto o horário aparecia na tela, mas o pedido seguia como imediato.
    if (draft.scheduledFor) setWantsSchedule(true);

    if (draft.rua || draft.bairro) {
      setManualMode(true);
      setAddressEditorOpen(!inspectDistrict(draft.bairro).valid);
    }

    if (draft.bairro) {
      void calculateDeliveryFee(draft.bairro);
    }

    setDraftRecoveredAge(checkoutDraftAgeMinutes(draft));
    setDraftRecovered(true);
  };
  const importGuestDraft=()=>{
    if(!currentUser||!scopeMatches())return;
    const result=migrateGuestCheckoutDraft(currentUser.uid,true);
    if(result!=="imported"){setGuestDraftError(result==="conflict"?"Sua conta já tem um rascunho. O rascunho convidado foi preservado.":"Não foi possível recuperar o rascunho. Nada foi descartado.");return;}
    const imported=readCheckoutDraft(currentUser.uid);
    if(!imported){setGuestDraftError("Não conseguimos conferir o rascunho recuperado.");return;}
    setGuestDraftOffer(false);setGuestDraftError("");hydrateDraft(imported);
  };
  useEffect(() => {
    if (draftHydratedRef.current) return;

    const draft = readCheckoutDraft(currentUser?.uid || null);
    if(currentUser?.uid&&!draft&&readCheckoutDraft(null))setGuestDraftOffer(true);
    if (!currentUser) {
      const local = readGuestIdentity();
      if (local) {
        setCustomerName(local.name || ""); setUserPhone(local.phone || "");
        setDeliveryMode(local.lastDeliveryMode || "delivery"); if (local.paymentPreference) setMethod(local.paymentPreference);
        if (local.street && local.number && local.district) {
          setCep(local.cep || ""); setRua(local.street); setNumero(local.number); setBairro(local.district);
          setComplemento(local.complement || ""); setReferencia(local.reference || ""); setManualMode(true); setAddressEditorOpen(!inspectDistrict(local.district).valid);
        }
      }
    }
    draftHydratedRef.current = true;

    if (draft && items.length > 0) hydrateDraft(draft);
    // Retirada ou entrega escolhida na conversa com o Bão vale sobre o rascunho; a etapa volta ao começo se mudou.
    const preferred = takePreferredDeliveryMode();
    if (preferred) { setDeliveryMode(preferred); if (preferred !== draft?.deliveryMode) setStep(1); }
  // O draft deve ser hidratado uma única vez por abertura.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.uid]);
  useEffect(() => {
    if (!draftHydratedRef.current || items.length === 0 || guestDraftOffer) return;

    const timer = window.setTimeout(() => {
      saveCheckoutDraft(currentUser?.uid || null, {
        step,
        deliveryMode: chosenDeliveryMode,
        customerName,
        userPhone,
        cep,
        rua,
        bairro,
        numero,
        complemento,
        referencia,
        method,
        pixMoment,
        troco,
        orderObservation,
        receiveOrderEmail,
        receiveOrderEmailExplicit: emailChoiceExplicit,
        couponCode: manualAppliedCouponCode || reapplyCouponRef.current || "",
        couponApplied: Boolean(manualAppliedCouponCode || reapplyCouponRef.current),
        dropoff,
        scheduledFor,
      });
    }, 180);

    return () => window.clearTimeout(timer);
  }, [
    manualAppliedCouponCode,
    currentUser?.uid,
    items.length,
    guestDraftOffer,
    step,
    chosenDeliveryMode,
    customerName,
    userPhone,
    cep,
    rua,
    bairro,
    numero,
    complemento,
    referencia,
    method,
    pixMoment,
    troco,
    orderObservation,
    receiveOrderEmail,
    emailChoiceExplicit,
    couponCode,
    scheduledFor,
  , dropoff]);
  useEffect(() => {
    if (
      !orderAttemptStorageKey ||
      typeof window === "undefined"
    ) {
      return;
    }

    try {
      const journal=listCheckoutFences(orderAttemptStorageKey);setPendingAttempts(journal);
      const pending=readLegacyCheckoutAttempt(orderAttemptStorageKey);
      orderAttemptRef.current=pending??journal.at(-1)?.key??"";
      if(journal.length||pending){
        setOrderOutcomeUncertain(true);
        setErrorMessage("Uma tentativa anterior precisa ser conferida. Use Conferir tentativa ou repita somente com os dados originais.");
      }
    } catch {}
  }, [orderAttemptStorageKey]);

  return { ...m, calculateDeliveryFee, retryFreight, importGuestDraft };
}
