"use client";
import { LINKS } from "@/lib/environmentLinks";
import { plural } from "@/lib/plural";
import { GoogleMark } from "@/components/auth/GoogleMark";

import { useEffect, useRef, useState } from "react";
import {
  ShoppingBag,
  UserRound,
  Share2,
  MessageCircle,
  Sparkles,
  Heart,
  Smartphone,
  ChevronRight,
  Clock,
  X,
  UtensilsCrossed,
  ReceiptText,
  Gift,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useAuthStore } from "@/store/auth.store";
import { useCartStore } from "@/store/cart.store";
import { useUIStore } from "@/store/ui";
import { acquireCommerceScrollLock } from "@/lib/commerceScrollLock";
import { useShopStatus } from "@/hooks/useShopStatus";
import { businessWhatsAppUrl } from "@/lib/businessContact";
import { clearGuestContinuity, readGuestIdentity, readGuestOrders } from "@/lib/guestContinuity";
import { confirmAction } from "@/components/ui/confirmAction";
import styles from "./MobileDrawerMenu.module.css";
import { BrandMark } from "@/components/ui/BrandMark";

type IconName = "home" | "orders" | "star" | "cart" | "user" | "share" | "chat" | "close";

function Icon({ name }: { name: IconName }) {
  const props = { size: 20, strokeWidth: 1.9, "aria-hidden": true as const };
  if (name === "home") return <UtensilsCrossed {...props} />;
  if (name === "orders") return <ReceiptText {...props} />;
  if (name === "star") return <Gift {...props} />;
  if (name === "cart") return <ShoppingBag {...props} />;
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
    const data = { title: "Da Família Lanches", text: "Veja o cardápio da Da Família Lanches", url: LINKS.site };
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
          <div className={styles.brandCopy}><strong>Da Família Lanches</strong><span>Aqui o sabor é de casa</span></div>
          <button className={styles.closeBtn} type="button" onClick={closeModal} aria-label="Fechar"><Icon name="close" /></button>
        </header>

        <section className={styles.welcome}>
          {currentUser ? (
            <button type="button" className={styles.row} onClick={() => modal("account")}><Icon name="user" /><span><b>Minha conta</b><small>Olá, {firstName}. Seus dados e preferências</small></span><ChevronRight size={18} aria-hidden="true" /></button>
          ) : (
            <button type="button" className={styles.row} onClick={() => modal("account")}><GoogleMark size={20}/><span><b>Entrar com Google</b><small>{guestSummary.firstName ? `Olá, ${guestSummary.firstName}. ` : ""}Você pode pedir sem criar conta</small></span><ChevronRight size={18} aria-hidden="true" /></button>
          )}
          {!currentUser && guestSummary.count > 0 && <small className={styles.guestLocalHint}>{plural(guestSummary.count, "pedido salvo", "pedidos salvos")} neste aparelho. Entre para sincronizar em outros dispositivos.</small>}
          {!currentUser && (guestSummary.count > 0 || guestSummary.firstName) && <button type="button" className={styles.forget} onClick={async()=>{if(await confirmAction({title:"Limpar dados?",text:"Limpar os dados salvos neste aparelho?",confirm:"Limpar"})){clearGuestContinuity();closeModal()}}}>Limpar dados deste aparelho</button>}
        </section>

        <nav className={styles.actionGrid} aria-label="Atalhos">
          <h2 className={styles.group}>Seu pedido</h2>
          <button type="button" className={styles.row} onClick={home}><Icon name="home" /><span><b>Cardápio</b></span><ChevronRight size={18} aria-hidden="true" /></button>
          <button type="button" className={styles.row} onClick={() => modal("orders")}><Icon name="orders" /><span><b>Meus pedidos</b></span><ChevronRight size={18} aria-hidden="true" /></button>
          <button type="button" className={styles.row} onClick={() => modal("rewards")}><Icon name="star" /><span><b>Minha fidelidade</b></span><ChevronRight size={18} aria-hidden="true" /></button>
          <button type="button" className={styles.row} onClick={() => modal("cart")}><Icon name="cart" /><span><b>Sacola{itemCount > 0 ? ` · ${itemCount}` : ""}</b>{itemCount > 0 && <small>{cartTotal.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</small>}</span><ChevronRight size={18} aria-hidden="true" /></button>
        </nav>

        <button type="button" className={styles.bao} onClick={() => { closeModal(); window.dispatchEvent(new Event("dfl:assist-open")); }}><i aria-hidden="true"><Sparkles size={19} /></i><span><b>Converse com o Bão</b><small>Uma ajudinha para escolher seu pedido</small></span><ChevronRight size={18} aria-hidden="true" /></button>

        <div className={styles.utility}>
          <h2 className={styles.group}>A loja</h2>
          <div className={styles.hours}>
            <Clock size={20} aria-hidden="true" />
            <span><b>Funcionamento</b>{shopStatus.confirmed!==false && <small className={styles.r77OperationInfo}>
              {shopStatus.mode === "test_open" ? "Em manutenção · Pedidos temporariamente indisponíveis" :
                shopStatus.mode === "platforms_pickup_only" ? "Site somente retirada · Entregas nas plataformas" :
                shopStatus.mode === "force_closed" ? "Pausa temporária · Aguarde a reabertura" :
                shopStatus.isOpen ? (shopStatus.nextCloseLabel ? `Fecha ${shopStatus.nextCloseLabel}` : shopStatus.outsideHours ? "Aberto excepcionalmente" : "Aberto agora") :
                (shopStatus.nextOpenLabel ? `Abre ${shopStatus.nextOpenLabel}` : "Fechado agora")}
            </small>}</span>
            <i data-open={shopStatus.confirmed!==false&&shopStatus.isOpen} data-pending={shopStatus.confirmed===false}>{shopStatus.confirmed===false?"HORÁRIO A CONFIRMAR":shopStatus.mode === "test_open" ? "MANUTENÇÃO"  : shopStatus.mode === "platforms_pickup_only" ? (shopStatus.isOpen?"ABERTO PARA RETIRADA":"FECHADO") : shopStatus.isOpen ? "ABERTO" : "FECHADO"}</i>
          </div>
          <a className={styles.row} href={businessWhatsAppUrl("Olá! Preciso de ajuda com um pedido no site.")} onClick={closeModal} target="_blank" rel="noopener noreferrer" data-brand="whatsapp"><Icon name="chat" /><span><b>Falar com a loja</b></span><ChevronRight size={18} aria-hidden="true" /></a>
          <button type="button" className={styles.row} onClick={()=>{closeModal();router.push("/nossa-familia")}}><Heart size={20} aria-hidden="true"/><span><b>Nossa família</b></span><ChevronRight size={18} aria-hidden="true" /></button>
          <button type="button" className={styles.row} onClick={share}><Icon name="share" /><span><b>{shared === "copied" ? "Link copiado" : shared === "shared" ? "Compartilhado" : shared === "failed" ? "Tente novamente" : "Compartilhar"}</b></span><ChevronRight size={18} aria-hidden="true" /></button>
          <button type="button" className={styles.row} onClick={()=>{closeModal();router.push("/atualizacoes")}}><Smartphone size={20} aria-hidden="true"/><span><b>Sobre o aplicativo</b></span><ChevronRight size={18} aria-hidden="true" /></button>
        </div>

        <footer><span>Pedido direto, sem taxa de aplicativo.</span><small>Da Família Lanches · Patos de Minas</small></footer>
      </aside>
    </div>
  );
}
// DFL-R32-GUEST-NAVIGATION
