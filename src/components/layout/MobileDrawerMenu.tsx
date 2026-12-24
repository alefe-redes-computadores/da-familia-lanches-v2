"use client";
import { GoogleMark } from "@/components/auth/GoogleMark";

import { useEffect, useRef, useState } from "react";
import {
  Home,
  ClipboardList,
  Star,
  ShoppingCart,
  UserRound,
  Share2,
  MessageCircle,
  Sparkles,
  Heart, Smartphone,
  X,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useAuthStore } from "@/store/auth.store";
import { useCartStore } from "@/store/cart.store";
import { useUIStore } from "@/store/ui";
import { acquireCommerceScrollLock } from "@/lib/commerceScrollLock";
import { useShopStatus } from "@/hooks/useShopStatus";
import { businessWhatsAppUrl } from "@/lib/businessContact";
import { readGuestIdentity, readGuestOrders } from "@/lib/guestContinuity";
import styles from "./MobileDrawerMenu.module.css";
import { BrandMark } from "@/components/ui/BrandMark";

type IconName = "home" | "orders" | "star" | "cart" | "user" | "share" | "chat" | "close";

function Icon({ name }: { name: IconName }) {
  const props = { size: 21, strokeWidth: 1.9, "aria-hidden": true as const };
  if (name === "home") return <Home {...props} />;
  if (name === "orders") return <ClipboardList {...props} />;
  if (name === "star") return <Star {...props} />;
  if (name === "cart") return <ShoppingCart {...props} />;
  if (name === "user") return <UserRound {...props} />;
  if (name === "share") return <Share2 {...props} />;
  if (name === "chat") return <MessageCircle {...props} />;
  return <X {...props} />;
}

export function MobileDrawerMenu() {
  const router = useRouter();
  const pathname = usePathname();
  const activeModal = useUIStore((state) => state.activeModal);
  const closeModal = useUIStore((state) => state.closeModal);
  const openModal = useUIStore((state) => state.openModal);
  const currentUser = useAuthStore((state) => state.currentUser);
  const items = useCartStore((state) => state.items);
  const shopStatus = useShopStatus();
  const [shared, setShared] = useState<"copied" | "shared" | "failed" | null>(null);
  const [guestSummary, setGuestSummary] = useState({ firstName: "", count: 0 });
  const drawerRef = useRef<HTMLElement>(null);
  const isOpen = activeModal === "menu";
  const itemCount = items.reduce((sum, item) => sum + (item.quantity || 0), 0);
  const cartTotal = items.reduce((sum, item) => sum + Number(item.price) * (item.quantity || 0), 0);
  const firstName = currentUser?.displayName?.split(" ")[0] || currentUser?.email?.split("@")[0] || "Visitante";

  // R32: convidados consultam pedidos locais sem exigir login; nao acessa dados remotos.
  useEffect(() => {
    if (!isOpen || currentUser) return;
    const syncGuest = () => {
      try {
        const identity = readGuestIdentity();
        setGuestSummary({
          firstName: identity?.name?.trim().split(/\s+/)[0] || "",
          count: readGuestOrders().length,
        });
      } catch { setGuestSummary({ firstName: "", count: 0 }); }
    };
    syncGuest();
    window.addEventListener("dfl:guest-continuity", syncGuest);
    return () => window.removeEventListener("dfl:guest-continuity", syncGuest);
  }, [isOpen, currentUser]);

  // R28: tabulacao e Escape permanecem dentro do menu, sem scroll de fundo.
  useEffect(() => {
    if (!isOpen) return;
    const prior = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const lock=acquireCommerceScrollLock(document);
    const frame = window.requestAnimationFrame(() => drawerRef.current?.focus({ preventScroll: true }));
    const onKey = (event: KeyboardEvent) => {
      if(!lock.isTop())return;
      if (event.key === "Escape") { event.preventDefault(); closeModal(); return; }
      if (event.key !== "Tab") return;
      const nodes = drawerRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled),a[href]');
      if (!nodes?.length) return;
      const first = nodes[0], last = nodes[nodes.length-1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === drawerRef.current)) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || document.activeElement === drawerRef.current)) {
        event.preventDefault(); first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.cancelAnimationFrame(frame);
      const released=lock.release();
      if (released&&prior?.isConnected && (document.activeElement === document.body || drawerRef.current?.contains(document.activeElement))) prior.focus({ preventScroll: true });
    };
  }, [closeModal, isOpen]);

  if (!isOpen) return null;

  const modal = (destination: "orders" | "rewards" | "account" | "cart") => {
    closeModal();
    openModal(destination === "cart" || destination === "orders" || currentUser ? destination : "login");
  };
  const home = () => {
    closeModal();
    if (pathname === "/") window.scrollTo({ top: 0, behavior: "smooth" });
    else router.push("/");
  };
  const share = async () => {
    const data = { title: "Da Família Lanches", text: "Veja o cardápio da Da Família Lanches", url: "https://dafamilialanches.com.br" };
    try {
      if (navigator.share) {
        await navigator.share(data);
        setShared("shared");
      } else {
        if (!navigator.clipboard?.writeText) throw new Error("SHARE_UNAVAILABLE");
        await navigator.clipboard.writeText(data.url);
        setShared("copied");
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setShared("failed");
    }
    window.setTimeout(() => setShared(null), 3000);
  };

  return (
    <div className={styles.root} role="dialog" aria-modal="true" aria-label="Menu rápido">
      <button className={styles.backdrop} type="button" onClick={closeModal} aria-label="Fechar menu" />
      <aside ref={drawerRef} tabIndex={-1} className={styles.drawer}>
        <header className={styles.drawerHeader} data-dfl-theme-modal-header="true">
          <div className={styles.brandMark}><BrandMark /></div>
          <div className={styles.brandCopy}><span>DA FAMÍLIA LANCHES</span><strong>Seu pedido começa aqui</strong></div>
          <button className={styles.closeBtn} type="button" onClick={closeModal} aria-label="Fechar"><Icon name="close" /></button>
        </header>

        <section className={styles.welcome}>
          <div className={styles.welcomeTop}>
            <div><span>{currentUser ? `Olá, ${firstName}` : guestSummary.firstName ? `Olá, ${guestSummary.firstName}` : "Bem-vindo"}</span><strong>{currentUser ? "Tudo pronto para pedir de novo." : guestSummary.count ? `${guestSummary.count} pedido(s) salvo(s) neste aparelho.` : "Você pode pedir sem criar conta."}</strong></div>
            <i data-open={shopStatus.confirmed!==false&&shopStatus.isOpen} data-pending={shopStatus.confirmed===false}>{shopStatus.confirmed===false?"HORÁRIO A CONFIRMAR":shopStatus.mode === "test_open" ? "MANUTENÇÃO"  : shopStatus.mode === "platforms_pickup_only" ? (shopStatus.isOpen?"ABERTO PARA RETIRADA":"FECHADO") : shopStatus.isOpen ? "ABERTO" : "FECHADO"}</i>
          </div>
          {shopStatus.confirmed!==false && <small className={styles.r77OperationInfo}>
            {shopStatus.mode === "test_open" ? "Em manutenção · Pedidos temporariamente indisponíveis" :
              shopStatus.mode === "platforms_pickup_only" ? "Site somente retirada · Entregas nas plataformas" :
              shopStatus.mode === "force_closed" ? "Pausa temporária · Aguarde a reabertura" :
              shopStatus.isOpen ? (shopStatus.nextCloseLabel ? `Fecha ${shopStatus.nextCloseLabel}` : "Aberto agora") :
              (shopStatus.nextOpenLabel ? `Abre ${shopStatus.nextOpenLabel}` : "Fechado agora")}
          </small>}
          {!currentUser && guestSummary.count > 0 && <small className={styles.guestLocalHint}>Histórico deste aparelho. Entre para sincronizar em outros dispositivos.</small>}
          {!currentUser && <button type="button" onClick={() => modal("account")}><GoogleMark size={19}/><span>Entrar com Google</span><b aria-hidden="true">›</b></button>}
        </section>

        <nav className={styles.actionGrid} aria-label="Atalhos">
          <button type="button" onClick={home}><span><Icon name="home" /></span><div><b>Cardápio</b><small>Voltar ao início</small></div></button>
          <button type="button" onClick={() => modal("orders")}><span><Icon name="orders" /></span><div><b>Meus pedidos</b><small>{!currentUser && guestSummary.count ? `${guestSummary.count} salvo(s) neste aparelho` : "Acompanhar e repetir"}</small></div></button>
          <button type="button" onClick={() => modal("rewards")}><span><Icon name="star" /></span><div><b>Fidelidade</b><small>Progresso e benefícios</small></div></button>
          <button className={styles.cartAction} type="button" onClick={() => modal("cart")}><span><Icon name="cart" /></span><div><b>Carrinho {itemCount > 0 ? `· ${itemCount}` : ""}</b><small>{itemCount ? cartTotal.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : "Comece seu pedido"}</small></div></button>
        </nav>

        <div className={styles.utility}>
          <button type="button" onClick={() => { closeModal(); window.dispatchEvent(new Event("dfl:assist-open")); }}><Sparkles size={21} aria-hidden="true" /><span>Bão</span></button>
          {/* Visitante já tem "Entrar com Google" logo acima: não repete a mesma ação. */}
          {currentUser && <button type="button" onClick={() => modal("account")}><Icon name="user" /><span>Minha conta</span></button>}
          <button type="button" onClick={share}><Icon name="share" /><span>{shared === "copied" ? "Link copiado" : shared === "shared" ? "Compartilhado" : shared === "failed" ? "Tente novamente" : "Compartilhar"}</span></button>
          <a href={businessWhatsAppUrl("Olá! Preciso de ajuda com um pedido no site.")} onClick={closeModal} target="_blank" rel="noopener noreferrer" data-brand="whatsapp"><Icon name="chat" /><span>Falar com a loja</span></a>
          <button type="button" onClick={()=>{closeModal();router.push("/nossa-familia")}}><Heart size={21} aria-hidden="true"/><span>Nossa família</span></button>
          <button type="button" onClick={()=>{closeModal();router.push("/atualizacoes")}}><Smartphone size={21}/><span>Sobre o aplicativo</span></button>
        </div>

        <footer><span>Pedido direto, sem taxa de aplicativo.</span><small>Da Família Lanches · Patos de Minas</small></footer>
      </aside>
    </div>
  );
}
// DFL-R32-GUEST-NAVIGATION
