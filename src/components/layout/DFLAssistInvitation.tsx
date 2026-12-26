"use client";

import { currentVisitorKind } from "@/lib/visitorProfile";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Sparkles, X } from "lucide-react";
import { useUIStore } from "@/store/ui";
import styles from "./DFLAssistInvitation.module.css";
import { BaoIconTile } from "@/components/ui/bao/BaoIcon";
import { useAutomaticAssistPresence } from "@/hooks/useAutomaticAssistPresence";

const inviteKey = "dfl:assist-invite-dismissed-v1";
const tourKey = "dfl:assist-tour-v1";

/** Convite de primeira visita, opcional e sem abrir um modal espontaneamente. */
export function DFLAssistInvitation() {
  const [eligible, setEligible] = useState(false);
  const [mobile,setMobile]=useState(true);
  useEffect(()=>{const mq=window.matchMedia("(max-width:760px)");const sync=()=>setMobile(mq.matches);sync();mq.addEventListener("change",sync);return()=>mq.removeEventListener("change",sync);},[]);
  const [atTop, setAtTop] = useState(true);
  const pathname = usePathname();
  const activeModal = useUIStore(state => state.activeModal);
  const assistOpen=useUIStore(state=>state.assistOpen);
  const toast=useUIStore(state=>state.cartToasts[0]??null);

  useEffect(() => {
    try { setEligible(!localStorage.getItem(inviteKey) && !localStorage.getItem(tourKey) && currentVisitorKind() !== "recurring"); }
    catch { setEligible(false); }
    const update = () => setAtTop(window.scrollY < 100);
    update();
    window.addEventListener("scroll", update, { passive: true });
    const onOpened = () => { setEligible(false); try { localStorage.setItem(inviteKey, "1"); } catch {} };
    window.addEventListener("dfl:assist-open", onOpened);
    return () => { window.removeEventListener("scroll", update); window.removeEventListener("dfl:assist-open", onOpened); };
  }, []);

  const ready = useAutomaticAssistPresence(eligible && atTop && pathname === "/" && !activeModal && !assistOpen && !toast && !mobile);
  if (!ready || !eligible || !atTop || pathname !== "/" || activeModal || assistOpen || toast || mobile) return null;
  const dismiss = () => { setEligible(false); try { localStorage.setItem(inviteKey, "1"); } catch {} };
  const launch = () => { dismiss(); window.dispatchEvent(new CustomEvent("dfl:assist-open", { detail: { mode: "guide" } })); };

  return (
    <aside className={styles.invite} aria-label="Ajuda para fazer seu pedido">
      <button type="button" className={styles.close} onClick={dismiss} aria-label="Dispensar dica de ajuda"><X size={15}/></button>
      <div className={styles.title}><BaoIconTile icon={Sparkles} tone="identity" size={18} /><strong>Primeira vez por aqui?</strong></div>
      <p>Quer ajuda para escolher e finalizar seu pedido?</p>
      <button type="button" className={styles.launch} onClick={launch}>Ver guia de compra</button>
    </aside>
  );
}
