"use client";

import { useEffect, useState } from "react";
import { useUIStore } from "@/store/ui";
import { metaPixelConfigured, readAdsConsent, writeAdsConsent } from "@/lib/metaPixel";
import styles from "./PrivacyBanner.module.css";

const STORAGE_KEY = "dfl-privacy-accepted";

export function PrivacyBanner() {
  const [visible, setVisible] = useState(false);
  const openModal = useUIStore((state) => state.openModal);
  const activeModal=useUIStore(state=>state.activeModal);
  const menuOpen=useUIStore(state=>state.isMobileMenuOpen);
  const assistOpen=useUIStore(state=>state.assistOpen);

  useEffect(() => {
    try{if (localStorage.getItem(STORAGE_KEY) && (!metaPixelConfigured() || readAdsConsent() !== null)) return;}catch{}
    const timer = window.setTimeout(() => setVisible(true), 700);
    return () => window.clearTimeout(timer);
  }, []);

  if (!visible||activeModal||menuOpen||assistOpen) return null;

  return (
    <aside className={styles.banner} aria-label="Aviso de privacidade">
      <div><strong>Cookies e privacidade</strong><p>{metaPixelConfigured() ? "Usamos o necessário para manter carrinho, login e preferências. Se você aceitar, também medimos a visita a anúncios (sem dados pessoais). Recusar não muda nada no seu pedido." : "Usamos apenas o necessário para manter carrinho, login e preferências."}</p></div>
      <div className={styles.actions}><button className={styles.terms} type="button" onClick={() => openModal("terms")}>Ver política</button>{metaPixelConfigured() && <button className={styles.terms} type="button" onClick={() => { try{localStorage.setItem(STORAGE_KEY, "true");}catch{} writeAdsConsent("denied"); setVisible(false); }}>Só o necessário</button>}<button className={styles.accept} type="button" onClick={() => { try{localStorage.setItem(STORAGE_KEY, "true");}catch{} if (metaPixelConfigured()) writeAdsConsent("granted"); setVisible(false); }}>{metaPixelConfigured() ? "Aceitar medição" : "Entendi"}</button></div>
    </aside>
  );
}
