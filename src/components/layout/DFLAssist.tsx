"use client";
import { useEffect, useRef, useState } from "react";
import { Sparkles, BookOpen, Search, ShoppingCart, MessageCircle, X } from "lucide-react";
import { useRouter, usePathname } from "next/navigation";
import { CATALOG_SEARCH_EVENT } from "@/lib/catalogSearch";
import { useUIStore } from "@/store/ui";
import { useCartStore } from "@/store/cart.store";
import { acquireCommerceScrollLock } from "@/lib/commerceScrollLock";
import { businessWhatsAppUrl } from "@/lib/businessContact";
import styles from "./DFLAssist.module.css";
import { DFLAssistOffers } from "./DFLAssistOffers";
import { DFLAssistWalkthrough } from "./DFLAssistWalkthrough";
import { DFLAssistHelpDesk } from "./DFLAssistHelpDesk";
import { shouldOpenAssistGuide } from "@/lib/dflAssistGuidance";
import type { Product } from "@/data/products";

const tourKey = "dfl:assist-tour-v1";
/** Assistente comercial de leitura: nao e IA generativa e nao registra pedidos. */
export function DFLAssist() {
  const visible=useUIStore(s=>s.assistOpen);
  const openAssist=useUIStore(s=>s.openAssist);
  const hideAssist=useUIStore(s=>s.closeAssist);
  const [tour, setTour] = useState(false);
  const tourRef = useRef(tour);
  tourRef.current = tour;
  const panelRef = useRef<HTMLElement>(null);
  const router = useRouter();
  const pathname = usePathname();
  const openModal = useUIStore((s) => s.openModal);
  const cartUnits = useCartStore((s) => s.items.reduce((total, item) => total + (item.quantity || 0), 0));
  useEffect(() => {
    const show = (event: Event) => {
      if(!openAssist())return;
      // First contact starts with the useful task, not a compulsory presentation.
      setTour(shouldOpenAssistGuide(event instanceof CustomEvent ? event.detail?.mode : null));
    };
    window.addEventListener("dfl:assist-open", show);
    return () => window.removeEventListener("dfl:assist-open", show);
  }, [openAssist]);
  // R28: dialog acessivel sem prender o cliente fora da janela de compra.
  useEffect(() => {
    if (!visible) return;
    const prior = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const lock=acquireCommerceScrollLock(document);
    const frame = window.requestAnimationFrame(() => panelRef.current?.focus({ preventScroll: true }));
    const key = (event: KeyboardEvent) => {
      if(!lock.isTop())return;
      if (event.key === "Escape") { event.preventDefault(); closeAssist(); return; }
      if (event.key !== "Tab") return;
      const nodes = Array.from(panelRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input:not(:disabled),summary,[tabindex]:not([tabindex="-1"])')??[]).filter(node=>node.getClientRects().length>0);
      if (!nodes?.length) return;
      const first = nodes[0], last = nodes[nodes.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === panelRef.current)) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || document.activeElement === panelRef.current)) {
        event.preventDefault(); first.focus();
      }
    };
    window.addEventListener("keydown", key);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("keydown", key);
      const released=lock.release();
      if (released&&prior?.isConnected && (document.activeElement === document.body || panelRef.current?.contains(document.activeElement))) prior.focus({ preventScroll: true });
    };
  }, [visible]);
  const finishTour = () => {
    try { window.localStorage.setItem(tourKey, "1"); } catch { /* storage opcional */ }
    setTour(false);
  };
  const closeAssist = () => {
    // Fechar uma apresentação já exibida não deve reiniciá-la na próxima abertura.
    if (tourRef.current) {
      try { window.localStorage.setItem(tourKey, "1"); } catch { /* storage opcional */ }
      setTour(false);
    }
    hideAssist();
  };
  const search = (value: string) => {
    const term = value.trim().slice(0,100);
    if (!term) return;
    // R102: somente paginas internas precisam transferir a busca pelo sessionStorage.
    // Na Home a busca chega diretamente ao input; nao deixar termo fantasma para outra visita.
    if (pathname === "/") {
      try { window.sessionStorage.removeItem("dfl:pending-catalog-search"); } catch {}
      window.dispatchEvent(new CustomEvent(CATALOG_SEARCH_EVENT,{detail:term}));
    } else {
      try { window.sessionStorage.setItem("dfl:pending-catalog-search", term); } catch {}
      router.push("/");
    }
    hideAssist();
  };
  if (!visible) return null;
  return <div className={styles.backdrop} role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)closeAssist()}}>
    <section ref={panelRef} tabIndex={-1} className={styles.panel} data-tour={tour} data-bao="true" role="dialog" aria-modal="true" aria-label="DFL Assist">
      <header className={styles.header} data-dfl-theme-modal-header="true"><span className={styles.avatar}><Sparkles size={22} aria-hidden="true"/></span><div><strong>Bão</strong><small>{tour ? "Conheça nosso guia de compra" : "Que bão ter você por aqui!"}</small></div><button type="button" className={styles.close} onClick={closeAssist} aria-label="Fechar DFL Assist"><X size={20}/></button></header>
      {tour ? <DFLAssistWalkthrough onDone={finishTour} onSkip={finishTour} /> : <>

        {cartUnits>0&&<button type="button" className={styles.baoResume} onClick={()=>{hideAssist();openModal("cart")}}><ShoppingCart size={19} aria-hidden="true"/><span><strong>Continue sua compra</strong><small>{cartUnits===1?"1 item na sua sacola":`${cartUnits} itens na sua sacola`}</small></span><b aria-hidden="true">›</b></button>}
        <DFLAssistOffers onFindProduct={search} onHelpAction={action=>{if(action==="orders"){hideAssist();openModal("orders");}else if(action==="cart"){hideAssist();openModal("cart");}else if(action==="tour"){setTour(true);}}} onOpenProduct={(product: Product) => {
          // DFL-R64-DIRECT-PRODUCT: o produto vem do catalogo real confirmado.
          hideAssist();
          openModal("product-details", product);
        }} />
        <details className={styles.assistMore}>
          <summary>Mais ajuda</summary>
          <div className={styles.assistMoreBody}>
            <button type="button" className={styles.openTour} onClick={()=>setTour(true)}><BookOpen size={17} aria-hidden="true"/> Como fazer meu pedido? Ver passo a passo</button>
            <DFLAssistHelpDesk onTour={() => setTour(true)} onOpenCart={() => { hideAssist(); openModal("cart"); }} onOpenOrders={() => { hideAssist(); openModal("orders"); }} />
            <div className={styles.actions}><button type="button" onClick={()=>{hideAssist();openModal("cart")}}><ShoppingCart size={19}/> Ver carrinho</button><button type="button" onClick={()=>search("combo")}><Search size={19}/> Ver combos</button><a href={businessWhatsAppUrl("Olá! Preciso de ajuda para escolher ou finalizar meu pedido no site da Da Família Lanches.")} target="_blank" rel="noopener noreferrer"><MessageCircle size={19}/> Falar com a equipe</a></div>
            <p className={styles.note}>O WhatsApp é atendimento, não confirma nem cria um pedido. Seus dados e carrinho não são enviados automaticamente.</p>
          </div>
        </details>
      </>}
    </section>
  </div>;
}
