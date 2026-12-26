"use client";
import { roundMoney } from "@/lib/money";
import { addressKey } from "@/lib/savedAddresses";
import { noteBaoOrder } from "@/lib/baoSignalClient";
import { CHECKOUT_PAYMENT_LABELS,type CheckoutPaymentMethod } from "@/lib/checkoutPaymentMethods";
import { usePaymentFacts } from "@/hooks/usePaymentFacts";
import { categorySentence, enabledMethods } from "@/lib/paymentFacts";
import { reloadPublicCatalog } from "@/lib/publicCatalogClient";
import { readCampaignOrigin } from "@/lib/commercialLinks";
import { describeAddonUnits } from "@/lib/addonQuantity";
import { DflButton } from "@/components/ui/DflButton";
import { DflField, DflSection, DflSegmented, DflLinkButton, DflRow, DflStepper, DflFooterBar, DflChips, dflInput, dflFieldPair } from "@/components/ui/form/DflForm";

import { DROPOFF_PLACES, preferredWindows, type DropoffPlace } from "@/lib/orderAgreement";
import { useEffect, useMemo, useRef, useState } from "react";
import {CommunicationNotice} from "@/components/health/CommunicationNotice";
import {CheckoutNoticeChannels} from "./CheckoutNoticeChannels";
import { MessageCircle, Check, Bike, ShoppingBag, Clock, Plus, Map as MapIcon, MessageSquare, Handshake, QrCode, CreditCard, Banknote, Bell, Ticket, ChevronRight, ShieldCheck, RefreshCw } from "lucide-react";
import { readGuestIdentity, saveGuestIdentity, rememberGuestOrder } from "@/lib/guestContinuity";
import { doc, getDoc, getDocFromServer, serverTimestamp } from "firebase/firestore";
import {couponEvidenceMatches,type CouponEvidence} from "@/lib/cartCommercialEvidence";
import { ModalBase } from "./ModalBase";
import { CheckoutAssistHelp } from "./CheckoutAssistHelp";
import { StreetSuggestions } from "./StreetSuggestions";
import { DistrictQuickPicker } from "./DistrictQuickPicker";
import { AddressMapPreview } from "./AddressMapPreview";
import { buildDistrictSupportMessage } from "@/lib/addressSupportMessage";
import { inspectCheckoutReviewSafety } from "@/lib/checkoutReviewSafety";
import { inspectCheckoutReadiness } from "@/lib/checkoutReadiness";
import { useUIStore } from "@/store/ui";
import { useCartStore } from "@/store/cart.store";
import { inspectLegacyCartForUnitDraft } from "@/lib/comboUnitCartDraft";
import { useAuthStore } from "@/store/auth.store";
import { useUserProfile } from "@/hooks/useUserProfile";
import { formatCEPBR, formatPhoneBR, phoneDigitsBR, phoneToE164BR, saveUserAddresses, saveUserProfile, type SavedAddress } from "@/lib/userProfile";
import { inspectDistrict, matchDeliveryRate, normalizeDistrict } from "@/lib/addressIntelligence";
import { streetNeedsClarification } from "@/lib/streetNameSafety";
import { recoverSavedDistrictForExactAddress } from "@/lib/addressDraftRepair";
import { db } from "@/lib/firebase";
import { createCustomerOrder } from "@/lib/orderRepository";
import { PlatformPickupNotice } from "@/components/ui/PlatformPickupNotice";
import { getCheckoutStoreAccess } from "@/lib/shopStatus";

import { findCustomerRewardByCode, rewardDiscount, rewardIsExpired } from "@/lib/rewards";
import { setRetentionIntent, useLinkedReward } from "@/lib/customerEmail/retentionIntent";
import { couponAvailability, couponDiscount, normalizeCoupon } from "@/lib/coupons";
import { isAdvancedCoupon, isPromotionalProduct, parseCouponRules, type CouponLine } from "@/lib/couponPolicy";
import styles from "./CheckoutModal.module.css";
import { canOfferManualOrderFallback } from "@/lib/checkoutFallbackSafety";
import { orderOutcomeNeedsReview } from "@/lib/orderOutcomeRecovery";
import { resolveCheckoutAttempt } from "@/lib/checkoutAttemptResolver";
import {checkoutCartDigest,reserveCheckoutFence,releaseCheckoutFence,existingCheckoutFence,listCheckoutFences,createCheckoutAttemptKey,hasUnresolvedCheckoutFence,readLegacyCheckoutAttempt,clearRecoveredCheckoutCart} from "@/lib/checkoutAttemptFence";
import { getCommercialSettings, type CommercialSettings } from "@/lib/commercialSettings";
import { projectDeliveryBenefit } from "@/lib/one/deliveryBenefit";
import { businessWhatsAppUrl } from "@/lib/businessContact";
import { buildOrderWhatsAppMessage } from "@/lib/orderWhatsApp";
import { haptic } from "@/lib/haptics";
import { flagField } from "@/lib/fieldFeedback";
import {
  clearCheckoutDraft,
  migrateGuestCheckoutDraft,
  readCheckoutDraft,
  takePreferredDeliveryMode,
  saveCheckoutDraft,
  checkoutDraftAgeMinutes,
  type CheckoutDraft,
} from "@/lib/checkoutDraft";

type PaymentMethod = CheckoutPaymentMethod;
type DeliveryMode = "delivery" | "pickup";

import { getDefaultDeliveryFee, SAFE_DEFAULT_DELIVERY_FEE, type DeliveryRate } from "@/lib/deliveryRates";
import { SchedulePicker } from "@/components/ui/checkout/SchedulePicker";
import { getOrderScheduleSlots, scheduleHumanLabel, type OrderScheduleSlot } from "@/lib/orderScheduling";
import { DflNotice } from "@/components/ui/DflNotice";

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

const DEFAULT_DELIVERY_FEE = SAFE_DEFAULT_DELIVERY_FEE;
const DELIVERY_CACHE_TTL = 5 * 60_000;
let deliveryTableCache: { at: number; list: DeliveryRate[]; defaultFee: number } | null = null;
let deliveryTableInflight: Promise<{ list: DeliveryRate[]; defaultFee: number }> | null = null;

async function getDeliveryTableCached() {
  if (deliveryTableCache && Date.now() - deliveryTableCache.at < DELIVERY_CACHE_TTL) return deliveryTableCache;
  if (deliveryTableInflight) return deliveryTableInflight;
  deliveryTableInflight = Promise.all([
    getDoc(doc(db, "TaxasDeEntrega", "bairros", "lista", "tabela")),
    getDefaultDeliveryFee(true),
  ]).then(([snap, defaultFee]) => {
    if(snap.metadata?.fromCache||snap.metadata?.hasPendingWrites)throw Error("DELIVERY_TABLE_NOT_CONFIRMED");
    const list = snap.exists() && Array.isArray(snap.data()?.data) ? snap.data().data as DeliveryRate[] : [];
    deliveryTableCache = { at: Date.now(), list, defaultFee };
    return deliveryTableCache;
  }).finally(() => { deliveryTableInflight = null; });
  return deliveryTableInflight;
}

const money = (value: number) =>
  BRL.format(value);

const normalizeText = (value: string) =>
  value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

export function CheckoutModal(){
  const user=useAuthStore(s=>s.currentUser),authLoading=useAuthStore(s=>s.loading);
  const closeModal=useUIStore(s=>s.closeModal);
  if(authLoading)return <ModalBase title="Preparando seu pedido" onClose={closeModal}><div className={styles.body} role="status">Preparando seu pedido. Sua sacola está salva.</div></ModalBase>;
  return <CheckoutScoped key={user?`account:${user.uid}`:"guest"}/>;
}
function CheckoutScoped() {
  const { closeModal, openModal } = useUIStore();
  const { items, getCartTotal, clearCart } = useCartStore();
  const currentUser = useAuthStore((s) => s.currentUser);
  const scopeMatches=()=>!useAuthStore.getState().loading&&(useAuthStore.getState().currentUser?.uid??null)===(currentUser?.uid??null);
  const { profile, loading: profileLoading, confirmed: profileConfirmed } = useUserProfile(currentUser);
  const hydratedProfileRef = useRef<string>("");
  const customerEditingRef = useRef(false);
  const submittingRef = useRef(false);
  const orderAttemptRef = useRef<string>("");
  const [dropoff, setDropoff] = useState<DropoffPlace | "">("");
  const [preferredWindow, setPreferredWindow] = useState("");
  const [agreementOpen, setAgreementOpen] = useState(false);
  const independentCartRef=useRef<string>("");
  const [pendingAttempts,setPendingAttempts]=useState<ReturnType<typeof listCheckoutFences>>([]);
  const [separatePurchaseOffer,setSeparatePurchaseOffer]=useState<string|null>(null);
  const couponRequestRef = useRef(0);
  const statusRefreshBusyRef = useRef(false);
  const couponCodeRef = useRef("");
  const manualRewardOwnerRef = useRef("");
  const numberInputRef = useRef<HTMLInputElement>(null);
  const r35NameRef = useRef<HTMLInputElement>(null);
  const r35PhoneRef = useRef<HTMLInputElement>(null);
  const r35StreetRef = useRef<HTMLInputElement>(null);
  const districtInputRef = useRef<HTMLInputElement>(null);
  const districtManuallyEditedRef = useRef(false);
  const scheduleSectionRef = useRef<HTMLElement>(null);
  const cepLookupRef = useRef("");
  const cepRequestRef = useRef(0);
  const deliveryFeeRequestRef = useRef(0); // R28: ignora respostas atrasadas de frete

  const orderAttemptStorageKey = currentUser?.uid
    ? `dfl:pending-order:${currentUser.uid}`
    : "dfl:pending-order:guest";

  const rememberOrderAttempt = (value: string) => {
    orderAttemptRef.current = value;

    if (
      orderAttemptStorageKey &&
      typeof window !== "undefined"
    ) {
      try {
        window.sessionStorage.setItem(
          orderAttemptStorageKey,
          value,
        );
      } catch {}
    }
  };

  const clearOrderAttempt = () => {
    releaseCheckoutFence(orderAttemptStorageKey,orderAttemptRef.current);
    setPendingAttempts(listCheckoutFences(orderAttemptStorageKey));
    orderAttemptRef.current = "";

    if (
      orderAttemptStorageKey &&
      typeof window !== "undefined"
    ) {
      try {
        window.sessionStorage.removeItem(
          orderAttemptStorageKey,
        );
      } catch {}
    }
  };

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
  const [cepExpanded, setCepExpanded] = useState(false); /* DFL-SITE-R21-BAIRRO-PRIMEIRO */
  const [addressPickerOpen, setAddressPickerOpen] = useState(false);
  const [addressEditorOpen, setAddressEditorOpen] = useState(false);
  const [selectedAddressId, setSelectedAddressId] = useState("");
  const [deliveryFee, setDeliveryFee] = useState(DEFAULT_DELIVERY_FEE);
  const [deliveryStatus, setDeliveryStatus] = useState("");
  const [confirmedFeeDistrict,setConfirmedFeeDistrict]=useState("");
  const [configuredDistricts, setConfiguredDistricts] = useState<string[]>(() => deliveryTableCache?.list.map(item => String(item.nome ?? "")) ?? []); // DFL-R38-REACTIVE-DISTRICTS
  const [method, setMethod] = useState<PaymentMethod>("pix");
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
  const [receiveWhatsappUpdates, setReceiveWhatsappUpdates] = useState(true);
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
  const linkedMessage = linked.code ? linked.loading ? "Consultando seu benefício…" : linked.error ? "Não foi possível validar o benefício. Confira a conexão ou remova-o para continuar." : !currentUser ? "Entre com sua conta para aproveitar o benefício recebido." : !linked.reward ? "Benefício não disponível nesta conta. Confira se entrou com a conta correta." : linkedDiscount > 0 ? `${money(linkedDiscount)} de benefício aplicado automaticamente.` : `Este benefício exige pedido mínimo de ${money(linked.reward.minOrder)}.` : "";
  const total = roundMoney(Math.max(0, subtotal + finalFee - safeDiscount));

  const phoneDigits = phoneDigitsBR(userPhone);
  // R27: a tabela de frete já está em cache; recompute sugestões apenas se o bairro ou a tabela mudar.
  const districtInspection = useMemo(() => inspectDistrict(bairro, configuredDistricts), [bairro, configuredDistricts]);
  const districtSuggestions = districtInspection.suggestions;
  const districtKnownToTable = configuredDistricts.some(name => normalizeDistrict(name) === normalizeDistrict(bairro));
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
    setScheduledFor(draft.scheduledFor || "");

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

  useEffect(()=>{
    const online=()=>setIsOnline(true), offline=()=>setIsOnline(false);
    const syncConnectivity=()=>setIsOnline(navigator.onLine);
    const onVisible=()=>{ if (document.visibilityState === "visible") syncConnectivity(); };
    syncConnectivity();
    window.addEventListener("online",online); window.addEventListener("offline",offline);
    window.addEventListener("pageshow",syncConnectivity);
    window.addEventListener("focus",syncConnectivity);
    document.addEventListener("visibilitychange",onVisible);
    return()=>{window.removeEventListener("online",online);window.removeEventListener("offline",offline);window.removeEventListener("pageshow",syncConnectivity);window.removeEventListener("focus",syncConnectivity);document.removeEventListener("visibilitychange",onVisible);};
  },[]);
  useEffect(() => {
    let alive = true;

    setScheduleLoading(true);
    setScheduleError("");

    void (async () => {
      try {
        const {
          status,
          testAccess,
        } =
          await getCheckoutStoreAccess(
            currentUser?.email,
          );

        if (!alive) return;

        setOperationMode(status.mode||"");setTestOrderAccess(testAccess);
        if(status.mode==="platforms_pickup_only")setStep(1);
        const closedForUser =
          !status.isOpen &&
          !testAccess;

        setShopClosed(
          closedForUser,
        );

        // DFL R293: agendamento e uma escolha independente do status aberto/fechado.
        // O servidor controla a agenda e as vagas; nao selecionar horarios automaticamente.
        const slots = await getOrderScheduleSlots();
        if (!alive) return;
        setScheduleSlots(slots);
        setScheduledFor((current) =>
          slots.some((slot) => slot.value === current && !slot.disabled) ? current : "",
        );
      } catch (error) {
        console.error(
          "Falha ao preparar agendamento",
          error,
        );
        if (alive) {
          setScheduleSlots([]);
          setScheduledFor("");
          setScheduleError(
            "Não foi possível consultar a agenda agora. Tente novamente em instantes.",
          );
        }
      } finally {
        if (alive) {
          setScheduleLoading(false);
        }
      }
    })();

    return () => {
      alive = false;
    };
  }, [currentUser?.email]);

  useEffect(() => {
    if (!currentUser || profileLoading) return;
    const hydrationKey = JSON.stringify({
      uid: currentUser.uid,
      version: profile?.profileVersion ?? 0,
      name: profile?.name ?? "",
      phone: profile?.phone ?? "",
      address: profile?.address ?? null,
      addresses: profile?.addresses ?? [],
    });
    if (hydratedProfileRef.current === hydrationKey) return;
    hydratedProfileRef.current = hydrationKey;
    if (customerEditingRef.current) {
      // Um rascunho antigo nao pode impedir a recuperacao do bairro do MESMO endereco.
      // Nunca recuperar se o cliente ja editou manualmente o campo.
      const known = profile?.addresses?.find(a => a.isDefault) || profile?.addresses?.[0] || profile?.address;
      const recovered = known && !districtManuallyEditedRef.current
        ? recoverSavedDistrictForExactAddress(
            { street: rua, number: numero, cep, district: bairro }, known,
          )
        : null;
      if (recovered && inspectDistrict(recovered, configuredDistricts).valid) {
        setBairro(recovered);
        setManualMode(true);
        // R20: hidratacao tardia nao fecha o formulario enquanto usuario edita.
        void calculateDeliveryFee(recovered);
      }
      return;
    }

    setCustomerName(profile?.name || currentUser?.displayName || "");
    setUserPhone(profile?.phone || "");
    const saved=profile?.addresses?.find(a=>a.isDefault)||profile?.addresses?.[0]||profile?.address;
    setCep(saved?.cep||""); setRua(saved?.street||""); setNumero(saved?.number||""); setBairro(saved?.district||""); setComplemento(saved?.complement||""); setReferencia(saved?.reference||"");
    if(saved?.street||saved?.district){setSelectedAddressId(saved.id||"address-1");setManualMode(true);setAddressEditorOpen(!inspectDistrict(saved.district).valid);if(saved.district && inspectDistrict(saved.district).valid)void calculateDeliveryFee(saved.district);}else setAddressEditorOpen(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser, profile, profileLoading]);


  const selectSavedAddress=(a:SavedAddress)=>{customerEditingRef.current=true;setSelectedAddressId(a.id);setCep(a.cep);setRua(a.street);setNumero(a.number);setBairro(a.district);setComplemento(a.complement);setReferencia(a.reference);setManualMode(true);setAddressPickerOpen(false);setAddressEditorOpen(!inspectDistrict(a.district).valid);if(a.district && inspectDistrict(a.district).valid)void calculateDeliveryFee(a.district);};
  const startNewCheckoutAddress=()=>{customerEditingRef.current=true;setSelectedAddressId("");setCep("");setRua("");setNumero("");setBairro("");setComplemento("");setReferencia("");setManualMode(true);setCepExpanded(false);setAddressPickerOpen(false);setAddressEditorOpen(true);setDeliveryStatus("");};
  // R54: somente apresentacao. Identificadores e tabela comercial nao mudam.
  const displayDistrict = (value: string) => value.trim().toLocaleLowerCase("pt-BR")
    .replace(/(^|[\s-])([a-zà-ÿ])/g, (_whole, separator: string, letter: string) => separator + letter.toLocaleUpperCase("pt-BR"));
  const savedAddresses = profile?.addresses || [];
  const selectedSavedAddress = savedAddresses.find((address) => address.id === selectedAddressId);
  const addressLimitReached = savedAddresses.length >= 3;
  const matchingSavedAddress = !isPickup && rua.trim() && numero.trim() && bairro.trim()
    ? savedAddresses.find(a => addressKey(a.district) === addressKey(bairro)
        && addressKey(a.street) === addressKey(rua)
        && addressKey(a.number) === addressKey(numero)
        && addressKey(a.complement || "") === addressKey(complemento || ""))
    : undefined;

  // V60.3: checagem leve, apenas com o checkout visível; sem listener Firestore.
  // O cache de 20 segundos do shopStatus limita leituras entre verificações.
  useEffect(() => {
    let alive = true;
    const refresh = async () => {
      if (!alive || document.visibilityState !== "visible" || statusRefreshBusyRef.current || submittingRef.current) return;
      statusRefreshBusyRef.current = true;
      try {
        const { status, testAccess } = await getCheckoutStoreAccess(currentUser?.email);
        if (!alive) return;
        setOperationMode(status.mode||"");setTestOrderAccess(testAccess);
        const closed = !status.isOpen && !testAccess;
        setShopClosed(closed);
        // O agendamento permanece disponivel mesmo com a loja aberta.
        // Uma falha na consulta de vagas nao bloqueia o pedido imediato.
        try {
          const slots = await getOrderScheduleSlots();
          if (!alive) return;
          setScheduleSlots(slots);
          setScheduledFor(previous => slots.some(slot => slot.value === previous && !slot.disabled) ? previous : "");
          setScheduleError("");
        } catch {
          if (alive) {
            setScheduleSlots([]);
            setScheduleError("Nao foi possivel consultar horarios agora. Pedidos imediatos continuam disponiveis se a loja estiver aberta.");
          }
        }
      } catch {
        // Falha de consulta não equivale a loja aberta.
        if (alive) setScheduleError("Não foi possível atualizar a disponibilidade. Confirme novamente antes de pedir.");
      } finally {
        statusRefreshBusyRef.current = false;
      }
    };
    const onFocus = () => { void refresh(); };
    const timer = window.setInterval(() => { void refresh(); }, 60_000);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [currentUser?.email]);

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
        setDeliveryStatus(`Taxa de referência para ${displayDistrict(found.nome || district)}: ${money(rate)}. Isenções e descontos são calculados no resumo do pedido.`);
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

  const handleSearchCep = async () => {
    const digits = cep.replace(/\D/g, "");
    if (digits.length !== 8) {
      setDeliveryStatus("Digite um CEP com 8 números.");
      return;
    }

    const requestId = ++cepRequestRef.current;
    cepLookupRef.current = digits;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8000);
    setLoading(true);
    setErrorMessage("");
    try {
      const response = await fetch(`https://viacep.com.br/ws/${digits}/json/`, { signal: controller.signal });
      if (!response.ok) throw new Error(`ViaCEP respondeu ${response.status}`);
      const data = await response.json();
      if (requestId !== cepRequestRef.current) return; // resposta antiga não altera novo endereço
      if (data.erro) {
        setManualMode(true);
        setDeliveryStatus("Não encontramos esse CEP. Você pode continuar normalmente pelo bairro, rua e número.");
        return;
      }
      const city = normalizeText(typeof data.localidade === "string" ? data.localidade : "");
      const uf = String(data.uf || "").toUpperCase();
      if (city !== "patos de minas" || uf !== "MG") {
        setRua(""); setBairro(""); setNumero(""); setManualMode(false);
        setDeliveryStatus("Este CEP fica fora da nossa área de entrega em Patos de Minas.");
        return;
      }
      const nextStreet = typeof data.logradouro === "string" ? data.logradouro : "";
      const nextDistrict = typeof data.bairro === "string" ? data.bairro : "";
      setRua(nextStreet);
      setBairro(nextDistrict);
      const districtVerified = inspectDistrict(nextDistrict).valid;
      setManualMode(true);
      setDeliveryStatus(districtVerified ? "Endereço encontrado. Confira o bairro." : "CEP localizado. Complete ou confirme o nome do bairro antes de continuar.");
      if (districtVerified) await calculateDeliveryFee(nextDistrict);
      window.setTimeout(() => { numberInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }); numberInputRef.current?.focus(); }, 80);
    } catch (error) {
      if (requestId !== cepRequestRef.current) return;
      console.error("Erro ao consultar CEP", error);
      cepLookupRef.current = "";
      setManualMode(true);
      setDeliveryStatus(controller.signal.aborted
        ? "A consulta do CEP demorou demais. Confira a conexão ou preencha manualmente."
        : "Não foi possível consultar o CEP. Tente novamente ou preencha manualmente.");
    } finally {
      window.clearTimeout(timer);
      if (requestId === cepRequestRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    if (manualMode || addressEditorOpen === false) return;
    const digits = cep.replace(/\D/g, "");
    if (digits.length !== 8 || cepLookupRef.current === digits) return;
    cepLookupRef.current = digits;
    void handleSearchCep();
  }, [cep, manualMode, addressEditorOpen]);

  const focusCheckoutIssue = (kind: "address" | "schedule" | "district") => {
    window.setTimeout(() => {
      const target = kind === "schedule" ? scheduleSectionRef.current : kind === "district" ? districtInputRef.current : numberInputRef.current;
      target?.scrollIntoView({ behavior: "smooth", block: "center" });
      if (kind === "address") numberInputRef.current?.focus();
      if (kind === "district") districtInputRef.current?.focus();
    }, 60);
  };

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

      const cartDigest=await checkoutCartDigest(submittedCart);if(!scopeMatches())return;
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
          metodoPagamento: method, trocoPara: method === "dinheiro" ? (troco.trim() || null) : null, observacao: orderObservation.trim() || null, agreement: agreementPayload(),
          endereco: finalAddress, tipoEntrega: deliveryMode, status: isScheduledOrder ? "Agendado" : "Pendente", isAgendamento: isScheduledOrder,
          scheduledFor: isScheduledOrder ? selectedSchedule : null, scheduledLabel: isScheduledOrder ? scheduleHumanLabel(selectedSchedule) : null, scheduleWindowMinutes: isScheduledOrder ? 30 : null,
          whatsappNotificationsConsent: consentChoice,
          orderEmailRequested: false,
          sourceSystem: "dfl_site", orderSchemaVersion: 3, customerMode: "guest", checkoutChannel: "site", handoffChannel: "whatsapp", recoveredCheckout: draftRecovered, campaignOrigin: readCampaignOrigin(),
          customerSnapshot: { id: "", name: customerName.trim() || "Cliente", email: "", phone: userPhone.trim(), phoneE164: `+55${phoneDigits}` },
          deliverySnapshot: isPickup ? null : { cep: cep.trim(), street: rua.trim(), number: numero.trim(), district: bairro.trim(), complement: complemento.trim(), reference: referencia.trim() },
        };
        const created=await createCustomerOrder({ userId: null, order: guestOrder, subtotal, discount: safeDiscount > 0 && appliedCouponCode ? { code: appliedCouponCode, rewardId: null, expectedDiscount: safeDiscount } : null });
        confirmedOrderId = created.id; confirmedPixKey = created.pixKey;
        const guestMessage=buildOrderWhatsAppMessage({registered:true,orderId:created.id,customerName:customerName.trim()||"Cliente",phone:userPhone.trim(),items:items.map((item)=>({quantity:item.quantity,name:item.name,price:item.price,addons:item.selectedAddons?.map((addon)=>addon.name)??[],observation:item.observation})),deliveryMode,address:isPickup?"Retirada no balcão":finalAddress,district:bairro.trim(),complement:complemento.trim(),reference:referencia.trim(),subtotal,deliveryFee:finalFee,discount:safeDiscount,couponCode:appliedCouponCode,total,paymentMethod:method,changeFor:troco,orderObservation,scheduledLabel:isClosed?scheduleHumanLabel(selectedSchedule):undefined});
        const whatsappUrl=businessWhatsAppUrl(guestMessage);
        saveGuestIdentity({name:customerName.trim()||"Cliente",phone:userPhone.trim(),lastDeliveryMode:chosenDeliveryMode,paymentPreference:method,...(isPickup?{}:{cep:cep.trim(),street:rua.trim(),number:numero.trim(),district:bairro.trim(),complement:complemento.trim(),reference:referencia.trim()})});
        const guestSaved=rememberGuestOrder({id:created.id,trackingKey:orderAttemptRef.current,status:isScheduledOrder?"Agendado":"Pendente",total,deliveryMode,scheduledFor:isScheduledOrder?selectedSchedule:null,scheduledLabel:isScheduledOrder?scheduleHumanLabel(selectedSchedule):null,createdAt:Date.now(),customerName:customerName.trim()||"Cliente",items:items.map(item=>({name:item.name,quantity:item.quantity}))});
        if(!scopeMatches())return;
        const cartCleared = guestSaved?clearConfirmedCart():false; if(guestSaved){clearOrderAttempt();clearCheckoutDraft(null);}
        noteBaoOrder();
        openModal("order-success",{orderId:created.id,isScheduled:isScheduledOrder,deliveryMode,total,whatsappUrl,paymentMethod:method,changeFor:method==="dinheiro"?cashValue??undefined:undefined,pixKey:method==="pix"?created.pixKey:undefined,cartPreserved:!cartCleared,localReceiptUnavailable:!guestSaved,rescueMessage:guestMessage});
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
        campaignOrigin: readCampaignOrigin(),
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

      const whatsappMessage = buildOrderWhatsAppMessage({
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
        paymentMethod: method,
        changeFor: troco,
        orderObservation,
        scheduledLabel: isScheduledOrder ? scheduleHumanLabel(selectedSchedule) : undefined,
      });

      const whatsappUrl = businessWhatsAppUrl(whatsappMessage);

      const cartCleared = clearConfirmedCart();
      clearOrderAttempt();
      if (linked.reward && appliedRewardId === linked.reward.id && safeDiscount > 0) setRetentionIntent("");
      clearCheckoutDraft(currentUser.uid);

      openModal("order-success", {
        orderId: created.id,
        isScheduled: isClosed,
        deliveryMode,
        total,
        whatsappUrl,
        paymentMethod: method,
        changeFor: method === "dinheiro" ? cashValue ?? undefined : undefined,
        pixKey: method === "pix" ? created.pixKey : undefined,
        cartPreserved: !cartCleared,
        rescueMessage: whatsappMessage,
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
            deliveryMode,
            total,
            whatsappUrl: "",
            paymentMethod: method,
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
      const fallbackMessage = buildOrderWhatsAppMessage({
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
        paymentMethod: method,
        changeFor: troco,
        orderObservation,
        scheduledLabel: (shopClosed || wantsSchedule) && scheduledFor ? scheduleHumanLabel(scheduledFor) : undefined,
      });
      // Resposta incerta pode significar pedido já registrado: proibir duplicidade por WhatsApp.
      // V86 R4 e V88: regras de adicionais jamais abrem pedido manual paralelo.
      const addonRuleRejected = code === "ADDON_SELECTION_INVALID" ||
        code === "ADDON_POLICY_INVALID" ||
        code === "ADDON_GROUP_INVALID" ||
        code === "ADDON_GROUP_SELECTION_INVALID";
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
        setAppliedCouponCode("");
        setAppliedRewardId("");
        setDiscount(0);
        setCouponMessage("O cupom ou benefício mudou desde a validação. Aplique o código novamente.");
        setErrorMessage("Revise o cupom ou benefício antes de confirmar. Sua sacola foi preservada.");
      } else if (code === "PAYMENT_DISABLED") {
        setErrorMessage("Essa forma de pagamento não está mais disponível. Escolha outra; sua sacola foi preservada.");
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

  return (
    <ModalBase title={step === 1 ? "Finalizar pedido" : "Confirme seu pedido"} onClose={closeModal}>
      <div className={styles.body}>
        {pickupOnly&&<PlatformPickupNotice compact initiallyCollapsed/>}
        {checkoutBlocked&&<DflNotice tone="error" title="Estamos em manutenção" actionLabel="Voltar à sacola" onAction={()=>openModal("cart")}>Pedidos e agendamentos indisponíveis. Sua sacola permanece salva.</DflNotice>}
        {!isOnline && <DflNotice tone="warning" title="Sem conexão">Sua sacola e os dados deste checkout ficam preservados neste aparelho. Reconecte antes de confirmar.</DflNotice>}
        {guestDraftOffer&&<section className={styles.recoveryBanner} aria-label="Recuperar rascunho de convidado"><div><strong>Você tem um pedido não finalizado neste aparelho</strong><span>Use somente se os dados forem seus. Seus pedidos anteriores não serão alterados.</span>{guestDraftError&&<span role="alert">{guestDraftError}</span>}<div className={styles.guestDraftActions}><button type="button" onClick={importGuestDraft}>Recuperar meu pedido</button><button type="button" onClick={()=>{setGuestDraftOffer(false);setGuestDraftError("")}}>Usar dados da conta</button></div></div></section>}
        {draftRecovered && <div className={styles.recoveryBanner} role="status"><div><strong>Seu pedido estava te esperando</strong><span>{draftRecoveredAge === null ? "Recuperamos os dados recentes deste aparelho." : draftRecoveredAge < 1 ? "Recuperamos o que você preenchia agora há pouco." : draftRecoveredAge < 60 ? `Recuperamos seu checkout de há ${draftRecoveredAge} min.` : `Recuperamos seu checkout de há ${Math.floor(draftRecoveredAge / 60)}h.`} Continue sem preencher tudo de novo.</span></div><button type="button" aria-label="Fechar aviso" onClick={() => setDraftRecovered(false)}>×</button></div>}
        {(errorMessage && orderOutcomeUncertain || pendingAttempts.length>0) && <section className={styles.uncertainOrderAction} role="status" aria-label="Verificação de pedido após instabilidade">
          <strong>Seu pedido pode ter chegado à loja.</strong>
          <p>Não envie novamente nem finalize pelo WhatsApp enquanto esta tentativa não for esclarecida. Confira Meus Pedidos e, se necessário, confirme diretamente com a loja antes de fazer outra compra.</p>
          {pendingAttempts.length>0?pendingAttempts.map((entry,index)=><button key={entry.key} type="button" disabled={loading} onClick={()=>void recoverAttempt(entry.key)}>Conferir pedido {pendingAttempts.length>1?index+1:""}</button>):<button type="button" disabled={loading} onClick={()=>void recoverAttempt()}>Conferir pedido</button>}
          {separatePurchaseOffer&&<><p>Uma compra anterior ainda pode chegar à loja. Só prossiga se esta sacola for uma compra separada.</p><button type="button" disabled={loading} onClick={()=>{independentCartRef.current=separatePurchaseOffer;setSeparatePurchaseOffer(null);setOrderOutcomeUncertain(false);setErrorMessage("Compra separada selecionada. Revise e confirme; a tentativa anterior continuará disponível para consulta.");}}>Continuar com outra compra</button></>}
          <button type="button" onClick={() => { haptic("step"); openModal("orders"); }}>Conferir Meus Pedidos</button>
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
                    <span className={styles.locationMark} aria-hidden="true">⌂</span>
                    <div><span className={styles.addressLabelRow}><b>{selectedSavedAddress?.label || "Endereço"}</b>{selectedSavedAddress?.isDefault && <em>Padrão</em>}</span><strong>{rua}, {numero}</strong><span>{bairro}{cep ? ` · CEP ${cep}` : ""}</span>{complemento && <small>{complemento}</small>}</div>
                  </div>
                  <button className={styles.editAddress} type="button" onClick={() => {
                    customerEditingRef.current = true;
                    setAddressPickerOpen(false);
                    setAddressEditorOpen(true);
                  }}>Editar este endereço</button>
                  <button className={styles.changeAddress} type="button" onClick={()=>setAddressPickerOpen(true)}><span><strong>Receber em outro endereço</strong><small>Escolha outro endereço salvo ou cadastre um novo</small></span><b aria-hidden="true">›</b></button>
                </>}
                {addressPickerOpen && <div className={styles.addressSheet} role="dialog" aria-modal="true" aria-label="Escolha um endereço">
                  <button className={styles.addressSheetBackdrop} type="button" aria-label="Fechar" onClick={()=>setAddressPickerOpen(false)} />
                  <div className={styles.addressSheetPanel}><div className={styles.sheetHandle}/><div className={styles.sheetHead}><div><strong>Escolha um endereço</strong><span>Onde você quer receber este pedido?</span></div><button type="button" onClick={()=>setAddressPickerOpen(false)} aria-label="Fechar">×</button></div>
                    <div className={styles.savedAddressList}>{savedAddresses.map(address=><button type="button" key={address.id} data-active={address.id===selectedAddressId} onClick={()=>selectSavedAddress(address)}><span className={styles.radioDot}/><span className={styles.savedAddressCopy}><span><b>{address.label}</b>{address.isDefault&&<em>Padrão</em>}</span><strong>{address.street}, {address.number}</strong><small>{address.district}{address.cep ? ` · CEP ${address.cep}` : ""}</small></span></button>)}</div>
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
                     {bairro.trim() && districtInspection.valid && <button type="button" onClick={() => void calculateDeliveryFee(bairro)} disabled={loading} aria-label="Consultar novamente a taxa para o bairro informado">Consultar taxa deste bairro</button>}
                      {!bairro.trim() && <a href={businessWhatsAppUrl("Olá! Preciso de ajuda para identificar meu bairro ou preencher o endereço no site. Esta mensagem é somente um pedido de orientação; não estou enviando nem confirmando uma compra.")} target="_blank" rel="noopener noreferrer">Não encontrou seu bairro? Pedir ajuda</a>}
                      {bairro.trim() && <a href={businessWhatsAppUrl(buildDistrictSupportMessage(bairro))} target="_blank" rel="noopener noreferrer">Conferir este bairro com atendimento</a>}
                     <small>Você pode continuar preenchendo manualmente. O WhatsApp acima é só atendimento: não envia a sacola nem registra pedido.</small>
                     </div>
                   </details>
                  {addressReady && <DflButton variant="primary" surface="light" className={styles.confirmAddress} type="button" onClick={() => {
                     // Fecha apenas a edicao visual; cadastro persiste depois de confirmar a compra.
                     setAddressEditorOpen(false);
                     setAddressPickerOpen(false);
                   }}>Usar este endereço ✓</DflButton>}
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
                    <strong>✓ {scheduleHumanLabel(scheduledFor)}</strong>
                    <button type="button" onClick={() => setScheduleExpanded(true)}>Alterar horário</button>
                  </div>
                ) : !scheduleExpanded ? (
                  <button type="button" className={styles.r55ScheduleReveal} onClick={() => setScheduleExpanded(true)}>
                    Ver horários disponíveis
                  </button>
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
            <CheckoutAssistHelp checkoutStep={step} hasError={Boolean(errorMessage)} uncertain={orderOutcomeUncertain} />
            <DflFooterBar
              note={!readiness.ready&&readiness.next&&Boolean(customerName.trim()||userPhone.trim()||bairro.trim()||rua.trim()||numero.trim()||scheduledFor)?<>{readiness.next.hint} <DflLinkButton onClick={focusNextCheckoutField}>Ir ao campo</DflLinkButton></>:undefined}
              summary={<><span>{!freightConfirmed?"Subtotal · entrega a calcular":isPickup?"Total":`Total com entrega ${finalFee===0?"grátis":money(finalFee)}`}</span><b>{money(freightConfirmed?total:subtotal-safeDiscount)}</b></>}>
              <DflButton variant="primary" surface="light" className={styles.primary} data-dfl-theme-primary="true" type="button" onClick={() => { setErrorMessage(""); if (canAdvance && (!(shopClosed || wantsSchedule) || Boolean(scheduledFor))) {setStep(2);if(!freightConfirmed)void retryFreight();} else { flagPendingRef.current = true; focusNextCheckoutField(); setErrorMessage(!nameReady ? "Informe seu nome para o pedido." : !phoneReady ? "Informe um WhatsApp válido com DDD." : !addressReady ? (!isPickup && !bairro.trim() ? "Falta informar o bairro da entrega. Preencha o campo Bairro." : !districtInspection.valid && !isPickup ? "Informe o nome completo do bairro e confira o endereço." : "Complete o endereço para continuar.") : "Escolha um horário disponível para o agendamento."); if (!nameReady || !phoneReady) { const field = !nameReady ? r35NameRef.current : r35PhoneRef.current; field?.scrollIntoView({ behavior: "smooth", block: "center" }); field?.focus({ preventScroll: true }); } else if (!isPickup && !addressReady && !districtInspection.valid) { setManualMode(true); setAddressEditorOpen(true); focusCheckoutIssue("district"); } ; }}}>Continuar</DflButton>
            </DflFooterBar>
          </div>
        ) : (
          <div className={styles.stack}>
            {(!finalReview.ready||orderOutcomeUncertain)&&<section className={styles.r36ReviewCard} data-kind={finalReview.kind} role="status" aria-label="Verificacao da revisao final">
              <div><strong>{orderOutcomeUncertain?<><ShieldCheck size={20} aria-hidden="true"/>Estamos verificando seu pedido</>:finalReview.title}</strong><p>{finalReview.message}</p>{orderOutcomeUncertain&&<p className={styles.doNotRepeat}>Não faça outro pedido ainda. Assim você não compra nem paga duas vezes.</p>}</div>
              {!finalReview.ready && !orderOutcomeUncertain && <button type="button" onClick={() => setStep(1)}>Corrigir dados</button>}
              {orderOutcomeUncertain && <button type="button" className={styles.verifyOrder} onClick={() => void recoverAttempt()} disabled={loading}><RefreshCw size={17} aria-hidden="true"/>{loading?"Verificando…":"Verificar pedido"}</button>}
              {orderOutcomeUncertain && <button type="button" onClick={() => openModal("orders")}>Conferir Meus Pedidos</button>}
            </section>}
            <section className={styles.receiveCard}><div><strong>{customerName || (isPickup ? "Retirada no balcão" : "Entrega no endereço")}</strong><span>{isPickup ? "Retirada no balcão · sem taxa de entrega" : `${rua}, ${numero} - ${bairro}${complemento ? ` · ${complemento}` : ""}${referencia ? ` · Ref.: ${referencia}` : ""}`}</span><small>{userPhone}</small>{!isPickup&&agreementSummary&&<small>Pedido para a entrega: {agreementSummary}</small>}</div><button type="button" onClick={() => setStep(1)}>Editar</button></section>
            <section className={styles.r77ItemsReview} aria-labelledby="r77-checkout-items-title">
              <div className={styles.r77ItemsReviewHead}>
                <div><strong id="r77-checkout-items-title">Itens do pedido</strong></div>
                <button type="button" onClick={() => openModal("cart")} disabled={loading}>Editar itens</button>
              </div>
              <ul className={styles.r77ItemsReviewList}>
                {items.map((item) => <li key={item.cartId}>
                  <div className={styles.r77ItemsReviewCopy}>
                    <strong>{item.quantity}× {item.name}</strong>
                    {Boolean(item.selectedAddons?.length) && <small>Adicionais: {describeAddonUnits(item.selectedAddons ?? [])}</small>}
                    {Boolean(item.observation?.trim()) && <small>Observação: {item.observation?.trim()}</small>}
                  </div>
                  <b>{money(item.price * item.quantity)}</b>
                </li>)}
              </ul>
            </section>
            <details className={styles.r63CouponDisclosure} open={linked.code ? true : undefined}>
              <summary><Ticket size={18} aria-hidden="true"/>Tenho um cupom<ChevronRight size={18} aria-hidden="true"/></summary>
            <section className={styles.card}><div className={styles.cardTitle}><div><strong>Cupom ou benefício</strong><span>Você também pode usar aqui um código liberado pela fidelidade.</span></div></div><div className={styles.inline}><input className={styles.input} placeholder="Código do cupom" aria-label="Código do cupom ou benefício" value={linked.reward?.code ?? couponCode} maxLength={32} autoComplete="off" autoCapitalize="characters" spellCheck={false} onChange={(event) => changeCouponCode(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void applyCoupon(); } }}/><button className={styles.yellowButton} type="button" onClick={() => void applyCoupon()} disabled={loading || couponChecking || !!linked.reward || !couponCode.trim()}>{couponChecking ? "Verificando…" : "Aplicar"}</button></div>{(linkedMessage || couponMessage || manualReviewNeeded) && <span className={safeDiscount > 0 ? styles.couponOk : styles.couponError} role={safeDiscount > 0 ? "status" : "alert"}>{linkedMessage || (manualReviewNeeded?"O pedido ou a conta mudou. Valide o cupom novamente.":couponMessage)}</span>}{manualReviewNeeded&&<DflButton variant="secondary" surface="light" onClick={()=>{changeCouponCode("");setAppliedCouponCode("");setAppliedRewardId("");setDiscount(0);setManualEvidence(null);setCouponMessage("");}}>Remover cupom</DflButton>}{linked.error&&<DflButton variant="secondary" surface="light" onClick={linked.retry}>Atualizar benefício</DflButton>}{linked.code && <DflButton variant="secondary" surface="light" className={styles.secondary} onClick={()=>setRetentionIntent("")}>Remover benefício selecionado</DflButton>}</section>
            </details>
            <section className={styles.totalCard}><div><span>Subtotal</span><b>{money(subtotal)}</b></div><div><span>{isPickup ? "Retirada" : "Entrega"}</span><b data-free={freightConfirmed&&finalFee === 0}>{!freightConfirmed ? "A confirmar" : isPickup ? "Sem taxa" : finalFee === 0 ? "Grátis" : money(finalFee)}</b></div>{safeDiscount > 0 && <div className={styles.discount}><span>Desconto {appliedCouponCode ? `(${appliedCouponCode})` : ""}</span><b>-{money(safeDiscount)}</b></div>}<div className={styles.total}><strong>Total</strong><strong>{freightConfirmed?money(total):"A confirmar"}</strong></div>{!freightConfirmed&&<button type="button" className={styles.secondary} onClick={()=>void retryFreight()}>Conferir taxa e total</button>}{freightConfirmed && !isPickup && finalFee === 0 && <small>{hasFreeDelivery ? `Você ganhou entrega grátis por atingir o valor mínimo${freeThreshold ? ` de ${money(freeThreshold)}` : ""}.` : deliveryFee === 0 && bairro.trim() ? `Entrega grátis configurada para ${bairro.trim()}.` : "Entrega grátis aplicada a este pedido."}</small>}</section>
            <DflSection title="Como você quer pagar?">
              <div className={styles.payTiles} role="group" aria-label="Forma de pagamento">{paymentOptions.map((option) => <button type="button" key={option} data-active={method === option} aria-pressed={method === option} onClick={() => setMethod(option)}>{option === "pix" ? <QrCode aria-hidden="true"/> : option === "cartao" ? <CreditCard aria-hidden="true"/> : <Banknote aria-hidden="true"/>}<b>{option === "pix" ? "Pix" : option === "cartao" ? "Cartão" : "Dinheiro"}</b></button>)}</div>
            </DflSection>
            {method === "pix" && <p className={styles.payNote}>Primeiro registramos o pedido. Na tela seguinte você copia a chave, confere o valor e envia o comprovante.</p>}
            {method === "cartao" && cardAccepted && <p className={styles.payNote}>{cardAccepted}</p>}
            {method === "dinheiro" && <DflField label="Troco para quanto?" aside={<span>opcional</span>}><input className={dflInput} placeholder="Ex.: 100,00" value={troco} onChange={(event) => setTroco(event.target.value)} inputMode="decimal"/></DflField>}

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
                onClick={() => setReceiveWhatsappUpdates(previous => !previous)}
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
              <DflButton variant="primary" surface="light" className={styles.r35NotificationConfirm} data-dfl-theme-primary="true" type="button" onClick={() => void finishOrder(receiveWhatsappUpdates)} disabled={loading || !isOnline} aria-busy={loading}>
                {loading ? 'Confirmando… não feche esta tela' : !isOnline ? 'Reconecte para confirmar' : <span>Confirmar pedido</span>}
              </DflButton>
            </DflFooterBar>
          </div>
        ))}
      </div>
    </ModalBase>
  );
}
// DFL-R34-CHECKOUT-ASSISTED
// DFL-R35-CHECKOUT-FOCUS
// DFL-R36-REVIEW-PREFLIGHT
