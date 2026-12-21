"use client";

import { MapPin, MessageCircle, Bike, Utensils } from "lucide-react";
import { BUSINESS_CONTACT } from "@/lib/businessContact";
import { channelById, channelState, type ChannelId } from "@/lib/officialChannels";
import { useOfficialChannels } from "@/hooks/useOfficialChannels";
import styles from "./Footer.module.css";

export function Footer() {
  const channels = useOfficialChannels();
  // Canal desativado some; pausado aparece sem link e com o aviso do gestor.
  const link = (id: ChannelId, fallback: string, children: React.ReactNode, brand: string) => {
    const channel = channelById(channels, id); const state = channel ? channelState(channel) : "enabled";
    if (state === "disabled") return null;
    if (state === "unavailable") return <span key={id} data-brand={brand} data-brand-chip="true" data-unavailable="true" aria-disabled="true" title={channel?.note || "Indisponível por enquanto"}>{children} · indisponível por enquanto</span>;
    return <a key={id} href={channel?.url || fallback} target="_blank" rel="noopener noreferrer" data-brand={brand} data-brand-chip="true">{children}</a>;
  };
  return (
    <footer className={styles.footer} data-dfl-campaign-footer="true" data-dfl-theme-surface="true">
      <div className={styles.inner}>
        <div className={styles.brand}><span>DA FAMÍLIA LANCHES</span><strong>Feito para matar a fome de verdade.</strong><p>{BUSINESS_CONTACT.address}</p></div>
        <nav className={styles.linkGroups} aria-label="Canais da Da Família Lanches"><section><h2>Atendimento</h2><div className={styles.links}>
          {link("whatsapp", BUSINESS_CONTACT.whatsappUrl, <><MessageCircle size={18}/> WhatsApp</>, "whatsapp")}
          </div></section><section><h2>Redes sociais</h2><div className={styles.links}>{link("instagram", BUSINESS_CONTACT.instagramUrl, <><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg> Instagram</>, "instagram")}</div></section><section><h2>Localização</h2><div className={styles.links}>
          <a href="https://www.google.com/maps/search/?api=1&query=Da+Fam%C3%ADlia+Lanches+Patos+de+Minas" target="_blank" rel="noopener noreferrer" data-brand="maps" data-brand-chip="true"><MapPin size={18}/> Como chegar</a>
        </div></section><section><h2>Peça também pelos aplicativos</h2><div className={styles.links}>
          {link("ifood", "https://www.ifood.com.br/delivery/patos-de-minas-mg/da-familia-lanches-caramuru/9aadff75-b014-4e7f-a9b4-b3e478e38af8?UTM_Medium=share", <><Utensils size={18}/> iFood</>, "ifood")}
          {link("food99-normal", "https://oia.99app.com/dlp9/4K0zJq", <><b aria-hidden="true">99</b> 99Food · Normal</>, "food99")}
          {link("food99-premium", "https://oia.99app.com/dlp9/dR7KYG", <><b aria-hidden="true">99</b> 99Food · Premium</>, "food99")}
          {link("keeta", "https://url-eu.mykeeta.com/holO5cUz", <><Bike size={18}/> Keeta</>, "keeta")}
        </div></section></nav>
        <div className={styles.legal}><span>© {new Date().getFullYear()} Da Família Lanches</span><nav aria-label="Informações legais"><a href="/termos">Termos de uso</a><a href="/privacidade">Privacidade</a></nav></div>
      </div>
    <p className={styles.developer}>Desenvolvido com ❤️ por Álefe Jôhsefe</p></footer>
  );
}
