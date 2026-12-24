"use client";
import { useEffect, useRef, useState } from "react";
import { Sparkles, X } from "lucide-react";
import { useRouter, usePathname } from "next/navigation";
import { CATALOG_SEARCH_EVENT } from "@/lib/catalogSearch";
import { useUIStore } from "@/store/ui";
import { acquireCommerceScrollLock } from "@/lib/commerceScrollLock";
import styles from "./DFLAssist.module.css";
import { DFLAssistOffers } from "./DFLAssistOffers";
import { DFLAssistWalkthrough } from "./DFLAssistWalkthrough";
import { shouldOpenAssistGuide } from "@/lib/dflAssistGuidance";
import type { Product } from "@/data/products";

const tourKey = "dfl:assist-tour-v1";
/** Bão — assistente comercial de leitura. Não é atendimento por IA generativa: responde por regras e pelo cardápio publicado, e nunca registra pedidos. */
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
  const [ask, setAsk] = useState("");
  const openModal = useUIStore((s) => s.openModal);
  const openProductFromAssist = useUIStore((s) => s.openProductFromAssist);
  useEffect(() => {
    const show = (event: Event) => {
      if(!openAssist())return;
      // First contact starts with the useful task, not a compulsory presentation.
      setTour(shouldOpenAssistGuide(event instanceof CustomEvent ? event.detail?.mode : null));
      // Quem veio da busca não precisa repetir o que já digitou.
      setAsk(event instanceof CustomEvent && typeof event.detail?.query === "string" ? event.detail.query : "");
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
      const nodes = Array.from(panelRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input:not(:disabled),textarea:not(:disabled),summary,[tabindex]:not([tabindex="-1"])')??[]).filter(node=>node.getClientRects().length>0);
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
  // Teclado do Android: a janela do Bão acompanha a área que sobrou, sem esconder o campo.
  const backdropRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const view = window.visualViewport;
    if (!visible || !view) return;
    const fit = () => {
      const node = backdropRef.current;
      if (!node) return;
      const keyboard = window.innerHeight - view.height > 120;
      node.style.top = keyboard ? `${view.offsetTop}px` : "";
      node.style.height = keyboard ? `${view.height}px` : "";
      node.style.bottom = keyboard ? "auto" : "";
    };
    fit();
    view.addEventListener("resize", fit);
    view.addEventListener("scroll", fit);
    return () => { view.removeEventListener("resize", fit); view.removeEventListener("scroll", fit); };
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
    const term = value.trim().slice(0,240);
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
  const goCart = () => { hideAssist(); openModal("cart"); };
  const goOrders = () => { hideAssist(); openModal("orders"); };
  return <div ref={backdropRef} className={styles.backdrop} role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)closeAssist()}}>
    <section ref={panelRef} tabIndex={-1} className={styles.panel} data-bao="true" data-tour={tour} role="dialog" aria-modal="true" aria-label="Bão, assistente da Da Família Lanches">
      <header className={styles.header}><span className={styles.avatar}><Sparkles size={22} aria-hidden="true"/></span><div className={styles.titleBlock}><strong>Bão</strong><small>{tour ? "Guia rápido de compra" : "Seu assistente de compras"}</small></div><button type="button" className={styles.close} onClick={closeAssist} aria-label="Fechar o Bão"><X size={22} aria-hidden="true"/></button></header>
      {tour ? <div className={styles.body}><DFLAssistWalkthrough onDone={finishTour} onSkip={finishTour} /></div>
        : <DFLAssistOffers ask={ask} onAsked={()=>setAsk("")} onFindProduct={search} onOpenCart={goCart} onOpenOrders={goOrders} onTour={()=>setTour(true)} onClose={closeAssist} onOpenProduct={(product: Product, intent)=>{
          // DFL-R64-DIRECT-PRODUCT: o produto vem do catalogo real confirmado. Ao fechar o item, o cliente volta para a mesma conversa.
          openProductFromAssist(product, intent);
        }} />}
    </section>
  </div>;
}
