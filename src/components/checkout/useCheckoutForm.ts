"use client";

/** Campos do formulário e estado de tela. */
import type { PixMoment } from "@/lib/pixMoment";
import { inheritedWhatsAppChoice, saveWhatsAppChoice } from "@/lib/noticePreference";
import { useLastCustomerOrder } from "@/hooks/useLastCustomerOrder";
import { usePaymentFacts } from "@/hooks/usePaymentFacts";
import { enabledMethods, categorySentence } from "@/lib/paymentFacts";
import { useState, useEffect, useRef } from "react";
import { type CouponEvidence } from "@/lib/cartCommercialEvidence";
import { useLinkedReward } from "@/lib/customerEmail/retentionIntent";
import { type CommercialSettings } from "@/lib/commercialSettings";
import { type OrderScheduleSlot } from "@/lib/orderScheduling";
import { DeliveryMode, DEFAULT_DELIVERY_FEE, deliveryTableCache, PaymentMethod } from "@/components/checkout/checkoutShared";
import type { useCheckoutSession } from "@/components/checkout/useCheckoutSession";

export function useCheckoutForm(m: ReturnType<typeof useCheckoutSession>) {
  const { currentUser } = m;
  const [step, setStep] = useState<1 | 2>(1);
  const [loading, setLoading] = useState(false);
  const [chosenDeliveryMode, setDeliveryMode] = useState<DeliveryMode>("delivery");
  const [customerName, setCustomerName] = useState("");
  const [userPhone, setUserPhone] = useState("");
  const [cep, setCep] = useState("");
  const [rua, setRua] = useState("");
  const [bairro, setBairro] = useState("");
  const [numero, setNumero] = useState("");
  const [complemento, setComplemento] = useState("");
  const [referencia, setReferencia] = useState("");
  const [manualMode, setManualMode] = useState(true);
  const [cepExpanded, setCepExpanded] = useState(false);
 /* DFL-SITE-R21-BAIRRO-PRIMEIRO */
  const [addressPickerOpen, setAddressPickerOpen] = useState(false);
  const [addressEditorOpen, setAddressEditorOpen] = useState(false);
  const [selectedAddressId, setSelectedAddressId] = useState("");
  const [deliveryFee, setDeliveryFee] = useState(DEFAULT_DELIVERY_FEE);
  const [deliveryStatus, setDeliveryStatus] = useState("");
  const [confirmedFeeDistrict,setConfirmedFeeDistrict]=useState("");
  const [configuredDistricts, setConfiguredDistricts] = useState<string[]>(() => deliveryTableCache?.list.map(item => String(item.nome ?? "")) ?? []);
 // DFL-R38-REACTIVE-DISTRICTS
  const [method, setMethod] = useState<PaymentMethod>("pix");
  // Sem pré-seleção: a escolha do cliente é o que decide se o pedido espera o Pix para sair.
  const [pixMoment, setPixMoment] = useState<PixMoment>("entrega");
  // Meios ligados agora no Admin; se o escolhido foi desligado, passa para o primeiro disponível.
  const paymentFacts = usePaymentFacts();
  const paymentOptions = enabledMethods(paymentFacts);
  // Bandeiras e vales só aparecem como a loja cadastrou; sem cadastro, nada é prometido.
  const cardAccepted = paymentFacts ? [categorySentence(paymentFacts, "brand"), categorySentence(paymentFacts, "voucher")].filter(Boolean).join(" ") : "";
  useEffect(() => { if (!paymentOptions.includes(method)) setMethod(paymentOptions[0]); }, [paymentOptions, method]);
  const [troco, setTroco] = useState("");
  const [orderObservation, setOrderObservation] = useState("");
  // R39: preferência de avisos inicialmente ligada na interface; NÃO concede autorização sozinha.
  // O opt-in só é gravado pelo clique na ação afirmativa específica de confirmação.
  const [receiveWhatsappUpdates, setWhatsappState] = useState(true);
  const noticeScope = currentUser?.uid ?? "";
  const lastConsent = (useLastCustomerOrder(currentUser).lastOrder as { whatsappNotificationsConsent?: unknown } | null)?.whatsappNotificationsConsent;
  useEffect(() => { setWhatsappState(inheritedWhatsAppChoice(noticeScope, lastConsent)); }, [noticeScope, lastConsent]);
  const setReceiveWhatsappUpdates = (next: boolean) => { setWhatsappState(next); saveWhatsAppChoice(noticeScope, next); };
  // VIS-CX05: e-mail começa desmarcado e só vale por escolha explícita; preferência explícita anterior é restaurada do rascunho.
  const [receiveOrderEmail,setReceiveOrderEmail]=useState(false);
  const [emailChoiceExplicit,setEmailChoiceExplicit]=useState(false);
  const [deviceNoticeActive,setDeviceNoticeActive]=useState(false);
  const emailEligible=Boolean(currentUser?.emailVerified&&currentUser.email);
  const selectedNoticeLabels=[...(receiveWhatsappUpdates?["WhatsApp"]:[]),...(emailEligible&&receiveOrderEmail?["E-mail"]:[]),...(deviceNoticeActive?["Notificações do aparelho"]:[])];
  const [pixCopied, setPixCopied] = useState(false);
  const [couponCode, setCouponCode] = useState("");
  const reapplyCouponRef = useRef("");
  const [manualAppliedCouponCode, setAppliedCouponCode] = useState("");
  const [manualAppliedRewardId, setAppliedRewardId] = useState("");
  const [manualDiscount, setDiscount] = useState(0);
  const [manualEvidence,setManualEvidence]=useState<CouponEvidence|null>(null);
  const linked = useLinkedReward(currentUser?.uid);
  const [couponMessage, setCouponMessage] = useState("");
  const [couponBase, setCouponBase] = useState<number | null>(null);
  const [couponChecking, setCouponChecking] = useState(false);
  const [commercialSettings, setCommercialSettings] = useState<CommercialSettings|null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [fallbackWhatsAppUrl, setFallbackWhatsAppUrl] = useState("");
  const [orderOutcomeUncertain, setOrderOutcomeUncertain] = useState(false);
  const [shopClosed, setShopClosed] = useState(false);
  const [operationMode,setOperationMode]=useState<string>("");
  const [testOrderAccess,setTestOrderAccess]=useState(false);
  const pickupOnly=operationMode==="platforms_pickup_only";
  // O modo da loja vale para o pedido, sem apagar a escolha do cliente: quando a entrega volta, ela volta junto.
  const deliveryMode: DeliveryMode = pickupOnly ? "pickup" : chosenDeliveryMode;
  const maintenance=operationMode==="test_open";
  const checkoutBlocked=maintenance&&!testOrderAccess;
  const [scheduleSlots, setScheduleSlots] = useState<OrderScheduleSlot[]>([]);
  const [scheduledFor, setScheduledFor] = useState("");
  const [scheduleExpanded, setScheduleExpanded] = useState(false);
  const [showAddressMap, setShowAddressMap] = useState(false);
  const [wantsSchedule, setWantsSchedule] = useState(false);
  const [scheduleLoading, setScheduleLoading] = useState(true);
  const [scheduleError, setScheduleError] = useState("");
  const [isOnline, setIsOnline] = useState(true);
  const [draftRecovered, setDraftRecovered] = useState(false);
  const [draftRecoveredAge, setDraftRecoveredAge] = useState<number | null>(null);
  const draftHydratedRef = useRef(false);
  const [guestDraftOffer,setGuestDraftOffer]=useState(false);
  const [guestDraftError,setGuestDraftError]=useState("");

  return { ...m, step, setStep, loading, setLoading, chosenDeliveryMode, pixMoment, setPixMoment, setDeliveryMode, customerName, setCustomerName, userPhone, setUserPhone, cep, setCep, rua, setRua, bairro, setBairro, numero, setNumero, complemento, setComplemento, referencia, setReferencia, manualMode, setManualMode, cepExpanded, setCepExpanded, addressPickerOpen, setAddressPickerOpen, addressEditorOpen, setAddressEditorOpen, selectedAddressId, setSelectedAddressId, deliveryFee, setDeliveryFee, deliveryStatus, setDeliveryStatus, confirmedFeeDistrict, setConfirmedFeeDistrict, configuredDistricts, setConfiguredDistricts, method, setMethod, paymentOptions, cardAccepted, troco, setTroco, orderObservation, setOrderObservation, receiveWhatsappUpdates, setReceiveWhatsappUpdates, receiveOrderEmail, setReceiveOrderEmail, emailChoiceExplicit, setEmailChoiceExplicit, setDeviceNoticeActive, emailEligible, selectedNoticeLabels, couponCode, setCouponCode, reapplyCouponRef, manualAppliedCouponCode, setAppliedCouponCode, manualAppliedRewardId, setAppliedRewardId, manualDiscount, setDiscount, manualEvidence, setManualEvidence, linked, couponMessage, setCouponMessage, couponBase, setCouponBase, couponChecking, setCouponChecking, commercialSettings, setCommercialSettings, errorMessage, setErrorMessage, fallbackWhatsAppUrl, setFallbackWhatsAppUrl, orderOutcomeUncertain, setOrderOutcomeUncertain, shopClosed, setShopClosed, setOperationMode, setTestOrderAccess, pickupOnly, deliveryMode, maintenance, checkoutBlocked, scheduleSlots, setScheduleSlots, scheduledFor, setScheduledFor, scheduleExpanded, setScheduleExpanded, showAddressMap, setShowAddressMap, wantsSchedule, setWantsSchedule, scheduleLoading, setScheduleLoading, scheduleError, setScheduleError, isOnline, setIsOnline, draftRecovered, setDraftRecovered, draftRecoveredAge, setDraftRecoveredAge, draftHydratedRef, guestDraftOffer, setGuestDraftOffer, guestDraftError, setGuestDraftError };
}
