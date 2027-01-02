"use client";

import { type ReactNode, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import styles from "./AppShell.module.css";
import { CustomerPwaRuntime } from "@/components/home/CustomerPwaRuntime";
import { CustomerRewardIntent } from "@/components/home/CustomerRewardIntent";
import { Header } from "@/components/layout/Header";
import { HmlEnvironmentStrip } from "@/components/layout/HmlEnvironmentStrip";
import { HmlExternalGuard } from "@/components/layout/HmlExternalGuard";
import { MetaPixelRuntime } from "@/components/layout/MetaPixelRuntime";
import { DFLAssist } from "@/components/layout/DFLAssistLazy";
import { DFLAssistInvitation } from "@/components/layout/DFLAssistInvitation";
import { DFLAssistFloatingNudge } from "@/components/layout/DFLAssistFloatingNudge";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import { Footer } from "@/components/layout/Footer";
import { VisualCampaignProvider } from "@/components/layout/VisualCampaignProvider";
import { PrivacyBanner } from "@/components/ui/PrivacyBanner";







import { CartToast } from "@/components/ui/CartToast";
import { useUIStore } from "@/store/ui";
import { useOverlayBackButton } from "@/hooks/useOverlayBackButton";
import { useAuthStore } from "@/store/auth.store";
import { useCartStore } from "@/store/cart.store";
import { checkoutWasOpen, rememberCheckoutOpen } from "@/lib/checkoutResume";
import { auth } from "@/lib/firebaseAuth";
import { onAuthStateChanged } from "firebase/auth";

// Carregados somente ao abrir a respectiva tela. Produto e sacola são o caminho da compra: chegam quando o aparelho fica
// ocioso, para que uma queda de conexão não deixe o toque sem resposta.
const MobileDrawerMenu = dynamic(() => import("@/components/layout/MobileDrawerMenu").then(m => m.MobileDrawerMenu));
const LoginModal = dynamic(() => import("@/components/auth/LoginModal").then(m => m.LoginModal));
const LoginIntentModal = dynamic(() => import("@/components/auth/LoginIntentModal").then(m => m.LoginIntentModal));
const TermsModal = dynamic(() => import("@/components/ui/TermsModal").then(m => m.TermsModal));
const RewardsBoundary = dynamic(() => import("@/components/ui/RewardsBoundary").then(m => m.RewardsBoundary));
const loadCart = () => import("@/components/ui/CartModal").then(m => m.CartModal);
const CartModal = dynamic(loadCart);
const loadProduct = () => import("@/components/ui/ProductDetailsModal").then(m => m.ProductDetailsModal);
const ProductDetailsModal = dynamic(loadProduct);
const OrdersModal = dynamic(() => import("@/components/ui/OrdersModal").then(m => m.OrdersModal));
const CheckoutModal = dynamic(() => import("@/components/ui/CheckoutModal").then(m => m.CheckoutModal));
const OrderSuccessModal = dynamic(() => import("@/components/ui/OrderSuccessModal").then(m => m.OrderSuccessModal));
const RewardsModal = dynamic(() => import("@/components/ui/RewardsModal").then(m => m.RewardsModal));
const AccountModal = dynamic(() => import("@/components/ui/AccountModal").then(m => m.AccountModal));

type Props = { children: ReactNode };

export function AppShell({ children }: Props) {
  const pathname = usePathname();
  // R253: isolate confidential tracking from commerce state, auth, banners and assistant.
  if (pathname === '/acompanhar' || pathname === '/preferencias-email') return <>{children}</>;
  return <CommerceShell>{children}</CommerceShell>;
}

function CommerceShell({ children }: Props) {
  const pathname = usePathname();
  const [adminHost, setAdminHost] =
    useState(false);

  const routeIsAdmin =
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === "/hml"; // ferramenta interna: sem vitrine, rodapé nem aviso de cookies

  const isAdmin =
    routeIsAdmin ||
    adminHost;

  useEffect(() => {
    // Produto e sacola chegam no primeiro toque ou rolagem; sem gesto, depois da abertura assentar.
    let done = false;
    const warm = () => { if (done) return; done = true; void Promise.allSettled([loadProduct(), loadCart()]); };
    const events = ["pointerdown", "keydown", "scroll"] as const;
    events.forEach((name) => window.addEventListener(name, warm, { once: true, passive: true }));
    const timer = window.setTimeout(() => { if (window.requestIdleCallback) window.requestIdleCallback(warm, { timeout: 2000 }); else warm(); }, 7000);
    return () => { done = true; window.clearTimeout(timer); events.forEach((name) => window.removeEventListener(name, warm)); };
  }, []);

  useOverlayBackButton();

  const activeModal =
    useUIStore(
      (state) => state.activeModal
    );
  const closeModal = useUIStore((state) => state.closeModal);
  const assistOpen=useUIStore(state=>state.assistOpen);
  const closeAssist=useUIStore(state=>state.closeAssist);
  const setCurrentUser = useAuthStore((state) => state.setCurrentUser);
  const setLoading = useAuthStore((state) => state.setLoading);

  useEffect(() => {
    setAdminHost(
      window.location.hostname ===
        "admin.dafamilialanches.com.br"
    );
  }, []);

  useEffect(() => onAuthStateChanged(auth, (user) => {
    const previous=useAuthStore.getState();
    if(!previous.loading&&(previous.currentUser?.uid??null)!==(user?.uid??null)){
      const ui=useUIStore.getState();if(["order-success","account","rewards","orders"].includes(ui.activeModal??""))ui.closeModal();
    }
    setCurrentUser(user);
    setLoading(false);
  }), [setCurrentUser, setLoading]);

  // Recarregar no meio do checkout volta para ele, depois que a conta é conhecida; a etapa vem do rascunho.
  const authLoading = useAuthStore((state) => state.loading);
  const [resumeChecked, setResumeChecked] = useState(false);
  useEffect(() => {
    if (authLoading || resumeChecked) return;
    setResumeChecked(true);
    if (!isAdmin && !useUIStore.getState().activeModal && checkoutWasOpen() && useCartStore.getState().items.length > 0)
      useUIStore.getState().openModal("checkout");
  }, [authLoading, resumeChecked, isAdmin]);
  useEffect(() => useUIStore.subscribe((state, previous) => {
    if (state.activeModal !== previous.activeModal) rememberCheckoutOpen(state.activeModal === "checkout");
  }), []);

  useEffect(() => {
    if (isAdmin && activeModal) closeModal();
    if(isAdmin&&assistOpen)closeAssist();
  }, [isAdmin, activeModal, closeModal,assistOpen,closeAssist]);

  // R107: cada camada possui token de rolagem compartilhado; AppShell não toma outro lock.
  // A ordem de desmontagem não pode liberar uma janela ainda aberta.

  if (isAdmin) {
    return <div className={`${styles.shell} ${styles.adminShell}`}><HmlEnvironmentStrip /><HmlExternalGuard /><main className={`${styles.main} ${styles.adminMain}`}>{children}</main></div>;
  }

  const modal = (() => {
    switch (activeModal) {
      case "cart": return <CartModal />;
      case "orders": return <OrdersModal />;
      case "login": return <LoginModal />;
      case "login-prompt": return <LoginIntentModal />;
      case "rewards": return <RewardsBoundary onClose={closeModal}><RewardsModal /></RewardsBoundary>;
      case "account": return <AccountModal />;
      case "checkout": return <CheckoutModal />;
      case "order-success": return <OrderSuccessModal />;
      case "product-details": return <ProductDetailsModal key={(useUIStore.getState().modalData as { id?: string } | null)?.id ?? "product"} />;
      case "terms": return <TermsModal />;
      default: return null;
    }
  })();

  return (
    <VisualCampaignProvider>
    <div className={styles.shell} data-dfl-site-shell="true" data-dfl-route={pathname === "/" ? "home" : "other"}>
      <CustomerPwaRuntime/>
      <MetaPixelRuntime />
      <HmlEnvironmentStrip />
      <HmlExternalGuard />
      <Header />
      <CustomerRewardIntent />
      {activeModal === "menu" && <MobileDrawerMenu />}
      <main className={styles.main}>{children}</main>
      <Footer />
      <MobileBottomNav />
      <PrivacyBanner />
      {modal}
      <CartToast />
      <DFLAssist />
      <DFLAssistInvitation />
      <DFLAssistFloatingNudge />
    </div>
    </VisualCampaignProvider>
  );
}
