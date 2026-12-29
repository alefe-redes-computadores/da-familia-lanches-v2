"use client";

/** Apresentação do checkout; não decide preço nem grava. */
import { Fragment } from "react";
import { CHECKOUT_PAYMENT_LABELS } from "@/lib/checkoutPaymentMethods";
import { describeAddonUnits } from "@/lib/addonQuantity";
import { clientLines } from "@/lib/orderComposition";
import { comboUnits } from "@/lib/comboRemovals";
import { useCatalog } from "@/hooks/useCatalog";
import { useCartCatalogReview } from "@/hooks/useCartCatalogReview";
import { DflButton } from "@/components/ui/DflButton";
import { DflStepper, DflSegmented, DflRow, DflSection, DflField, dflInput, DflLinkButton, dflFieldPair, DflChips, DflFooterBar } from "@/components/ui/form/DflForm";
import { DROPOFF_PLACES } from "@/lib/orderAgreement";
import { CommunicationNotice } from "@/components/health/CommunicationNotice";
import { CheckoutNoticeChannels } from "@/components/ui/CheckoutNoticeChannels";
import { CalendarClock, Pencil, MapPin, ClipboardList, Bike, ShoppingBag, Clock, Plus, Map as MapIcon, Handshake, MessageSquare, ShieldCheck, RefreshCw, Ticket, ChevronRight, QrCode, CreditCard, Banknote, Bell, MessageCircle, Check, House, RotateCcw } from "lucide-react";
import { ModalBase } from "@/components/ui/ModalBase";
import { CheckoutAssistHelp } from "@/components/ui/CheckoutAssistHelp";
import { StreetSuggestions } from "@/components/ui/StreetSuggestions";
import { DistrictQuickPicker } from "@/components/ui/DistrictQuickPicker";
import { AddressMapPreview } from "@/components/ui/AddressMapPreview";
import { buildDistrictSupportMessage } from "@/lib/addressSupportMessage";
import { formatPhoneBR, formatCEPBR, saveUserAddresses } from "@/lib/userProfile";
import { duplicateAddresses, unifyAddresses } from "@/lib/savedAddresses";
import { BaoNote } from "@/components/ui/BaoNote";
import { streetNeedsClarification } from "@/lib/streetNameSafety";
import { PlatformPickupNotice } from "@/components/ui/PlatformPickupNotice";
import { setRetentionIntent } from "@/lib/customerEmail/retentionIntent";
import styles from "@/components/ui/CheckoutModal.module.css";
import { hasUnresolvedCheckoutFence } from "@/lib/checkoutAttemptFence";
import { businessWhatsAppUrl } from "@/lib/businessContact";
import { haptic } from "@/lib/haptics";
import { SchedulePicker } from "@/components/ui/checkout/SchedulePicker";
import { scheduleHumanLabel } from "@/lib/orderScheduling";
import { DflNotice } from "@/components/ui/DflNotice";
import { money } from "@/components/checkout/checkoutShared";
import { changeDue, changeLine } from "@/lib/money";
import type { useCheckoutSubmit } from "@/components/checkout/useCheckoutSubmit";
import { DflContextAction } from "@/components/ui/DflButton";

export function CheckoutView({ model: m }: { model: ReturnType<typeof useCheckoutSubmit> }) {
  const { closeModal, openModal, items, currentUser, cashValue, profile, profileLoading, customerEditingRef, submittingRef, orderAttemptRef, dropoff, setDropoff, preferredWindow, setPreferredWindow, agreementOpen, setAgreementOpen, independentCartRef, pendingAttempts, separatePurchaseOffer, setSeparatePurchaseOffer, numberInputRef, r35NameRef, r35PhoneRef, r35StreetRef, districtInputRef, districtManuallyEditedRef, scheduleSectionRef, cepLookupRef, cepRequestRef, deliveryFeeRequestRef, step, setStep, loading, setLoading, setDeliveryMode, customerName, setCustomerName, userPhone, setUserPhone, cep, setCep, rua, setRua, bairro, setBairro, numero, setNumero, complemento, setComplemento, referencia, setReferencia, manualMode, setManualMode, cepExpanded, setCepExpanded, addressPickerOpen, setAddressPickerOpen, addressEditorOpen, setAddressEditorOpen, selectedAddressId, deliveryFee, deliveryStatus, setDeliveryStatus, setConfirmedFeeDistrict, configuredDistricts, method, setMethod, pixMoment, setPixMoment, paymentOptions, cardAccepted, troco, setTroco, orderObservation, setOrderObservation, receiveWhatsappUpdates, setReceiveWhatsappUpdates, receiveOrderEmail, setReceiveOrderEmail, setEmailChoiceExplicit, setDeviceNoticeActive, selectedNoticeLabels, couponCode, setAppliedCouponCode, setAppliedRewardId, setDiscount, setManualEvidence, linked, couponMessage, setCouponMessage, couponChecking, errorMessage, setErrorMessage, fallbackWhatsAppUrl, orderOutcomeUncertain, setOrderOutcomeUncertain, shopClosed, pickupOnly, deliveryMode, maintenance, checkoutBlocked, scheduleSlots, scheduledFor, setScheduledFor, scheduleExpanded, setScheduleExpanded, showAddressMap, setShowAddressMap, wantsSchedule, setWantsSchedule, scheduleLoading, scheduleError, isOnline, draftRecovered, setDraftRecovered, draftRecoveredAge, guestDraftOffer, setGuestDraftOffer, guestDraftError, setGuestDraftError, isScheduledOrderNow, windowOptions, agreementSummary, subtotal, isPickup, benefit, freeThreshold, freightConfirmed, feeProvisional, hasFreeDelivery, missingForFreeDelivery, finalFee, manualReviewNeeded, appliedCouponCode, safeDiscount, discountBaseNote, linkedMessage, total, districtInspection, districtSuggestions, districtKnownToTable, openDistrictCatalog, addressReady, phoneReady, nameReady, canAdvance, readiness, calculateDeliveryFee, retryFreight, importGuestDraft, selectSavedAddress, startNewCheckoutAddress, savedAddresses, selectedSavedAddress, addressLimitReached, matchingSavedAddress, handleSearchCep, changeCouponCode, applyCoupon, focusCheckoutIssue, flagPendingRef, focusNextCheckoutField, finalReview, referenceOpen, setReferenceOpen, noteOpen, setNoteOpen, noticesOpen, setNoticesOpen, recoverAttempt, finishOrder } = m;
  const { products: unitCatalog } = useCatalog({ sellable: true });
  const catalogReview = useCartCatalogReview();
  const pricesChanged = Boolean(catalogReview?.material);
  const priceNotice = pricesChanged ? <DflNotice tone="warning">O cardápio mudou desde que você escolheu. Confira os valores na sacola antes de enviar. <DflLinkButton onClick={() => openModal("cart")}>Revisar na sacola</DflLinkButton></DflNotice> : null;
  return (
    <ModalBase title={step === 1 ? "Finalizar pedido" : "Confirme seu pedido"} onClose={closeModal}>
      <div className={styles.body}>
        {pickupOnly&&<PlatformPickupNotice compact initiallyCollapsed/>}
        {checkoutBlocked&&<DflNotice tone="error" title="Estamos em manutenção" actionLabel="Voltar à sacola" onAction={()=>openModal("cart")}>Pedidos e agendamentos indisponíveis. Sua sacola permanece salva.</DflNotice>}
        {!isOnline && <DflNotice tone="warning" title="Sem conexão">Sua sacola e os dados deste checkout ficam preservados neste aparelho. Reconecte antes de confirmar.</DflNotice>}
        {guestDraftOffer&&<section className={styles.recoveryBanner} aria-label="Recuperar rascunho de convidado"><RotateCcw className={styles.recoveryIcon} aria-hidden="true"/><div><strong>Você tem um pedido não finalizado neste aparelho</strong><span>Use somente se os dados forem seus. Seus pedidos anteriores não serão alterados.</span>{guestDraftError&&<span role="alert">{guestDraftError}</span>}<div className={styles.guestDraftActions}><button type="button" onClick={importGuestDraft}>Recuperar meu pedido</button><button type="button" onClick={()=>{setGuestDraftOffer(false);setGuestDraftError("")}}>Usar dados da conta</button></div></div></section>}
        {draftRecovered && <div className={styles.recoveryBanner} role="status"><RotateCcw className={styles.recoveryIcon} aria-hidden="true"/><div><strong>Seu pedido estava te esperando</strong><span>{draftRecoveredAge === null ? "Recuperamos os dados recentes deste aparelho." : draftRecoveredAge < 1 ? "Recuperamos o que você preenchia agora há pouco." : draftRecoveredAge < 60 ? `Recuperamos seu checkout de há ${draftRecoveredAge} min.` : `Recuperamos seu checkout de há ${Math.floor(draftRecoveredAge / 60)}h.`} Continue sem preencher tudo de novo.</span></div><button type="button" aria-label="Fechar aviso" onClick={() => setDraftRecovered(false)}>×</button></div>}
        {(errorMessage && orderOutcomeUncertain || pendingAttempts.length>0) && <section className={styles.uncertainOrderAction} role="status" aria-label="Verificação de pedido após instabilidade">
          <strong>Seu pedido pode ter chegado à loja.</strong>
          <p>Não envie novamente nem finalize pelo WhatsApp enquanto esta tentativa não for esclarecida. Confira Meus Pedidos e, se necessário, confirme diretamente com a loja antes de fazer outra compra.</p>
          {pendingAttempts.length>0?pendingAttempts.map((entry,index)=><button key={entry.key} type="button" disabled={loading} onClick={()=>void recoverAttempt(entry.key)}>Conferir pedido {pendingAttempts.length>1?index+1:""}</button>):<button type="button" disabled={loading} onClick={()=>void recoverAttempt()}>Conferir pedido</button>}
          {separatePurchaseOffer&&<><p>Uma compra anterior ainda pode chegar à loja. Só prossiga se esta sacola for uma compra separada.</p><button type="button" disabled={loading} onClick={()=>{independentCartRef.current=separatePurchaseOffer;setSeparatePurchaseOffer(null);setOrderOutcomeUncertain(false);setErrorMessage("Compra separada selecionada. Revise e confirme; a tentativa anterior continuará disponível para consulta.");}}>Continuar com outra compra</button></>}
          <DflContextAction surface="light" icon={ClipboardList} onClick={() => { haptic("step"); openModal("orders"); }}>Conferir Meus Pedidos</DflContextAction>
        </section>}
        <DflStepper steps={[isPickup?"Retirada e contato":"Entrega e contato","Revisão e pagamento"]} current={step}/>
        {errorMessage && <div className={styles.errorFallback}><DflNotice tone="error">{errorMessage}</DflNotice>{!maintenance && !pickupOnly && !orderOutcomeUncertain && fallbackWhatsAppUrl && !orderAttemptRef.current && !hasUnresolvedCheckoutFence() && <div className={styles.contingency}><span>Finalização alternativa</span><strong>Seu pedido continua completo</strong><p>Os itens e os dados preenchidos foram preservados. Você pode tentar novamente ou enviar o pedido já organizado para confirmação pelo WhatsApp.</p><DflButton brand="whatsapp" surface="light" onClick={() => { haptic("success"); window.location.href = fallbackWhatsAppUrl; }}>Continuar no WhatsApp</DflButton><small>O envio não é automático: confira a mensagem e toque em enviar.</small></div>}</div>}

        {!checkoutBlocked && (step === 1 ? (
          <div className={styles.stack}>
            <DflSegmented label="Como você quer receber" value={deliveryMode} onChange={(v)=>{if(!pickupOnly)setDeliveryMode(v)}} options={[
              {value:"delivery",title:"Entrega",subtitle:pickupOnly?"Pelas plataformas":"Receber no endereço",icon:<Bike aria-hidden="true"/>,disabled:pickupOnly},
              {value:"pickup",title:"Retirada",subtitle:"Buscar no balcão",icon:<ShoppingBag aria-hidden="true"/>}]}/>
            {!maintenance&&!shopClosed&&<DflRow icon={<Clock aria-hidden="true"/>} title={scheduledFor?`Agendado: ${scheduleHumanLabel(scheduledFor)}`:isPickup?"Retirar assim que estiver pronto":"Receber assim que estiver pronto"} action={wantsSchedule?"Ver horários":"Agendar"} onClick={() => {
              setWantsSchedule(true);
              setScheduleExpanded(true);
              window.setTimeout(() => scheduleSectionRef.current?.scrollIntoView({ block: "center", behavior: "smooth" }), 0);
            }}/>}
            {(profile||profileLoading)&&<div className={styles.profileHint} data-loaded={Boolean(profile)}><div><strong>{profile ? "Dados carregados da sua conta" : isPickup ? "Seus dados para retirada" : "Seus dados de entrega"}</strong><span>{profile ? "Você pode alterar aqui. Salvamos a atualização depois do pedido." : ""}</span></div>{profileLoading && <b>Carregando…</b>}</div>}
            <DflSection title="Seus dados">
              <DflField label="Nome"><input ref={r35NameRef} className={dflInput} data-invalid={Boolean(customerName && !nameReady)} placeholder="Seu nome" value={customerName} onChange={(event) => { customerEditingRef.current = true; setCustomerName(event.target.value); }} autoComplete="name" /></DflField>
              <DflField label="Telefone" hint="Para falarmos sobre o pedido. Os avisos você escolhe no fim."><input ref={r35PhoneRef} className={dflInput} data-invalid={Boolean(userPhone && !phoneReady)} placeholder="(34) 99999-9999" value={userPhone} onChange={(event) => { customerEditingRef.current = true; setUserPhone(formatPhoneBR(event.target.value)); }} inputMode="tel" autoComplete="tel" /></DflField>
            </DflSection>
            {deliveryMode === "delivery" ? <>
              <section className={styles.addressChoice}>
                <div className={styles.addressHeading}>
                  <strong>{addressReady && !addressEditorOpen ? "Vamos entregar aqui" : "Endereço de entrega"}</strong>{(!addressReady||addressEditorOpen)&&<DflLinkButton aria-expanded={cepExpanded} onClick={()=>{setCepExpanded(v=>!v);setManualMode(true);}}>{cepExpanded?"Ocultar CEP":"Buscar CEP"}</DflLinkButton>}
                  {addressReady && !addressEditorOpen && <small>Confira o endereço antes de continuar.</small>}
                </div>
                {addressReady && !addressEditorOpen && <>
                  <div className={styles.selectedAddress}>
                    <span className={styles.locationMark} aria-hidden="true"><House size={18} /></span>
                    <div><span className={styles.addressLabelRow}><b>{selectedSavedAddress?.label || matchingSavedAddress?.label || "Endereço deste pedido"}</b>{selectedSavedAddress?.isDefault && <em>Padrão</em>}</span><strong>{rua}, {numero}</strong><span>{bairro}{cep ? ` · CEP ${cep}` : ""}</span>{complemento && <small>{complemento}</small>}{!selectedSavedAddress && !matchingSavedAddress && <small data-address-temporary>{!currentUser ? "Usado só neste pedido." : addressLimitReached ? "Usado só neste pedido: sua conta já tem 3 endereços salvos." : "Ainda não está salvo na sua conta: será guardado quando você enviar o pedido."}</small>}</div>
                  </div>
                  <DflContextAction surface="light" icon={Pencil} onClick={() => {
                    customerEditingRef.current = true;
                    setAddressPickerOpen(false);
                    setAddressEditorOpen(true);
                  }}>Editar este endereço</DflContextAction>
                  <DflContextAction surface="light" icon={MapPin} onClick={()=>setAddressPickerOpen(true)}>Receber em outro endereço</DflContextAction>
                </>}
                {addressPickerOpen && <div className={styles.addressSheet} role="dialog" aria-modal="true" aria-label="Escolha um endereço">
                  <button className={styles.addressSheetBackdrop} type="button" aria-label="Fechar" onClick={()=>setAddressPickerOpen(false)} />
                  <div className={styles.addressSheetPanel}><div className={styles.sheetHandle}/><div className={styles.sheetHead}><div><strong>Escolha um endereço</strong><span>Onde você quer receber este pedido?</span></div><button type="button" onClick={()=>setAddressPickerOpen(false)} aria-label="Fechar">×</button></div>
                    <div className={styles.savedAddressList}>{savedAddresses.map(address=><button type="button" key={address.id} data-active={address.id===selectedAddressId} onClick={()=>selectSavedAddress(address)}><span className={styles.radioDot}/><span className={styles.savedAddressCopy}><span><b>{address.label}</b>{address.isDefault&&<em>Padrão</em>}</span><strong>{address.street}, {address.number}</strong><small>{address.district}{address.cep ? ` · CEP ${address.cep}` : ""}</small></span></button>)}</div>
                    {currentUser&&duplicateAddresses(savedAddresses).length>1&&<BaoNote tone="light" headline="Possível endereço repetido" action={{label:"Unificar endereços",onClick:()=>{const next=unifyAddresses(savedAddresses);const kept=next.find(a=>!savedAddresses.includes(a));void saveUserAddresses(currentUser,next).then(()=>{if(kept)selectSavedAddress(kept)}).catch(()=>setDeliveryStatus("Não foi possível unificar agora. Nada foi alterado."))}}}><p>{duplicateAddresses(savedAddresses).map(a=>`${a.street}, ${a.number}`).join(" · ")}</p></BaoNote>}
                    {!addressLimitReached ? <button className={styles.addNewAddress} type="button" onClick={startNewCheckoutAddress}><b>+</b><span><strong>Cadastrar novo endereço</strong><small>Você pode salvar até 3 endereços</small></span></button> : <div className={styles.addressLimit}><b>3/3</b><span><strong>Limite de endereços atingido</strong><small>Você já possui 3 endereços salvos. Exclua um em Minha Conta para cadastrar outro.</small></span><button type="button" onClick={()=>openModal("account")}>Gerenciar endereços</button></div>}
                  </div>
                </div>}
                {(!addressReady || addressEditorOpen) && <div className={styles.addressForm}>
                  {cepExpanded&&<div className={styles.cepAuto}><label><span>CEP</span><input className={styles.input} placeholder="00000-000" value={cep} onChange={e=>{customerEditingRef.current=true;cepRequestRef.current+=1;cepLookupRef.current="";setCep(formatCEPBR(e.target.value));if(!submittingRef.current)setLoading(false)}} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();cepLookupRef.current="";void handleSearchCep()}}} inputMode="numeric" autoComplete="postal-code"/></label><small>{loading?"Buscando endereço…":"O CEP é opcional. Consulte para preencher automaticamente."}</small><button className={styles.cepSearchAction} type="button" onClick={()=>void handleSearchCep()} disabled={loading || cep.replace(/\D/g,"").length!==8}>Buscar endereço pelo CEP</button></div>}
                  <DflField label="Bairro" hint="Pode digitar só parte do nome, como “Quebec”, “América” ou “Nossa Senhora”, e escolher na lista."><input ref={districtInputRef} className={dflInput} placeholder="Ex.: Quebec, América, São José" aria-label="Bairro da entrega" aria-invalid={!isPickup && !districtInspection.valid && Boolean(rua.trim() && numero.trim())} value={bairro} onChange={e=>{customerEditingRef.current=true;districtManuallyEditedRef.current=true;setBairro(e.target.value);deliveryFeeRequestRef.current += 1;setConfirmedFeeDistrict("");setDeliveryStatus("")}} onBlur={()=>{if(manualMode&&bairro.trim()&&districtInspection.valid&&districtSuggestions.length===0)void calculateDeliveryFee(bairro);}} /></DflField>
                  {/* DFL-R38-ADDRESS-CATALOG: fonte cadastrada quando disponivel, sem alterar calculo de frete */}
                   <DistrictQuickPicker query={bairro} configured={configuredDistricts} onOpen={openDistrictCatalog} onSelect={name => {
                     customerEditingRef.current = true;
                     districtManuallyEditedRef.current = true;
                     setBairro(name);
                     deliveryFeeRequestRef.current += 1;
                     setDeliveryStatus(`Bairro selecionado: ${name}. Confira a taxa e complete o endereço.`);
                     void calculateDeliveryFee(name);
                     window.requestAnimationFrame(() => r35StreetRef.current?.focus());
                   }} />
                  <DflField label="Rua ou avenida"><input ref={r35StreetRef} className={dflInput} placeholder="Rua" value={rua} onChange={e=>{customerEditingRef.current=true;setRua(e.target.value)}}  autoComplete="address-line1" aria-invalid={streetNeedsClarification(rua)}/></DflField>
                  {streetNeedsClarification(rua) && <div className={styles.streetCompletionPanel}><small className={styles.streetCompletionHint} role="alert">O nome da rua parece incompleto. Confira o nome inteiro (ex.: Rua Dezesseis) antes de continuar. Não completaremos automaticamente.</small><button type="button" onClick={() => { customerEditingRef.current=true;setRua("Rua Dezesseis");window.requestAnimationFrame(() => numberInputRef.current?.focus()); }}>Usar Rua Dezesseis</button></div>}
                  {manualMode && districtInspection.valid && <StreetSuggestions street={rua} district={bairro} onSelect={name => { customerEditingRef.current=true; setRua(name); }} />}
                  <div className={dflFieldPair}>
                    <DflField label="Número"><input ref={numberInputRef} className={dflInput} placeholder="Nº" value={numero} onChange={e=>{customerEditingRef.current=true;setNumero(e.target.value)}} inputMode="numeric"/></DflField>
                    <DflField label="Complemento"><input className={dflInput} placeholder="Complemento (opcional)" aria-label="Complemento (opcional)" value={complemento} onChange={e=>{customerEditingRef.current=true;setComplemento(e.target.value)}} autoComplete="address-line2"/></DflField>
                  </div>
                  <div className={styles.districtHelper} aria-live="polite" data-invalid={(!districtInspection.valid && Boolean(rua.trim() && numero.trim())) || (Boolean(rua.trim()) && rua.trim().length < 4)}>
                    {Boolean(rua.trim() && numero.trim() && !bairro.trim()) && <strong>Falta informar o bairro da entrega. Toque no campo Bairro para completar.</strong>}{Boolean(bairro.trim()) && !districtInspection.valid && <strong>Confira o bairro: use o nome completo, não apenas a inicial.</strong>}
                    {Boolean(rua.trim()) && rua.trim().length < 4 && <strong>Confira a rua: informe o nome completo, não apenas uma letra.</strong>}
                    {bairro.trim().length >= 4 && districtInspection.valid && configuredDistricts.length > 0 && !districtKnownToTable && districtSuggestions.length === 0 && <small className={styles.districtMatchNote}>Bairro não encontrado na tabela carregada. Confira a escrita; você pode continuar preenchendo, mas a taxa será confirmada na finalização.</small>}
                    {districtSuggestions.length > 0 && manualMode && <div className={styles.districtSuggestions} aria-label="Sugestões de bairros"><small>Você quis dizer:</small>{districtSuggestions.map(name=><button type="button" key={name} onClick={()=>{setBairro(name);setDeliveryStatus(`Bairro escolhido: ${name}. Confira rua e número.`);void calculateDeliveryFee(name);}}>{name}</button>)}</div>}
                  </div>
                  {matchingSavedAddress && addressEditorOpen && <div className={styles.info} role="status">Esse endereço já está salvo. Ao finalizar, usaremos o cadastro existente em vez de duplicá-lo. <button type="button" onClick={() => selectSavedAddress(matchingSavedAddress)}>Usar endereço salvo</button></div>}{deliveryStatus&&<div className={styles.info} role="status" aria-live="polite">{deliveryStatus}</div>}
                  <DflRow icon={<Plus aria-hidden="true"/>} title="Adicionar referência" detail={referenceOpen||referencia.trim()?undefined:"Ajuda o entregador a encontrar"} onClick={()=>setReferenceOpen(v=>!v)} expanded={referenceOpen||Boolean(referencia.trim())}>
                    {(referenceOpen||Boolean(referencia.trim()))&&<DflField label="Referência"><input className={dflInput} placeholder="Referência (opcional)" aria-label="Referência (opcional)" value={referencia} onChange={e=>{customerEditingRef.current=true;setReferencia(e.target.value)}}/></DflField>}
                  </DflRow>
                  {/* DFL-R39-GEOAPIFY-ON-DEMAND: nunca substitui a tabela de frete ou o envio da compra. */}
                   {showAddressMap ? (
                     <div className={styles.addressMapOptional}>
                       <AddressMapPreview district={bairro} street={rua} number={numero} />
                       <button type="button" onClick={() => setShowAddressMap(false)}>Ocultar mapa</button>
                     </div>
                   ) : <DflRow icon={<MapIcon aria-hidden="true"/>} title="Ver mapa" detail="Conferir o endereço (opcional)" onClick={() => setShowAddressMap(true)}/>}
                  <details className={styles.addressHelpDisclosure}>
                     <summary>Precisa de ajuda com o endereço?</summary>
                     <div className={styles.addressHelpActions}>
                     {bairro.trim() && districtInspection.valid && <DflContextAction compact surface="light" icon={RefreshCw} onClick={() => void calculateDeliveryFee(bairro)} disabled={loading} aria-label="Consultar novamente a taxa para o bairro informado">Consultar taxa deste bairro</DflContextAction>}
                      {!bairro.trim() && <a href={businessWhatsAppUrl("Olá! Preciso de ajuda para identificar meu bairro ou preencher o endereço no site. Esta mensagem é somente um pedido de orientação; não estou enviando nem confirmando uma compra.")} target="_blank" rel="noopener noreferrer">Não encontrou seu bairro? Pedir ajuda</a>}
                      {bairro.trim() && <a href={businessWhatsAppUrl(buildDistrictSupportMessage(bairro))} target="_blank" rel="noopener noreferrer">Conferir este bairro com atendimento</a>}
                     <small>Você pode continuar preenchendo manualmente. O WhatsApp acima é só atendimento: não envia a sacola nem registra pedido.</small>
                     </div>
                   </details>
                  {addressReady && <DflButton variant="primary" surface="light" className={styles.confirmAddress} type="button" onClick={() => {
                     // Fecha apenas a edicao visual; cadastro persiste depois de confirmar a compra.
                     setAddressEditorOpen(false);
                     setAddressPickerOpen(false);
                   }}>Usar este endereço</DflButton>}
                  {savedAddresses.length>0&&<button className={styles.linkButton} type="button" onClick={()=>{const fallback=savedAddresses.find(a=>a.isDefault)||savedAddresses[0];if(fallback)selectSavedAddress(fallback);}}>Cancelar</button>}
                </div>}
              </section>
              {benefit.state==="paid" && freeThreshold !== null && benefit.missing!==null && benefit.missing>0 && <div className={styles.freightProgress}>Faltam <strong>{money(missingForFreeDelivery)}</strong> para ganhar entrega grátis.</div>}{benefit.state==="pending" && bairro.trim() && <div className={styles.freightProgress} role="status">Taxa e benefícios de entrega a confirmar para este endereço.</div>}{benefit.state==="rate_zero" && <div className={styles.successHint}>Entrega sem taxa para este endereço conforme a cotação atual.</div>}{freightConfirmed && hasFreeDelivery && <div className={styles.successHint}>Entrega grátis aplicada neste pedido. Taxa de referência {money(deliveryFee)}; taxa cobrada {money(0)}. Benefício conforme as regras comerciais para seu bairro e valor da sacola.</div>}
            </> : <div className={styles.pickupCard}><strong>Retirada no balcão</strong><span>Sem taxa de entrega. O pedido ficará identificado pelo seu nome e referência.</span></div>}
            {!maintenance&&(shopClosed || wantsSchedule) && (
              <section ref={scheduleSectionRef} className={styles.scheduleCard}>
                <div>
                  <span><Clock size={14} aria-hidden="true" /> {shopClosed ? "Loja fechada agora" : "Agendamento opcional"}</span>
                  <strong>{scheduledFor ? "Seu horário agendado" : "Escolha quando quer receber"}</strong>
                  <small>
                    {scheduledFor ? "Você pode alterar o horário antes de confirmar o pedido." : "Escolha um horário disponível para agendar."}
                  </small>
                </div>

                {scheduledFor && !scheduleExpanded ? (
                  <div className={styles.scheduleSelected} role="status" aria-label="Horario do pedido selecionado">
                    <strong><Check size={14} aria-hidden="true"/> {scheduleHumanLabel(scheduledFor)}</strong>
                    <DflContextAction compact surface="light" icon={CalendarClock} onClick={() => setScheduleExpanded(true)}>Alterar horário</DflContextAction>
                  </div>
                ) : !scheduleExpanded ? (
                  <DflContextAction surface="light" icon={CalendarClock} onClick={() => setScheduleExpanded(true)}>
                    Ver horários disponíveis
                  </DflContextAction>
                ) : scheduleLoading ? (
                  <p>Carregando horários…</p>
                ) : scheduleSlots.length ? (
                  <SchedulePicker slots={scheduleSlots} value={scheduledFor} onSelect={(value) => { setScheduledFor(value); setScheduleExpanded(false); }} />
                ) : (
                  <p>
                    {scheduleError ||
                      "Nenhum horário disponível nos próximos dias."}
                  </p>
                )}
                {!shopClosed && <button type="button" className={styles.scheduleNow} onClick={() => {
                  setWantsSchedule(false); setScheduledFor(""); setScheduleExpanded(false);
                }}>Prefiro pedir agora</button>}
              </section>
            )}
            {deliveryMode === "delivery" && <DflRow icon={<Handshake aria-hidden="true"/>} title="Combinado para a entrega" detail={agreementOpen||agreementSummary?agreementSummary||undefined:"Opcional"} onClick={()=>setAgreementOpen(v=>!v)} expanded={agreementOpen}>
              {agreementOpen&&<>
                <DflChips label="Onde deixar" value={dropoff} onChange={setDropoff} options={DROPOFF_PLACES}/>
                {!isScheduledOrderNow&&windowOptions.length>0&&<DflChips label="Horário de preferência" value={preferredWindow} onChange={setPreferredWindow} options={windowOptions}/>}
                <small>É um pedido seu para a entrega. A loja ainda não confirma o horário.</small>
              </>}
            </DflRow>}
            <DflRow icon={<MessageSquare aria-hidden="true"/>} title="Observação do pedido" detail={noteOpen||orderObservation.trim()?undefined:"Opcional"} onClick={()=>setNoteOpen(v=>!v)} expanded={noteOpen||Boolean(orderObservation.trim())}>
              {(noteOpen||Boolean(orderObservation.trim()))&&<DflField label="Observações do pedido" hint="Ex.: tocar a campainha, retirar ingrediente, ponto de referência."><textarea className={dflInput} rows={2}
                  placeholder="Ex.: tocar a campainha, retirar ingrediente, ponto de referência…"
                  value={orderObservation} maxLength={300}
                  onChange={event => setOrderObservation(event.target.value.slice(0, 300))} /></DflField>}
            </DflRow>
            {priceNotice}
            <CheckoutAssistHelp checkoutStep={step} hasError={Boolean(errorMessage)} uncertain={orderOutcomeUncertain} />
            <DflFooterBar
              note={!readiness.ready&&readiness.next&&Boolean(customerName.trim()||userPhone.trim()||bairro.trim()||rua.trim()||numero.trim()||scheduledFor)?<>{readiness.next.hint} <DflLinkButton onClick={focusNextCheckoutField}>Ir ao campo</DflLinkButton></>:undefined}
              summary={<><span>{!freightConfirmed?"Subtotal · entrega a calcular":isPickup?"Total":feeProvisional?`Total estimado · entrega ${money(finalFee)} a confirmar`:`Total · entrega ${finalFee===0?"grátis":money(finalFee)}`}</span><b>{money(freightConfirmed?total:subtotal-safeDiscount)}</b></>}>
              <DflButton variant="primary" surface="light" className={styles.primary} data-dfl-theme-primary="true" type="button" onClick={() => { setErrorMessage(""); if (pricesChanged) openModal("cart"); else if (canAdvance && (!(shopClosed || wantsSchedule) || Boolean(scheduledFor))) {setStep(2);if(!freightConfirmed)void retryFreight();} else { flagPendingRef.current = true; focusNextCheckoutField(); setErrorMessage(!nameReady ? "Informe seu nome para o pedido." : !phoneReady ? "Informe um WhatsApp válido com DDD." : !addressReady ? (!isPickup && !bairro.trim() ? "Falta informar o bairro da entrega. Preencha o campo Bairro." : !districtInspection.valid && !isPickup ? "Informe o nome completo do bairro e confira o endereço." : "Complete o endereço para continuar.") : "Escolha um horário disponível para o agendamento."); if (!nameReady || !phoneReady) { const field = !nameReady ? r35NameRef.current : r35PhoneRef.current; field?.scrollIntoView({ behavior: "smooth", block: "center" }); field?.focus({ preventScroll: true }); } else if (!isPickup && !addressReady && !districtInspection.valid) { setManualMode(true); setAddressEditorOpen(true); focusCheckoutIssue("district"); } ; }}}>Continuar</DflButton>
            </DflFooterBar>
          </div>
        ) : (
          <div className={styles.stack}>
            {(!finalReview.ready||orderOutcomeUncertain)&&<section className={styles.r36ReviewCard} data-kind={finalReview.kind} role="status" aria-label="Verificacao da revisao final">
              <div><strong>{orderOutcomeUncertain?<><ShieldCheck size={20} aria-hidden="true"/>Estamos verificando seu pedido</>:finalReview.title}</strong><p>{finalReview.message}</p>{orderOutcomeUncertain&&<p className={styles.doNotRepeat}>Não faça outro pedido ainda. Assim você não compra nem paga duas vezes.</p>}</div>
              {!finalReview.ready && !orderOutcomeUncertain && <button type="button" onClick={() => setStep(1)}>Corrigir dados</button>}
              {orderOutcomeUncertain && <button type="button" className={styles.verifyOrder} onClick={() => void recoverAttempt()} disabled={loading}><RefreshCw size={17} aria-hidden="true"/>{loading?"Verificando…":"Verificar pedido"}</button>}
              {orderOutcomeUncertain && <DflContextAction surface="light" icon={ClipboardList} onClick={() => openModal("orders")}>Conferir Meus Pedidos</DflContextAction>}
            </section>}
            <section className={styles.receiveCard}><div><strong>{customerName || (isPickup ? "Retirada no balcão" : "Entrega no endereço")}</strong><span>{isPickup ? "Retirada no balcão · sem taxa de entrega" : `${rua}, ${numero} - ${bairro}${complemento ? ` · ${complemento}` : ""}${referencia ? ` · Ref.: ${referencia}` : ""}`}</span><small>{userPhone}</small>{scheduledFor&&(shopClosed||wantsSchedule)&&<small data-scheduled-for>{isPickup ? "Retirada agendada" : "Entrega agendada"}: {scheduleHumanLabel(scheduledFor)}</small>}{!isPickup&&agreementSummary&&<small>Pedido para a entrega: {agreementSummary}</small>}</div><button type="button" onClick={() => setStep(1)}>Editar</button></section>
            {priceNotice}
            <section className={styles.r77ItemsReview} aria-labelledby="r77-checkout-items-title">
              <div className={styles.r77ItemsReviewHead}>
                <div><strong id="r77-checkout-items-title">Itens do pedido</strong></div>
                <DflContextAction compact surface="light" icon={ShoppingBag} onClick={() => openModal("cart")} disabled={loading}>Editar itens</DflContextAction>
              </div>
              <ul className={styles.r77ItemsReviewList}>
                {items.map((item) => <li key={item.cartId}>
                  <div className={styles.r77ItemsReviewCopy}>
                    <strong>{item.quantity}× {item.name}</strong>
                    {(() => { const owner = unitCatalog.find((product) => product.id === item.id); const shared = clientLines(item, owner ? comboUnits(owner, unitCatalog) : []); return <>{!shared.lines.length && Boolean(item.selectedAddons?.length) && <small>Adicionais: {describeAddonUnits(item.selectedAddons ?? [])}</small>}{shared.lines.map((line) => <small key={line}>{line}</small>)}{Boolean(shared.note.trim()) && <small>Observação: {shared.note.trim()}</small>}</>; })()}
                  </div>
                  <b>{money(item.price * item.quantity)}</b>
                </li>)}
              </ul>
            </section>
            <details className={styles.r63CouponDisclosure} open={linked.code ? true : undefined}>
              <summary><Ticket size={18} aria-hidden="true"/>Tenho um cupom<ChevronRight size={18} aria-hidden="true"/></summary>
            <section className={styles.card}><div className={styles.cardTitle}><div><strong>Cupom ou benefício</strong><span>Você também pode usar aqui um código liberado pela fidelidade.</span></div></div><div className={styles.inline}><input className={styles.input} placeholder="Código do cupom" aria-label="Código do cupom ou benefício" value={linked.reward?.code ?? couponCode} maxLength={32} autoComplete="off" autoCapitalize="characters" spellCheck={false} onChange={(event) => changeCouponCode(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void applyCoupon(); } }}/><button className={styles.yellowButton} type="button" onClick={() => void applyCoupon()} disabled={loading || couponChecking || !!linked.reward || !couponCode.trim()}>{couponChecking ? "Verificando…" : "Aplicar"}</button></div>{(linkedMessage || couponMessage || manualReviewNeeded) && <span className={safeDiscount > 0 && (linked.code || couponCode.trim() === appliedCouponCode) ? styles.couponOk : styles.couponError} role={safeDiscount > 0 && (linked.code || couponCode.trim() === appliedCouponCode) ? "status" : "alert"}>{linkedMessage || (manualReviewNeeded?"O pedido ou a conta mudou. Valide o cupom novamente.":couponMessage)}</span>}{(manualReviewNeeded||(appliedCouponCode&&!linked.code))&&<DflButton variant="secondary" surface="light" onClick={()=>{changeCouponCode("");setAppliedCouponCode("");setAppliedRewardId("");setDiscount(0);setManualEvidence(null);setCouponMessage("");}}>Remover cupom</DflButton>}{linked.error&&<DflButton variant="secondary" surface="light" onClick={linked.retry}>Atualizar benefício</DflButton>}{linked.code && <DflButton variant="secondary" surface="light" className={styles.secondary} onClick={()=>setRetentionIntent("")}>Remover benefício selecionado</DflButton>}</section>
            </details>
            <section className={styles.totalCard}><div><span>Subtotal</span><b>{money(subtotal)}</b></div><div><span>{isPickup ? "Retirada" : "Entrega"}</span><b data-free={freightConfirmed&&finalFee === 0}>{!freightConfirmed ? "A confirmar" : isPickup ? "Sem taxa" : finalFee === 0 ? "Grátis" : feeProvisional ? `${money(finalFee)} a confirmar` : money(finalFee)}</b></div>{safeDiscount > 0 && <div className={styles.discount}><span>Desconto {appliedCouponCode ? `(${appliedCouponCode})` : ""}</span><b>-{money(safeDiscount)}</b></div>}{discountBaseNote && <p className={styles.discountBase}>{discountBaseNote}</p>}<div className={styles.total}><strong>{feeProvisional?"Total estimado":"Total"}</strong><strong>{freightConfirmed?money(total):"A confirmar"}</strong></div>{!freightConfirmed&&<button type="button" className={styles.secondary} onClick={()=>void retryFreight()}>Conferir taxa e total</button>}{freightConfirmed && !isPickup && finalFee === 0 && <small>{hasFreeDelivery ? `Você ganhou entrega grátis por atingir o valor mínimo${freeThreshold ? ` de ${money(freeThreshold)}` : ""}.` : deliveryFee === 0 && bairro.trim() ? `Entrega grátis configurada para ${bairro.trim()}.` : "Entrega grátis aplicada a este pedido."}</small>}</section>
            <DflSection title="Como você quer pagar?">
              <div className={styles.payTiles} role="group" aria-label="Forma de pagamento">{paymentOptions.map((option) => <Fragment key={option}><button type="button" data-active={method === option} aria-pressed={method === option} onClick={() => setMethod(option)}>{option === "pix" ? <QrCode aria-hidden="true"/> : option === "cartao" ? <CreditCard aria-hidden="true"/> : <Banknote aria-hidden="true"/>}<b>{option === "pix" ? "Pix" : option === "cartao" ? "Cartão" : "Dinheiro"}</b></button>{option === "pix" && method === "pix" && <><div className={styles.payWhen} role="group" aria-label="Quando pagar o Pix"><div className={styles.payTiles}>{(["entrega", "antecipado"] as const).map((when) => <button type="button" key={when} data-active={pixMoment === when} aria-pressed={pixMoment === when} onClick={() => setPixMoment(when)}>{when === "antecipado" ? <QrCode aria-hidden="true"/> : isPickup ? <ShoppingBag aria-hidden="true"/> : <Bike aria-hidden="true"/>}<b>{when === "antecipado" ? "Antecipar pagamento" : isPickup ? "Pagar na retirada" : "Pagar na entrega"}</b></button>)}</div></div><BaoNote tone="light">{pixMoment === "antecipado" ? `Depois de confirmar o pedido, você copia a chave Pix e envia o comprovante. O pedido ${isPickup ? "é liberado" : "sai"} depois que a loja confirmar.` : `Pode ficar tranquilo: dá para pagar no Pix pelo QR Code ${isPickup ? "na retirada" : "quando o pedido chegar"}. Se preferir, também dá para antecipar.`}</BaoNote></>}</Fragment>)}</div>
            </DflSection>
            {method === "cartao" && <p className={styles.payNote}>{cardAccepted || "A loja ainda não informou as bandeiras aceitas. Se precisar, confirme antes de fechar."}</p>}
            {method === "dinheiro" && <DflField label="Troco para quanto?" aside={<span>opcional</span>}><input className={dflInput} placeholder="Ex.: 100,00" value={troco} onChange={(event) => setTroco(event.target.value)} inputMode="decimal"/></DflField>}
            {method === "dinheiro" && cashValue !== null && (Number.isNaN(cashValue) || cashValue < total) && <DflNotice tone="warning">{Number.isNaN(cashValue) ? "Escreva o troco só com o valor, por exemplo 100,00." : `O valor para troco precisa ser pelo menos ${money(total)}.`}</DflNotice>}
            {method === "dinheiro" && freightConfirmed && changeDue(troco, total) !== null && <p className={styles.payNote} role="status">{changeLine(troco, total)}</p>}

            <CommunicationNotice context="checkout" enabled={receiveWhatsappUpdates}/>
            {/* R35: uma acao afirmativa para opt-in; a outra conclui sem WhatsApp. */}
            <section className={styles.r35NotificationChoice} aria-label="Escolha de avisos sobre este pedido">
              <DflRow icon={<Bell aria-hidden="true"/>} title="Avisos do pedido" detail={<span data-testid="checkout-summary" role="status" aria-live="polite" className={styles.noticeSummary}><span>Avisos selecionados</span> <b>{selectedNoticeLabels.length ? selectedNoticeLabels.join(", ") : "Nenhum"}</b></span>} action={noticesOpen?"Fechar":"Alterar"} onClick={()=>setNoticesOpen(v=>!v)} expanded={noticesOpen}>
                <div className={styles.noticeBody}>
                  <p className={styles.noticeIntro}>Somente sobre este pedido, sem promoções.</p>
                  <CheckoutNoticeChannels user={currentUser} pickup={isPickup} emailSelected={receiveOrderEmail} onEmailChange={(value)=>{setEmailChoiceExplicit(true);setReceiveOrderEmail(value)}} onDeviceChange={setDeviceNoticeActive} disabled={loading||orderOutcomeUncertain} online={isOnline}>
              <button
                type="button"
                role="switch"
                aria-checked={receiveWhatsappUpdates}
                aria-label="Receber avisos deste pedido pelo WhatsApp"
                className={styles.r39NotificationSwitch}
                onClick={() => setReceiveWhatsappUpdates(!receiveWhatsappUpdates)}
                disabled={loading||orderOutcomeUncertain}
              >
                <span className={styles.channelIcon} data-brand="whatsapp"><MessageCircle size={20} aria-hidden="true"/></span>
                <span className={styles.r39NotificationSwitchCopy}>
                  <strong>WhatsApp <em className={styles.channelOptional}>(opcional)</em></strong>
                  <small>{receiveWhatsappUpdates ? 'Atualizações do pedido.' : 'Desativado para este pedido.'}</small>
                </span>
                <span className={styles.r39NotificationIndicator} aria-hidden="true">{receiveWhatsappUpdates&&<Check size={13} strokeWidth={3}/>}</span>
              </button>
              </CheckoutNoticeChannels>
                </div>
              </DflRow>
            </section>

            <CheckoutAssistHelp checkoutStep={step} hasError={Boolean(errorMessage)} uncertain={orderOutcomeUncertain} />
            <div className={styles.r35NotificationBack}><DflLinkButton onClick={() => { setErrorMessage(""); setStep(1); }} disabled={loading}>Voltar e conferir dados</DflLinkButton></div>
            <DflFooterBar note={selectedNoticeLabels.length ? `Ao confirmar, você autoriza avisos somente sobre este pedido: ${selectedNoticeLabels.join(", ")}.` : "Nenhum aviso selecionado. Acompanhe em Meus pedidos."} summary={<><span>{freightConfirmed?`Total do pedido · ${CHECKOUT_PAYMENT_LABELS[method]}`:"Subtotal · entrega a confirmar"}</span><b>{money(freightConfirmed?total:subtotal-safeDiscount)}</b></>}>
              <DflButton variant="primary" surface="light" className={styles.r35NotificationConfirm} data-dfl-theme-primary="true" type="button" onClick={() => { if (pricesChanged) openModal("cart"); else void finishOrder(receiveWhatsappUpdates); }} disabled={loading || !isOnline} aria-busy={loading}>
                {loading ? 'Confirmando… não feche esta tela' : !isOnline ? 'Reconecte para confirmar' : <span>Confirmar pedido</span>}
              </DflButton>
            </DflFooterBar>
          </div>
        ))}
      </div>
    </ModalBase>
  );
}
