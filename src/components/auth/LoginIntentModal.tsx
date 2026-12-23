"use client";
import { GoogleMark } from "@/components/auth/GoogleMark";

import { useUIStore } from "@/store/ui";
import { ModalBase } from "@/components/ui/ModalBase";
import styles from "./LoginIntentModal.module.css";
import { useEffect, useState } from "react";
import { dismissGooglePrompt, readGuestIdentity, readGuestOrders, type GuestIdentity } from "@/lib/guestContinuity";
import { BrandMark } from "@/components/ui/BrandMark";

export function LoginIntentModal() {
  const closeModal = useUIStore((s) => s.closeModal);
  const openModal = useUIStore((s) => s.openModal);
  const [guest,setGuest]=useState<GuestIdentity|null>(null);
  const [localOrders,setLocalOrders]=useState(0);
  useEffect(()=>{const sync=()=>{setGuest(readGuestIdentity());setLocalOrders(readGuestOrders().length)};sync();window.addEventListener("dfl:guest-continuity",sync);return()=>window.removeEventListener("dfl:guest-continuity",sync)},[]);

  return (
    <ModalBase title={guest ? `Olá, ${guest.name.split(" ")[0]}` : "Seu pedido já começou"} onClose={closeModal}>
      <div className={styles.wrap}>
        <div className={styles.brand}><BrandMark /></div>
        <div className={styles.copy}>
          <span className={styles.eyebrow}>{guest ? "PERFIL NESTE APARELHO" : "ITEM ADICIONADO"}</span>
          <h3>{guest ? `${localOrders} ${localOrders===1?"pedido salvo":"pedidos salvos"} neste aparelho.` : "Seu pedido, do seu jeito."}</h3>
          <p>{guest ? "Seus dados e pedidos deste navegador agilizam as próximas compras. Sincronize com Google para levar seu histórico a outros aparelhos." : "Entre com Google para histórico e praticidade, ou continue como convidado e finalize pelo WhatsApp."}</p>
        </div>

        <button className={styles.primary} type="button" onClick={() => openModal("login")}>
          <span className={styles.googleMark} aria-hidden="true"><GoogleMark/></span><span>{guest ? "Sincronizar com Google" : "Entrar com Google"}</span>
        </button>
        <button className={styles.secondary} type="button" onClick={() => { if(guest) dismissGooglePrompt(); closeModal(); }}>
          {guest ? "Continuar somente neste aparelho" : "Continuar como convidado · WhatsApp"}
        </button>
      </div>
    </ModalBase>
  );
}
