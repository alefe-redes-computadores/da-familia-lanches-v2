"use client";

/** Envio do pedido: uma única autoridade de gravação. */
import { rememberCoupon } from "@/lib/couponCart";
import { addressKey } from "@/lib/savedAddresses";
import { noteBaoOrder } from "@/lib/baoSignalClient";
import { reloadPublicCatalog } from "@/lib/publicCatalogClient";
import { readCampaignOrigin, clearCampaignOrigin } from "@/lib/commercialLinks";
import { saveGuestIdentity, rememberGuestOrder } from "@/lib/guestContinuity";
import { serverTimestamp } from "firebase/firestore";
import { useCartStore } from "@/store/cart.store";
import { inspectLegacyCartForUnitDraft } from "@/lib/comboUnitCartDraft";
import { saveUserProfile, type SavedAddress, saveUserAddresses } from "@/lib/userProfile";
import { createCustomerOrder } from "@/lib/orderRepository";
import { getCheckoutStoreAccess } from "@/lib/shopStatus";
import { setRetentionIntent } from "@/lib/customerEmail/retentionIntent";
import { canOfferManualOrderFallback } from "@/lib/checkoutFallbackSafety";
import { orderOutcomeNeedsReview } from "@/lib/orderOutcomeRecovery";
import { resolveCheckoutAttempt } from "@/lib/checkoutAttemptResolver";
import { checkoutCartDigest, listCheckoutFences, createCheckoutAttemptKey, reserveCheckoutFence, existingCheckoutFence, readLegacyCheckoutAttempt, hasUnresolvedCheckoutFence } from "@/lib/checkoutAttemptFence";
import { businessWhatsAppUrl } from "@/lib/businessContact";
import { buildOrderWhatsAppMessage } from "@/lib/orderWhatsApp";
import { haptic } from "@/lib/haptics";
import { clearCheckoutDraft } from "@/lib/checkoutDraft";
import { type OrderScheduleSlot, getOrderScheduleSlots, scheduleHumanLabel } from "@/lib/orderScheduling";
import { money } from "@/components/checkout/checkoutShared";
import type { useCheckoutReview } from "@/components/checkout/useCheckoutReview";

export function useCheckoutSubmit(m: ReturnType<typeof useCheckoutReview>) {
  const { openModal, items, clearCart, currentUser, scopeMatches, profile, profileConfirmed, submittingRef, orderAttemptRef, independentCartRef, setPendingAttempts, setSeparatePurchaseOffer, orderAttemptStorageKey, rememberOrderAttempt, clearOrderAttempt, setStep, setLoading, chosenDeliveryMode, customerName, userPhone, cep, rua, bairro, numero, complemento, referencia, setManualMode, setAddressEditorOpen, selectedAddressId, setSelectedAddressId, method, pixMoment, troco, orderObservation, receiveOrderEmail, emailEligible, setAppliedCouponCode, setAppliedRewardId, setDiscount, linked, setCouponMessage, couponChecking, setErrorMessage, setFallbackWhatsAppUrl, setOrderOutcomeUncertain, shopClosed, setShopClosed, setOperationMode, setTestOrderAccess, deliveryMode, setScheduleSlots, scheduledFor, setScheduledFor, wantsSchedule, setScheduleLoading, setScheduleError, setIsOnline, draftRecovered, guestDraftOffer, agreementPayload, subtotal, isPickup, freightConfirmed, finalFee, manualReviewNeeded, appliedCouponCode, appliedRewardId, safeDiscount, total, phoneDigits, districtInspection, addressReady, phoneReady, nameReady, retryFreight, focusCheckoutIssue, cashValue } = m;
  const finishOrder = async (consentChoice: boolean) => {
    if(submittingRef.current||!scopeMatches()) return;
    if(guestDraftOffer){setErrorMessage("Escolha se deseja recuperar o rascunho convidado ou usar os dados da conta.");return;}
    if (!freightConfirmed) {setErrorMessage("Confira a taxa de entrega antes de confirmar. Sua sacola foi preservada.");void retryFreight();return;}
    if(couponChecking||manualReviewNeeded){setErrorMessage("Confira novamente o cupom ou remova-o antes de finalizar.");return;}
    if (linked.code && currentUser && (linked.loading || linked.error)) { setErrorMessage("Aguarde a validação do benefício ou remova-o antes de finalizar."); return; }
    // R239: inspeção do carrinho BRUTO, antes de criar tentativa ou chamar a API.
    if (!inspectLegacyCartForUnitDraft(items).safe ||
        !inspectLegacyCartForUnitDraft(useCartStore.getState().items).safe) {
      setErrorMessage("Há personalização individual ainda não habilitada nesta sacola. Volte à sacola e remova apenas o item experimental antes de finalizar.");
      return;
    }
    if(!navigator.onLine){
      setIsOnline(false);
      setErrorMessage("Você está sem internet. Sua sacola continua salva neste aparelho; reconecte para registrar o pedido.");
      return;
    }
    // Preserve o carrinho caso o cliente o altere durante a confirmacao.
    const submittedCart = JSON.stringify(items.map(item => ({
      id: item.cartId, quantity: item.quantity, price: item.price,
      addons: item.selectedAddons, observation: item.observation,
    })));
    const clearConfirmedCart = () => {
      // Mesmo se o carrinho mudar durante o POST, nunca apagar instruções experimentais.
      if (!inspectLegacyCartForUnitDraft(useCartStore.getState().items).safe) return false;
      const currentCart = JSON.stringify(useCartStore.getState().items.map(item => ({
        id: item.cartId, quantity: item.quantity, price: item.price,
        addons: item.selectedAddons, observation: item.observation,
      })));
      if (submittedCart !== currentCart) return false;
      clearCart();
      rememberCoupon("");
      return true;
    };
    submittingRef.current=true;
    setErrorMessage("");
    setFallbackWhatsAppUrl("");
    setOrderOutcomeUncertain(false);
    if (items.length === 0) {
      submittingRef.current=false;
      setErrorMessage("Sua sacola está vazia.");
      return;
    }
    if (!nameReady) {
      submittingRef.current=false;
      setStep(1);
      setErrorMessage("Informe seu nome para o pedido.");
      return;
    }
    if (!phoneReady) {
      submittingRef.current=false;
      setStep(1);
      setErrorMessage("Informe um WhatsApp válido com DDD.");
      return;
    }
    if (!addressReady) {
      submittingRef.current=false;
      setStep(1);
      setErrorMessage(!isPickup && !bairro.trim() ? "Falta informar o bairro da entrega. Preencha o campo Bairro." : !districtInspection.valid && !isPickup ? "Informe o nome completo do bairro para entrega." : !numero.trim() ? "Falta o número da entrega. Complete o endereço para continuar." : "Complete o bairro, a rua e o número. O CEP é opcional.");
      if (!isPickup && !districtInspection.valid) setManualMode(true);
      setAddressEditorOpen(true); focusCheckoutIssue(!isPickup && !districtInspection.valid ? "district" : "address");
      return;
    }
    if (method === "dinheiro" && Number.isNaN(cashValue)) {
      submittingRef.current=false;
      setErrorMessage("Escreva o troco só com o valor, por exemplo 100,00.");
      return;
    }
    if (method === "dinheiro" && cashValue !== null && cashValue < total) {
      submittingRef.current=false;
      setErrorMessage(`O valor para troco precisa ser pelo menos ${money(total)}.`);
      return;
    }

    // R3: um HTTP 201/200 ja e compromisso confirmado. Erros locais posteriores
    // nunca podem virar uma mensagem de "pedido nao registrado".
    let confirmedOrderId: string | null = null;
    let confirmedPixKey: string | undefined;
    let newFence=false;
    setLoading(true);
    try {
      const { status: shopStatus, testAccess } = await getCheckoutStoreAccess(currentUser?.email, true);
      setOperationMode(shopStatus.mode||"");setTestOrderAccess(testAccess);
      if(shopStatus.mode==="test_open"&&(!testAccess||wantsSchedule)){setErrorMessage("Loja em manutenção. Pedidos e agendamentos públicos indisponíveis.");setStep(1);return;}
      if(shopStatus.mode==="platforms_pickup_only"&&!isPickup){setOperationMode("platforms_pickup_only");setStep(1);setErrorMessage("Hoje o Site aceita somente retirada. Confira a modalidade e o novo total antes de confirmar.");return;}
      const isClosed = !shopStatus.isOpen && !testAccess;
      setShopClosed(isClosed);
      const selectedSchedule = isClosed || wantsSchedule ? scheduledFor : "";
      const isScheduledOrder = isClosed || wantsSchedule;
      if (isScheduledOrder && selectedSchedule) {
        let latestSlots: OrderScheduleSlot[];
        try {
          latestSlots = await getOrderScheduleSlots();
        } catch {
          setStep(1);
          setScheduleError("Não conseguimos confirmar as vagas agora. Tente novamente.");
          setErrorMessage("Não foi possível validar o horário. Sua sacola foi preservada.");
          return;
        }
        setScheduleSlots(latestSlots);
        if (!latestSlots.some(slot => slot.value === selectedSchedule && !slot.disabled)) {
          setScheduledFor("");
          setStep(1);
          setErrorMessage("O horário selecionado não está mais disponível. Escolha outro horário.");
          return;
        }
      }
      if (isScheduledOrder && !selectedSchedule) { setStep(1); setErrorMessage("Escolha o dia e o horário do seu pedido."); focusCheckoutIssue("schedule"); submittingRef.current=false; setLoading(false); return; }
      if(!scopeMatches())return;
      const finalAddress = isPickup
        ? "Retirada no local"
        : `${rua.trim()}, ${numero.trim()} - ${bairro.trim()}${complemento.trim() ? ` (${complemento.trim()})` : ""}${referencia.trim() ? ` · Ref.: ${referencia.trim()}` : ""}`;

      const attemptCampaignOrigin = readCampaignOrigin();
      const cartDigest=await checkoutCartDigest(JSON.stringify({ cart: submittedCart, deliveryFee: finalFee, campaignOrigin: attemptCampaignOrigin || null }));if(!scopeMatches())return;
      const journal=listCheckoutFences(orderAttemptStorageKey);
      const matching=journal.find(e=>e.cart===cartDigest);
      const legacyKey=journal.length===0?orderAttemptRef.current:"";
      const key=matching?.key||legacyKey||createCheckoutAttemptKey();
      const independent=independentCartRef.current===cartDigest;
      const fence=reserveCheckoutFence(orderAttemptStorageKey,key,cartDigest,independent);
      if(fence!=="reserved"){
        setSeparatePurchaseOffer(fence==="original_cart"&&!matching?cartDigest:null);
        setOrderOutcomeUncertain(true);setErrorMessage(fence==="other_scope"?"Esta sacola tem uma tentativa em outra sessão. Volte à sessão original e confira o pedido antes de confirmar novamente.":"A sacola mudou. Confira a compra anterior ou confirme que deseja fazer uma compra diferente.");return;
      }
      independentCartRef.current="";setSeparatePurchaseOffer(null);
      newFence=!matching&&!legacyKey;
      if(orderAttemptRef.current!==key)rememberOrderAttempt(key);
      setPendingAttempts(listCheckoutFences(orderAttemptStorageKey));
      if (!currentUser) {
        const guestOrder = {
          clientRequestId: orderAttemptRef.current, userId: null, userName: customerName.trim() || "Cliente", userEmail: "", userPhone: userPhone.trim(),
          itens: items, subtotal, taxaEntrega: finalFee, desconto: safeDiscount, cupom: safeDiscount > 0 && appliedCouponCode ? appliedCouponCode : null, rewardId: null, total,
          metodoPagamento: method, ...(method === "pix" ? { pixMoment } : {}), trocoPara: method === "dinheiro" ? (troco.trim() || null) : null, observacao: orderObservation.trim() || null, agreement: agreementPayload(),
          endereco: finalAddress, tipoEntrega: deliveryMode, status: isScheduledOrder ? "Agendado" : "Pendente", isAgendamento: isScheduledOrder,
          scheduledFor: isScheduledOrder ? selectedSchedule : null, scheduledLabel: isScheduledOrder ? scheduleHumanLabel(selectedSchedule) : null, scheduleWindowMinutes: isScheduledOrder ? 30 : null,
          whatsappNotificationsConsent: consentChoice,
          orderEmailRequested: false,
          sourceSystem: "dfl_site", orderSchemaVersion: 3, customerMode: "guest", checkoutChannel: "site", handoffChannel: "whatsapp", recoveredCheckout: draftRecovered, campaignOrigin: attemptCampaignOrigin,
          customerSnapshot: { id: "", name: customerName.trim() || "Cliente", email: "", phone: userPhone.trim(), phoneE164: `+55${phoneDigits}` },
          deliverySnapshot: isPickup ? null : { cep: cep.trim(), street: rua.trim(), number: numero.trim(), district: bairro.trim(), complement: complemento.trim(), reference: referencia.trim() },
        };
        const created=await createCustomerOrder({ userId: null, order: guestOrder, subtotal, discount: safeDiscount > 0 && appliedCouponCode ? { code: appliedCouponCode, rewardId: null, expectedDiscount: safeDiscount } : null });
        confirmedOrderId = created.id; confirmedPixKey = created.pixKey;
        const guestMessage=buildOrderWhatsAppMessage({pixMoment,registered:true,orderId:created.id,customerName:customerName.trim()||"Cliente",phone:userPhone.trim(),items:items.map((item)=>({quantity:item.quantity,name:item.name,price:item.price,addons:item.selectedAddons?.map((addon)=>addon.name)??[],observation:item.observation})),deliveryMode,address:isPickup?"Retirada no balcão":finalAddress,district:bairro.trim(),complement:complemento.trim(),reference:referencia.trim(),subtotal,deliveryFee:finalFee,discount:safeDiscount,couponCode:appliedCouponCode,total,paymentMethod:method,...(method==="pix"&&pixMoment?{pixMoment}:{}),changeFor:troco,orderObservation,scheduledLabel:isClosed?scheduleHumanLabel(selectedSchedule):undefined});
        const whatsappUrl=businessWhatsAppUrl(guestMessage);
        saveGuestIdentity({name:customerName.trim()||"Cliente",phone:userPhone.trim(),lastDeliveryMode:chosenDeliveryMode,paymentPreference:method,...(isPickup?{}:{cep:cep.trim(),street:rua.trim(),number:numero.trim(),district:bairro.trim(),complement:complemento.trim(),reference:referencia.trim()})});
        const guestSaved=rememberGuestOrder({id:created.id,trackingKey:orderAttemptRef.current,status:isScheduledOrder?"Agendado":"Pendente",paymentMethod:method,...(method==="pix"&&pixMoment?{pixMoment}:{}),...(method==="dinheiro"&&troco.trim()?{changeFor:troco.trim()}:{}),total,deliveryMode,scheduledFor:isScheduledOrder?selectedSchedule:null,scheduledLabel:isScheduledOrder?scheduleHumanLabel(selectedSchedule):null,createdAt:Date.now(),customerName:customerName.trim()||"Cliente",items:items.map(item=>({name:item.name,quantity:item.quantity}))});
        if(!scopeMatches())return;
        const cartCleared = guestSaved?clearConfirmedCart():false; if(guestSaved){clearOrderAttempt();clearCheckoutDraft(null);clearCampaignOrigin();}
        noteBaoOrder();
        openModal("order-success",{orderId:created.id,isScheduled:isScheduledOrder,...(isScheduledOrder?{scheduledLabel:scheduleHumanLabel(selectedSchedule)}:{}),deliveryMode,total,whatsappUrl,paymentMethod:method,...(method==="pix"&&pixMoment?{pixMoment}:{}),changeFor:method==="dinheiro"?cashValue??undefined:undefined,pixKey:method==="pix"?created.pixKey:undefined,cartPreserved:!cartCleared,localReceiptUnavailable:!guestSaved,rescueMessage:guestMessage,campaignOrigin:attemptCampaignOrigin});
        submittingRef.current=false; setLoading(false); return;
      }

      const orderData = {
        clientRequestId: orderAttemptRef.current,
        userId: currentUser.uid,
        userName: customerName.trim() || currentUser?.displayName || "Cliente",
        userEmail: currentUser.email,
        userPhone: userPhone.trim(),
        itens: items,
        subtotal,
        taxaEntrega: finalFee,
        desconto: safeDiscount,
        cupom: safeDiscount > 0 && appliedCouponCode ? appliedCouponCode : null,
        rewardId: appliedRewardId || null,
        total,
        metodoPagamento: method,
        ...(method === "pix" ? { pixMoment } : {}),
        trocoPara: method === "dinheiro" ? (troco.trim() || null) : null,
        observacao: orderObservation.trim() || null,
        agreement: agreementPayload(),
        endereco: finalAddress,
        tipoEntrega: deliveryMode,
        data: serverTimestamp(),
        status: isScheduledOrder ? "Agendado" : "Pendente",
        isAgendamento: isScheduledOrder,
        scheduledFor: isScheduledOrder ? selectedSchedule : null,
        scheduledLabel: isScheduledOrder ? scheduleHumanLabel(selectedSchedule) : null,
        scheduleWindowMinutes: isScheduledOrder ? 30 : null,
        sourceSystem: "dfl_site",
        orderSchemaVersion: 3,
        customerMode: "google",
        checkoutChannel: "site",
        handoffChannel: null,
        recoveredCheckout: draftRecovered,
        campaignOrigin: attemptCampaignOrigin,
        whatsappNotificationsConsent: consentChoice,
        orderEmailRequested: emailEligible&&receiveOrderEmail,
        customerSnapshot: {
          id: currentUser.uid,
          name: customerName.trim() || currentUser?.displayName || "Cliente",
          email: currentUser.email || "",
          phone: userPhone.trim(),
          phoneE164: `+55${phoneDigits}`,
        },
        deliverySnapshot: isPickup ? null : {
          cep: cep.trim(),
          street: rua.trim(),
          number: numero.trim(),
          district: bairro.trim(),
          complement: complemento.trim(),
          reference: referencia.trim(),
        },
      };

      const created = await createCustomerOrder({
        userId: currentUser.uid,
        order: orderData,
        subtotal,
        discount: safeDiscount > 0 && appliedCouponCode ? {
          code: appliedCouponCode,
          rewardId: appliedRewardId || null,
          expectedDiscount: safeDiscount,
        } : null,
      });
      confirmedOrderId = created.id; confirmedPixKey = created.pixKey;
      if(!scopeMatches())return;

      // O perfil e apenas conveniencia. Nao segurar confirmacao esperando Firestore.
      const persistProfileAfterSuccess = async () => {
      try {
        await saveUserProfile(currentUser, { name: customerName, phone: userPhone, cep, street: rua, number: numero, district: bairro, complement: complemento, reference: referencia });
        // Sem a lista lida no servidor, gravar substituiria os endereços salvos por um só.
        if (!isPickup && profileConfirmed) {
          const list=profile?.addresses||[]; const i=list.findIndex(a=>a.id===selectedAddressId); const old=i>=0?list[i]:null;
          const next:SavedAddress={id:selectedAddressId||`address-${Date.now()}`,label:old?.label||(list.length?"Outro":"Casa"),cep:cep.trim(),street:rua.trim(),number:numero.trim(),district:bairro.trim(),complement:complemento.trim(),reference:referencia.trim(),isDefault:old?.isDefault??list.length===0};
          const existing = list.find(a => a.id !== selectedAddressId
             && addressKey(a.district) === addressKey(next.district)
             && addressKey(a.street) === addressKey(next.street)
             && addressKey(a.number) === addressKey(next.number)
             && addressKey(a.complement || "") === addressKey(next.complement || ""));
           if (existing) { setSelectedAddressId(existing.id); }
           else await saveUserAddresses(currentUser,i>=0?list.map((a,n)=>n===i?next:a):(list.length<3?[...list,next]:list));
        }

      } catch (profileError) {
        console.error("Pedido salvo, mas falhou ao atualizar o perfil do cliente", profileError);
      }
      };

      const whatsappMessage = buildOrderWhatsAppMessage({pixMoment,
        registered: true,
        orderId: created.id,
        customerName: customerName.trim() || currentUser?.displayName || "Cliente",
        phone: userPhone.trim(),
        items: items.map((item) => ({
          quantity: item.quantity,
          name: item.name,
          price: item.price,
          addons: item.selectedAddons?.map((addon) => addon.name) ?? [],
          observation: item.observation,
        })),
        deliveryMode,
        address: isPickup ? "Retirada no balcão" : finalAddress,
        district: bairro.trim(),
        complement: complemento.trim(),
        reference: referencia.trim(),
        subtotal,
        deliveryFee: finalFee,
        discount: safeDiscount,
        couponCode: appliedCouponCode,
        total,
        paymentMethod: method, ...(method === "pix" ? { pixMoment } : {}),
        changeFor: troco,
        orderObservation,
        scheduledLabel: isScheduledOrder ? scheduleHumanLabel(selectedSchedule) : undefined,
      });

      const whatsappUrl = businessWhatsAppUrl(whatsappMessage);

      const cartCleared = clearConfirmedCart();
      clearOrderAttempt();
      clearCampaignOrigin();
      if (linked.reward && appliedRewardId === linked.reward.id && safeDiscount > 0) setRetentionIntent("");
      clearCheckoutDraft(currentUser.uid);

      openModal("order-success", {
        orderId: created.id,
        isScheduled: isScheduledOrder,
        scheduledLabel: isScheduledOrder ? scheduleHumanLabel(selectedSchedule) : undefined,
        deliveryMode,
        total,
        whatsappUrl,
        paymentMethod: method, ...(method === "pix" ? { pixMoment } : {}),
        changeFor: method === "dinheiro" ? cashValue ?? undefined : undefined,
        pixKey: method === "pix" ? created.pixKey : undefined,
        cartPreserved: !cartCleared,
        rescueMessage: whatsappMessage,
        campaignOrigin: attemptCampaignOrigin,
      });
      // Perfil atualizado depois de exibir o comprovante. Rejeicoes ja tratadas no helper.
      void persistProfileAfterSuccess();
    } catch (error) {
      if(!scopeMatches())return;
      if (confirmedOrderId) {
        // Pode falhar um formatador, localStorage ou o WhatsApp DEPOIS do HTTP 201.
        // Nunca dizer que o pedido nao foi salvo nem oferecer um pedido paralelo.
        console.error("[checkout] pedido confirmado, falha local pos-registro", error);
        setOrderOutcomeUncertain(false);
        setFallbackWhatsAppUrl("");
        setErrorMessage("");
        // Sem recibo local de convidado, preserve a chave para consulta posterior.
        try { if(currentUser){clearOrderAttempt(); clearCheckoutDraft(currentUser.uid);} } catch {}
        try {
          openModal("order-success", {
            orderId: confirmedOrderId,
            isScheduled: (shopClosed || wantsSchedule) && Boolean(scheduledFor),
            scheduledLabel: (shopClosed || wantsSchedule) && scheduledFor ? scheduleHumanLabel(scheduledFor) : undefined,
            deliveryMode,
            total,
            whatsappUrl: "",
            paymentMethod: method, ...(method === "pix" ? { pixMoment } : {}),
            pixKey: method === "pix" ? confirmedPixKey : undefined,
            cartPreserved: true,
          });
        } catch {
          setErrorMessage(`Pedido ${confirmedOrderId} confirmado! Consulte Meus Pedidos.`);
        }
        return;
      }
      console.error("Erro ao salvar pedido", error);
      const code = error instanceof Error ? error.message : "";
      // R5: antes de alegar falha, consultar a MESMA tentativa. Nunca enviar outro POST.
      if (orderOutcomeNeedsReview(code) && orderAttemptRef.current) {
        const resolved = await resolveCheckoutAttempt(orderAttemptRef.current, currentUser ? "google" : "guest",currentUser?.uid??null);
        if(!scopeMatches())return;
        if (resolved.outcome === "found") {
          if(!currentUser&&(!resolved.receipt||!rememberGuestOrder({...resolved.receipt,id:resolved.orderId,trackingKey:orderAttemptRef.current}))){setOrderOutcomeUncertain(true);setErrorMessage("Pedido #"+resolved.orderId.slice(-8).toUpperCase()+" confirmado. Não foi possível guardar o comprovante neste aparelho. A tentativa foi preservada.");return;}
          setOrderOutcomeUncertain(false);
          setFallbackWhatsAppUrl("");
          setErrorMessage("");
          const recoveredCartCleared=clearConfirmedCart();
          try { clearOrderAttempt(); if(recoveredCartCleared)clearCheckoutDraft(currentUser?.uid ?? null); } catch {}
          openModal("order-success", {
            orderId: resolved.orderId,
            isScheduled: Boolean(resolved.receipt?.scheduledFor),
            scheduledLabel: resolved.receipt?.scheduledFor ? scheduleHumanLabel(resolved.receipt.scheduledFor) : undefined,
            deliveryMode: resolved.receipt?.deliveryMode,
            total: resolved.receipt?.total,
            whatsappUrl: "",
            cartPreserved: !recoveredCartCleared,
          });
          return;
        }
        // Mesmo not_found e incerto devido a corrida com POST original.
        setOrderOutcomeUncertain(true);
      } else {
        if(newFence)clearOrderAttempt();
        setPendingAttempts(listCheckoutFences(orderAttemptStorageKey));
        setOrderOutcomeUncertain(Boolean(orderAttemptRef.current||existingCheckoutFence(orderAttemptStorageKey)));
      }
      const fallbackMessage = buildOrderWhatsAppMessage({pixMoment,
        registered: false,
        customerName: customerName.trim() || currentUser?.displayName || "Cliente",
        phone: userPhone.trim(),
        items: items.map((item) => ({
          quantity: item.quantity,
          name: item.name,
          price: item.price,
          addons: item.selectedAddons?.map((addon) => addon.name) ?? [],
          observation: item.observation,
        })),
        deliveryMode,
        address: isPickup ? "Retirada no balcão" : `${rua.trim()}, ${numero.trim()}`,
        district: bairro.trim(),
        complement: complemento.trim(),
        reference: referencia.trim(),
        subtotal,
        deliveryFee: finalFee,
        discount: safeDiscount,
        couponCode: appliedCouponCode,
        total,
        paymentMethod: method, ...(method === "pix" ? { pixMoment } : {}),
        changeFor: troco,
        orderObservation,
        scheduledLabel: (shopClosed || wantsSchedule) && scheduledFor ? scheduleHumanLabel(scheduledFor) : undefined,
      });
      // Resposta incerta pode significar pedido já registrado: proibir duplicidade por WhatsApp.
      // V86 R4 e V88: regras de adicionais jamais abrem pedido manual paralelo.
      const addonRuleRejected = code === "ADDON_SELECTION_INVALID" ||
        code === "ADDON_POLICY_INVALID" ||
        code === "ADDON_GROUP_INVALID" ||
        code === "ADDON_GROUP_SELECTION_INVALID" ||
        code === "ADDON_PLACEMENT_REQUIRED";
      if (addonRuleRejected) {
        setFallbackWhatsAppUrl("");
      } else {
      setFallbackWhatsAppUrl(canOfferManualOrderFallback(code) && !orderAttemptRef.current && !readLegacyCheckoutAttempt(orderAttemptStorageKey) && !hasUnresolvedCheckoutFence() ? businessWhatsAppUrl(fallbackMessage) : "");
      }
      haptic("error");
      if(code==="STORE_MAINTENANCE"){setOperationMode("test_open");setTestOrderAccess(false);setStep(1);setScheduledFor("");setFallbackWhatsAppUrl("");setErrorMessage("Estamos em manutenção. Pedidos e agendamentos indisponíveis. Sua sacola foi preservada.");}
      else if(code==="STORE_PICKUP_ONLY"){setOperationMode("platforms_pickup_only");setStep(1);setFallbackWhatsAppUrl("");setErrorMessage("Hoje o Site aceita somente retirada. Confira o pedido antes de confirmar.");}
      else if (code === "SCHEDULE_REQUIRED") {
        // O backend pode detectar o fechamento entre a revisao e o clique final.
        // Nunca perder carrinho/chave de idempotencia: voltar ao agendamento.
        setShopClosed(true);
        setStep(1);
        setScheduledFor("");
        setScheduleLoading(true);
        setErrorMessage("A loja não está recebendo pedidos imediatos agora. Escolha um horário disponível para agendar.");
        void getOrderScheduleSlots()
          .then((slots) => { setScheduleSlots(slots); setScheduleError(""); })
          .catch(() => setScheduleError("Não conseguimos carregar horários. Tente novamente em instantes."))
          .finally(() => setScheduleLoading(false));
      } else if (code.startsWith("COUPON_") || code.startsWith("REWARD_")) {
        rememberCoupon("");
        setAppliedCouponCode("");
        setAppliedRewardId("");
        setDiscount(0);
        setCouponMessage("O cupom ou benefício mudou desde a validação. Aplique o código novamente.");
        setErrorMessage("Revise o cupom ou benefício antes de confirmar. Sua sacola foi preservada.");
      } else if (code === "PAYMENT_PIX_MOMENT_REQUIRED") {
        setErrorMessage("Escolha quando você paga o Pix e confirme de novo. Se a opção não aparecer, atualize a página; sua sacola fica guardada.");
      } else if (code === "PAYMENT_CHANGE_INVALID" || code === "PAYMENT_CHANGE_SHORT") {
        setErrorMessage(`Confira o troco: informe um valor de pelo menos ${money(total)}. Sua sacola foi preservada.`);
      } else if (code === "PAYMENT_DISABLED") {
        setErrorMessage("Essa forma de pagamento não está mais disponível. Escolha outra; sua sacola foi preservada.");
      } else if (code === "ADDON_PLACEMENT_REQUIRED") {
        setErrorMessage("Falta dizer em qual lanche do combo vai o adicional. Feche o checkout, toque em Alterar no combo e escolha. Sua sacola foi preservada.");
      } else if (["PRICE_CHANGED", "DELIVERY_CHANGED", "PRODUCT_UNAVAILABLE", "ADDON_UNAVAILABLE", "ADDON_SELECTION_INVALID", "ADDON_POLICY_INVALID", "ADDON_GROUP_INVALID", "ADDON_GROUP_SELECTION_INVALID", "UPSELL_CHANGED", "UPSELL_INVALID"].includes(code)) {
        setErrorMessage("O cardápio ou a taxa mudou. Feche o checkout, confira a sacola atualizada e tente novamente.");
        void reloadPublicCatalog();
      } else if (code === "ADDRESS_INVALID") {
        setStep(1);
        setAddressEditorOpen(true);
        setManualMode(true);
        setErrorMessage("Não conseguimos confirmar o bairro. Confira o bairro, a rua e o número. Se informou CEP, confira também seus 8 dígitos.");
        focusCheckoutIssue("address");
      } else if (code === "SERVICE_BUSY") {
        setErrorMessage("O sistema de pedidos atingiu o limite temporário do banco. Sua sacola foi preservada; aguarde alguns minutos e tente novamente.");
      } else if (code === "SERVICE_UNAVAILABLE") {
        setErrorMessage("O serviço de pedidos está temporariamente indisponível. Sua sacola foi preservada; tente novamente em instantes.");
      } else if (code === "IDEMPOTENCY_CONFLICT") {
        setErrorMessage("Existe uma tentativa anterior deste pedido com informações diferentes. Por segurança, não vamos gerar outra cobrança ou pedido automaticamente. Confira Meus Pedidos antes de iniciar um novo pedido. Sua sacola foi preservada.");
      } else if (code === "IDEMPOTENCY_REQUIRED") {
        setErrorMessage("Não foi possível identificar esta tentativa de pedido. Sua sacola foi preservada. Feche e abra o checkout para tentar novamente.");
      } else if (code === "ORDER_TIMEOUT") {
        setErrorMessage("A resposta demorou, mas o pedido pode ter sido registrado. Sua sacola continua salva. Confira Meus Pedidos antes de tentar novamente. Se repetir sem alterar os dados, a loja reconhece a mesma tentativa.");
      } else if (code === "ORDER_NETWORK") {
        setErrorMessage("A conexão caiu e não conseguimos confirmar se o pedido foi registrado. Sua sacola continua salva. Confira Meus Pedidos; se precisar repetir, mantenha os mesmos dados para recuperar a mesma tentativa.");
      } else if (code === "SERVICE_CONFIG") {
        setErrorMessage("O pedido não pôde ser gravado por uma configuração do servidor. Sua sacola foi preservada e a loja precisa revisar o acesso ao banco.");
      } else {
        setErrorMessage("Não conseguimos registrar o pedido. Sua sacola foi preservada. Tente novamente antes de enviar pelo WhatsApp.");
      }
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  return { ...m, finishOrder };
}
