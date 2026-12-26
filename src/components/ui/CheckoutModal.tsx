"use client";

import { ModalBase } from "./ModalBase";
import { useUIStore } from "@/store/ui";
import { useAuthStore } from "@/store/auth.store";
import styles from "./CheckoutModal.module.css";
import { useCheckoutSession } from "@/components/checkout/useCheckoutSession";
import { useCheckoutForm } from "@/components/checkout/useCheckoutForm";
import { useCheckoutPricing } from "@/components/checkout/useCheckoutPricing";
import { useCheckoutDraft } from "@/components/checkout/useCheckoutDraft";
import { useCheckoutStore } from "@/components/checkout/useCheckoutStore";
import { useCheckoutAddress } from "@/components/checkout/useCheckoutAddress";
import { useCheckoutCoupon } from "@/components/checkout/useCheckoutCoupon";
import { useCheckoutReview } from "@/components/checkout/useCheckoutReview";
import { useCheckoutSubmit } from "@/components/checkout/useCheckoutSubmit";
import { CheckoutView } from "@/components/checkout/CheckoutView";

export function CheckoutModal(){
  const user=useAuthStore(s=>s.currentUser),authLoading=useAuthStore(s=>s.loading);
  const closeModal=useUIStore(s=>s.closeModal);
  if(authLoading)return <ModalBase title="Preparando seu pedido" onClose={closeModal}><div className={styles.body} role="status">Preparando seu pedido. Sua sacola está salva.</div></ModalBase>;
  return <CheckoutScoped key={user?`account:${user.uid}`:"guest"}/>;
}

function CheckoutScoped() {
  const s0 = useCheckoutSession();
  const s1 = useCheckoutForm(s0);
  const s2 = useCheckoutPricing(s1);
  const s3 = useCheckoutDraft(s2);
  const s4 = useCheckoutStore(s3);
  const s5 = useCheckoutAddress(s4);
  const s6 = useCheckoutCoupon(s5);
  const s7 = useCheckoutReview(s6);
  const model = useCheckoutSubmit(s7);
  return <CheckoutView model={model} />;
}

// DFL-R34-CHECKOUT-ASSISTED
// DFL-R35-CHECKOUT-FOCUS
// DFL-R36-REVIEW-PREFLIGHT
