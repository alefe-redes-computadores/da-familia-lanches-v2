"use client";

import { Instagram, MapPin, MessageCircle, Bike, Utensils } from "lucide-react";
import { useUIStore } from "@/store/ui";
import { BUSINESS_CONTACT } from "@/lib/businessContact";
import styles from "./Footer.module.css";

export function Footer() {
  const openModal = useUIStore((state) => state.openModal);
  return (
    <footer className={styles.footer} data-dfl-campaign-footer="true">
      <div className={styles.inner}>
        <div className={styles.brand}><span>DA FAMÍLIA LANCHES</span><strong>Feito para matar a fome de verdade.</strong><p>Rua Lázaro Martins Marciel (Rua 7), 164 - Jardim Quebec, Patos de Minas/MG</p></div>
        <div className={styles.links}>
          <a href={BUSINESS_CONTACT.whatsappUrl} target="_blank" rel="noopener noreferrer" data-brand="whatsapp"><MessageCircle size={18}/> WhatsApp</a>
          <a href="https://www.instagram.com/dafamilia_patos?igsh=MTdxdDczNno4ZHRrZw==" target="_blank" rel="noopener noreferrer" data-brand="instagram"><Instagram size={18}/> Instagram</a>
          <a href="https://www.ifood.com.br/delivery/patos-de-minas-mg/da-familia-lanches-caramuru/9aadff75-b014-4e7f-a9b4-b3e478e38af8?UTM_Medium=share" target="_blank" rel="noopener noreferrer" data-brand="ifood"><Utensils size={18}/> iFood</a>
          <a href="https://oia.99app.com/dlp9/4K0zJq" target="_blank" rel="noopener noreferrer" data-brand="food99"><b aria-hidden="true">99</b> 99Food · Normal</a>
          <a href="https://oia.99app.com/dlp9/dR7KYG" target="_blank" rel="noopener noreferrer" data-brand="food99"><b aria-hidden="true">99</b> 99Food · Premium</a>
          <a href="https://url-eu.mykeeta.com/holO5cUz" target="_blank" rel="noopener noreferrer" data-brand="keeta"><Bike size={18}/> Keeta</a>
          <a href="https://www.google.com/maps/search/?api=1&query=Da+Fam%C3%ADlia+Lanches+Patos+de+Minas" target="_blank" rel="noopener noreferrer"><MapPin size={18}/> Como chegar</a>
        </div>
        <div className={styles.legal}><span>© {new Date().getFullYear()} Da Família Lanches</span><button type="button" onClick={() => openModal("terms")}>Termos e privacidade</button></div>
      </div>
    <p className={styles.developer}>Desenvolvido com ❤️ por Álefe Jôhsefe</p></footer>
  );
}
