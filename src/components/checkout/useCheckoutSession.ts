"use client";

/** Sessão do pedido: conta, sacola, referências de campo e identidade da tentativa (idempotência). */
import { type DropoffPlace } from "@/lib/orderAgreement";
import { useRef, useState } from "react";
import { useUIStore } from "@/store/ui";
import { useCartStore } from "@/store/cart.store";
import { useAuthStore } from "@/store/auth.store";
import { useUserProfile } from "@/hooks/useUserProfile";
import { listCheckoutFences, releaseCheckoutFence } from "@/lib/checkoutAttemptFence";

export function useCheckoutSession() {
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
  const deliveryFeeRequestRef = useRef(0);
 // R28: ignora respostas atrasadas de frete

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

  return { closeModal, openModal, items, getCartTotal, clearCart, currentUser, scopeMatches, profile, profileLoading, profileConfirmed, hydratedProfileRef, customerEditingRef, submittingRef, orderAttemptRef, dropoff, setDropoff, preferredWindow, setPreferredWindow, agreementOpen, setAgreementOpen, independentCartRef, pendingAttempts, setPendingAttempts, separatePurchaseOffer, setSeparatePurchaseOffer, couponRequestRef, statusRefreshBusyRef, couponCodeRef, manualRewardOwnerRef, numberInputRef, r35NameRef, r35PhoneRef, r35StreetRef, districtInputRef, districtManuallyEditedRef, scheduleSectionRef, cepLookupRef, cepRequestRef, deliveryFeeRequestRef, orderAttemptStorageKey, rememberOrderAttempt, clearOrderAttempt };
}
