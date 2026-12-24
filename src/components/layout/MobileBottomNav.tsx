"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuthStore } from "@/store/auth.store";
import { useCartStore } from "@/store/cart.store";
import { useUIStore } from "@/store/ui";
import { Gift, ShoppingCart, ReceiptText, UtensilsCrossed } from "lucide-react";
import styles from "./MobileBottomNav.module.css";

export function MobileBottomNav() {
  const router = useRouter();
  const pathname = usePathname();
  const openModal = useUIStore((state) => state.openModal);
  const currentUser = useAuthStore((state) => state.currentUser);
  const items = useCartStore((state) => state.items);
  const cartFeedback = useUIStore(state=>state.cartToasts[0]?.kind === "add");
  const totalItems = items.reduce((total, item) => total + (item.quantity || 0), 0);

  // VIS-CX13: a barra recolhe ao rolar para baixo e ao digitar; volta ao rolar para cima, ao focar nela ou no topo.
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    let last = window.scrollY, frame = 0, typing = false;
    const apply = (scrollHide: boolean) => setHidden(scrollHide || typing);
    let scrollHide = false;
    const measure = () => {
      frame = 0;
      const y = window.scrollY, delta = y - last;
      if (y < 120) { scrollHide = false; last = y; }
      else if (delta > 12) { scrollHide = true; last = y; }
      else if (delta < -12) { scrollHide = false; last = y; }
      apply(scrollHide);
    };
    const onScroll = () => { if (typing && !isField(document.activeElement)) { typing = false; } if (!frame) frame = window.requestAnimationFrame(measure); };
    const isField = (node: EventTarget | null) => node instanceof HTMLElement && Boolean(node.closest("input,textarea,select,[contenteditable=true]"));
    // Le o foco real a cada evento: se o campo some da tela (modal fechado) sem "focusout", a barra nao fica escondida.
    const sync = () => { typing = isField(document.activeElement); apply(scrollHide); };
    const onFocusIn = () => sync();
    const onFocusOut = () => window.setTimeout(sync, 0);
    document.addEventListener("pointerdown", onFocusOut, { passive: true });
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    return () => { window.removeEventListener("scroll", onScroll); document.removeEventListener("focusin", onFocusIn); document.removeEventListener("focusout", onFocusOut); document.removeEventListener("pointerdown", onFocusOut); document.removeEventListener("visibilitychange", sync); if (frame) window.cancelAnimationFrame(frame); };
  }, []);

  // DFL-R100-FINAL-POLISH: pedidos de convidados ja existem no OrdersModal.
  const openRewards = () => {
    if (currentUser) openModal("rewards");
    else openModal("login");
  };

  const goHome = () => { if (pathname === "/") window.scrollTo({ top: 0, behavior: "smooth" }); else router.push("/"); };
  // Centro de Homologação é tela de apoio: a barra de compra ali parecia marcar o Carrinho como aba atual.
  if (pathname.startsWith("/hml")) return null;

  return (
    <nav className={styles.nav} data-dfl-theme-surface="true" data-hidden={hidden ? "true" : undefined} aria-label="Ações principais" onFocusCapture={() => setHidden(false)}>
      <button type="button" onClick={goHome} aria-current={pathname === "/" ? "page" : undefined} aria-label="Ir ao cardápio">
        <span aria-hidden="true"><UtensilsCrossed size={20} strokeWidth={1.9}/></span><b>Cardápio</b>
      </button>
      <button type="button" onClick={() => openModal("orders")} aria-label="Acompanhar meus pedidos, inclusive sem conta">
        <span aria-hidden="true"><ReceiptText size={20} strokeWidth={1.9}/></span><b>Pedidos</b>
      </button>
      <button type="button" onClick={openRewards} aria-label="Abrir fidelidade">
        <span aria-hidden="true"><Gift size={20} strokeWidth={1.9}/></span><b>Fidelidade</b>
      </button>
      <button className={styles.cart} data-dfl-theme-primary="true" type="button" onClick={() => openModal("cart")} aria-label={`Abrir carrinho, ${totalItems} ${totalItems===1?"item":"itens"}`}>
        <span aria-hidden="true"><ShoppingCart size={20} strokeWidth={1.9}/></span><b>Carrinho</b>
        {totalItems > 0 && <i key={totalItems} data-added={cartFeedback} aria-hidden="true">{totalItems > 99 ? "99+" : totalItems}</i>}
      </button>
    </nav>
  );
}
