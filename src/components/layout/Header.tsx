"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Menu, Search, ShoppingCart, UserRound, X, Bot } from "lucide-react";
import { CATALOG_SEARCH_EVENT } from "@/lib/catalogSearch";
import { usePathname, useRouter } from "next/navigation";
import { auth } from "@/lib/firebase";
import { useCustomerOrderCount } from "@/hooks/useCustomerOrderCount";
import { useUserProfile } from "@/hooks/useUserProfile";
import { useShopStatus } from "@/hooks/useShopStatus";
import { useUIStore } from "@/store/ui";
import { useAuthStore } from "@/store/auth.store";
import { useCartStore } from "@/store/cart.store";
import styles from "./header.module.css";
import assistStyles from "./DFLAssistFloatingNudge.module.css";
import { isCustomerNative } from "@/lib/customerPwaRuntime";
import { AndroidUpdateNotice } from "@/components/updates/AndroidUpdateNotice";
import { clearGuestContinuity, readGuestIdentity, readGuestOrders, type GuestIdentity } from "@/lib/guestContinuity";

export function Header() {
  const router = useRouter();
  const pathname = usePathname();
  const openModal = useUIStore((state) => state.openModal);
  const currentUser = useAuthStore((state) => state.currentUser);
  const items = useCartStore((state) => state.items);
  const shopStatus = useShopStatus();
  const { count: ordersCount } = useCustomerOrderCount();
  const { profile } = useUserProfile(currentUser);
  const [showMenu, setShowMenu] = useState(false);
  const [compact, setCompact] = useState(false);
  const [mobile,setMobile]=useState(false);
  const [deepScroll,setDeepScroll]=useState(false);
  const [editing,setEditing]=useState(false);
  const [footerNear,setFooterNear]=useState(false);
  const activeModal=useUIStore(state=>state.activeModal);
  const assistOpen=useUIStore(state=>state.assistOpen);
  const toast=useUIStore(state=>state.cartToast);
  useEffect(()=>{const media=window.matchMedia("(max-width:760px)");const sync=()=>setMobile(media.matches);sync();media.addEventListener("change",sync);return()=>media.removeEventListener("change",sync);},[]);
  useEffect(()=>{setFooterNear(false);if(pathname!=="/"||typeof IntersectionObserver==="undefined")return;const footer=document.querySelector("footer[data-dfl-campaign-footer=true]");if(!footer)return;const observer=new IntersectionObserver(([entry])=>setFooterNear(Boolean(entry?.isIntersecting)),{rootMargin:"0px 0px 130px 0px"});observer.observe(footer);return()=>observer.disconnect();},[pathname]);
  // Single owner for the mobile handoff: header OR floating shortcut, never both.

  const [native,setNative]=useState(false);
  useEffect(()=>setNative(isCustomerNative()),[]);
  const [catalogSearch, setCatalogSearch] = useState("");
  const floatingAssist=mobile&&pathname==="/"&&deepScroll&&!editing&&!catalogSearch.trim()&&!showMenu&&!activeModal&&!assistOpen&&!toast&&!footerNear;
  const [hintIndex,setHintIndex]=useState(0);
  const [hintLength,setHintLength]=useState(6);
  const hints=["Buscar lanche…","Buscar combo…","Buscar bebida…"];
  useEffect(()=>{if(!compact||catalogSearch||window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;const full=hints[hintIndex];const done=hintLength>=full.length;const id=window.setTimeout(()=>{if(done){setHintIndex(v=>(v+1)%3);setHintLength(6);}else setHintLength(v=>v+1);},done?1800:110);return()=>window.clearTimeout(id);},[compact,catalogSearch,hintIndex,hintLength]);
  const [guestIdentity, setGuestIdentity] = useState<GuestIdentity | null>(null);
  const [guestOrderCount,setGuestOrderCount]=useState(0);
  const menuRef = useRef<HTMLDivElement>(null);
  // R77: manter o input compacto montado enquanto o teclado Android esta aberto.
  const compactSearchEditingRef = useRef(false);
  useEffect(() => { setShowMenu(false); }, [pathname]);
  useEffect(()=>{if(activeModal||assistOpen)setShowMenu(false)},[activeModal,assistOpen]);
  useEffect(() => {
    if (!showMenu) return;
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setShowMenu(false);
    };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [showMenu]);

  useEffect(() => {
    const sync=()=>{setGuestIdentity(readGuestIdentity());setGuestOrderCount(readGuestOrders().length)}; sync();
    window.addEventListener("dfl:guest-continuity",sync); return()=>window.removeEventListener("dfl:guest-continuity",sync);
  }, []);

  // R28: throttle com requestAnimationFrame; evita trabalho a cada pixel de scroll.
  useEffect(() => {
    let frame = 0;
    let lastCompact: boolean | null = null;
    const update = () => {
      frame = 0;
      const next = window.scrollY > 120 || compactSearchEditingRef.current;
      setDeepScroll(window.scrollY >= 240);
      if (next !== lastCompact) {
        lastCompact = next;
        setCompact(next);
      }
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  const updateCatalogSearch = (value: string) => {
    setCatalogSearch(value);
    if (pathname !== "/") {
      try { window.sessionStorage.setItem("dfl:pending-catalog-search", value.slice(0, 100)); } catch { /* modo privado */ }
    }
    window.dispatchEvent(new CustomEvent(CATALOG_SEARCH_EVENT, { detail: value }));
    if (pathname !== "/") router.push("/");
  };

  useEffect(() => {
    const syncSearch = (event: Event) => {
      setCatalogSearch(String((event as CustomEvent<string>).detail ?? "").slice(0, 100));
    };
    window.addEventListener(CATALOG_SEARCH_EVENT, syncSearch);
    return () => window.removeEventListener(CATALOG_SEARCH_EVENT, syncSearch);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setShowMenu(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const totalItems = items.reduce((total, item) => total + (item.quantity || 0), 0);
  const userName = profile?.name?.split(" ")[0] || currentUser?.displayName?.split(" ")[0] || currentUser?.email?.split("@")[0] || "Conta";
  const initials = userName.slice(0, 1).toUpperCase();
  // R77: exibir proxima abertura / fechamento com dados reais do expediente.
  const operationPending=shopStatus.confirmed===false;
  const operationLabel=operationPending ? "Consultando horários" : shopStatus.mode==="test_open" ? "Em manutenção"
    : shopStatus.mode==="platforms_pickup_only" ? (shopStatus.isOpen ? "Aberto para retirada" : "Fechado")
    : shopStatus.mode==="force_closed" ? "Pausa temporária"
    : shopStatus.isOpen ? (shopStatus.nextCloseLabel ? `Fecha ${shopStatus.nextCloseLabel}` : "Aberto agora")
    : shopStatus.nextOpenLabel ? `Abre ${shopStatus.nextOpenLabel}`
    : shopStatus.source==="exception" ? "Fechado excepcionalmente" : "Fechado agora";
  const operationAccessible=operationPending ? "Horário de atendimento em confirmação" : shopStatus.mode==="test_open" ? "Loja em manutenção"
    : shopStatus.mode==="force_closed" ? "Loja temporariamente pausada"
    : `${shopStatus.isOpen ? "Loja aberta" : "Loja fechada"}. ${operationLabel}`;
  const goHome = () => { if (pathname === "/") window.scrollTo({ top: 0, behavior: "smooth" }); else router.push("/"); };

  return (
    <>
    <header className={styles.header} data-compact={compact} data-assist-floating={floatingAssist} data-dfl-campaign-header="true">
      {native&&<AndroidUpdateNotice app="cliente" />}
      <button className={styles.brandBlock} type="button" onClick={goHome} aria-label="Ir para o início do cardápio">
        <strong className={styles.logo}>Da Família <span>Lanches</span></strong><strong className={styles.monogram} aria-hidden="true">DFL</strong>
        <span className={styles.status} aria-label={operationAccessible}>
          <i className={operationPending ? styles.pending : shopStatus.mode==="test_open" ? styles.maintenance : shopStatus.isOpen ? styles.open : styles.closed} aria-hidden="true" />
          <span>{operationLabel}</span><small className={styles.compactStatus} aria-hidden="true">{operationPending?"HORÁRIO":shopStatus.mode==="test_open"?"PAUSA":shopStatus.isOpen?(shopStatus.mode==="platforms_pickup_only"?"RETIRADA":"ABERTO"):"FECHADO"}</small>
        </span>
      </button>

      {compact && pathname === "/" && (
        <label className={styles.compactSearch}>
          <Search size={17} aria-hidden="true" />
          <input data-dfl-compact-search="true" type="search" inputMode="search" value={catalogSearch} onFocus={() => { compactSearchEditingRef.current = true; setEditing(true); setCompact(true); }} onBlur={() => { compactSearchEditingRef.current = false; setEditing(false); setCompact(window.scrollY > 120); }} onChange={(event) => updateCatalogSearch(event.target.value)} placeholder={compact?(hintLength===6?"Buscar":hints[hintIndex].slice(0,hintLength)):"Buscar"} aria-label="Buscar no cardápio" />
          {catalogSearch && <button type="button" onClick={() => updateCatalogSearch("")} aria-label="Limpar busca"><X size={15}/></button>}
        </label>
      )}

      <div className={styles.actions}>
        {currentUser ? (
          <div className={styles.accountWrap} ref={menuRef}>
            <button className={styles.account} type="button" onClick={() => setShowMenu((value) => !value)} aria-expanded={showMenu}>
              <span className={styles.accountText}>
                <b>{userName}</b>
                <small>{ordersCount} {ordersCount === 1 ? "pedido" : "pedidos"}</small>
              </span>
              {currentUser.photoURL ? (
                <img src={currentUser.photoURL} alt="" referrerPolicy="no-referrer" />
              ) : (
                <span className={styles.avatar}>{initials}</span>
              )}
            </button>

            {showMenu && (
              <div className={styles.accountMenu}>
                <button type="button" onClick={() => { openModal("account"); setShowMenu(false); }}>Minha conta</button>
                <button type="button" onClick={() => { openModal("orders"); setShowMenu(false); }}>Meus pedidos</button>
                <button type="button" onClick={() => { openModal("rewards"); setShowMenu(false); }}>Meu progresso</button>
                <button className={styles.logout} type="button" onClick={() => auth.signOut()}>Sair da conta</button>
              </div>
            )}
          </div>
        ) : guestIdentity ? (
          <div className={styles.accountWrap} ref={menuRef}>
            <button className={styles.account} type="button" onClick={()=>setShowMenu(v=>!v)} aria-expanded={showMenu}><span className={styles.accountText}><b>{guestIdentity.name.split(" ")[0]}</b><small>{guestOrderCount} {guestOrderCount===1?"pedido":"pedidos"} · neste aparelho</small></span><span className={styles.avatar}>{guestIdentity.name.slice(0,1).toUpperCase()}</span></button>
            {showMenu&&<div className={`${styles.accountMenu} ${styles.guestAccountMenu}`}><div className={styles.guestAccountIntro}><span className={styles.guestAccountCheck}>✓</span><div><strong>Dados salvos neste aparelho</strong><small>{guestOrderCount} {guestOrderCount===1?"pedido salvo":"pedidos salvos"} · seu próximo pedido fica mais rápido</small></div></div><button type="button" onClick={()=>{openModal("orders");setShowMenu(false)}}>Ver meus pedidos</button><button className={styles.googleSyncButton} type="button" onClick={()=>{openModal("login");setShowMenu(false)}}><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M21.35 12.2c0-.64-.06-1.26-.17-1.86H12v3.52h5.25a4.49 4.49 0 0 1-1.95 2.94v2.28h3.16c1.85-1.7 2.89-4.22 2.89-6.88Z"/><path fill="#34A853" d="M12 21.5c2.64 0 4.86-.87 6.48-2.37l-3.16-2.28c-.88.59-2 .94-3.32.94-2.55 0-4.71-1.72-5.48-4.04H3.26v2.35A9.79 9.79 0 0 0 12 21.5Z"/><path fill="#FBBC05" d="M6.52 13.75A5.9 5.9 0 0 1 6.2 12c0-.61.11-1.2.32-1.75V7.9H3.26A9.8 9.8 0 0 0 2.2 12c0 1.58.38 3.08 1.06 4.1l3.26-2.35Z"/><path fill="#EA4335" d="M12 6.21c1.44 0 2.73.5 3.74 1.46l2.81-2.81A9.42 9.42 0 0 0 12 2.5 9.79 9.79 0 0 0 3.26 7.9l3.26 2.35C7.29 7.93 9.45 6.21 12 6.21Z"/></svg><span><b>Sincronizar com Google</b><small>Leve pedidos e dados para outros aparelhos</small></span></button><small className={styles.localAccountNote}>Sem Google, estes dados continuam somente neste navegador.</small><button className={styles.logout} type="button" onClick={()=>{if(window.confirm("Limpar os dados salvos neste aparelho?")){clearGuestContinuity();setShowMenu(false)}}}>Limpar dados deste aparelho</button></div>}
          </div>
        ) : (
          <button className={styles.login} type="button" onClick={() => openModal("login")} aria-label="Entrar na conta"><UserRound size={17}/><span>Entrar</span></button>
        )}

        <button className={`${styles.iconButton} ${styles.assistLauncher}`} type="button" onClick={() => window.dispatchEvent(new Event("dfl:assist-open"))} aria-label="Abrir DFL Assist" title="DFL Assist"><Bot size={20} aria-hidden="true" /><small>Ajuda</small></button>
        <button className={`${styles.iconButton} ${styles.desktopCart}`} type="button" onClick={() => openModal("cart")} aria-label={`Abrir carrinho, ${totalItems} ${totalItems===1?"item":"itens"}`}>
          <ShoppingCart size={19} aria-hidden="true" />
          {totalItems > 0 && <b key={totalItems} className={styles.badge} data-added={toast?.kind==="add"} aria-hidden="true">{totalItems > 99 ? "99+" : totalItems}</b>}
        </button>
        <button className={styles.iconButton} type="button" onClick={() => openModal("menu")} aria-label="Abrir menu">
          <Menu size={20} aria-hidden="true" />
        </button>
      </div>
    </header>
    {floatingAssist&&createPortal(<aside className={`${assistStyles.floating} ${assistStyles.mobileHandoff}`} aria-label="Ajuda para comprar"><button type="button" className={assistStyles.trigger} aria-label="Abrir DFL Assist para escolher ou finalizar o pedido" onClick={()=>window.dispatchEvent(new Event("dfl:assist-open"))}><span className={assistStyles.avatar}><Bot size={19} aria-hidden="true"/></span><span className={assistStyles.copy}>Ajuda</span></button></aside>,document.body)}
    </>
  );
}
