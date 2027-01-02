"use client";

import { Clock, Heart, MapPin, MessageCircle } from "lucide-react";
import { BrandMark } from "@/components/ui/BrandMark";
import { storeAddressLine } from "@/lib/storeProfile";
import { useStoreProfile } from "@/hooks/useStoreProfile";
import { channelById, channelState, groupPlatforms, type ChannelId } from "@/lib/officialChannels";
import { PlatformChannels } from "@/components/ui/PlatformChannels";
import { useOfficialChannels } from "@/hooks/useOfficialChannels";
import { sendCampaignEvent } from "@/lib/commercialLinks";
import { channelCode } from "@/lib/channelRoutes";
import { useShopStatus } from "@/hooks/useShopStatus";
import { weeklyHoursSentence } from "@/lib/channelReplies";
import type { StoreSettings } from "@/lib/storeSchedule";
import styles from "./Footer.module.css";

export function Footer() {
  const channels = useOfficialChannels();
  const shop = useShopStatus();
  const profile = useStoreProfile();
  // Só o horário publicado pelo gestor e confirmado agora; sem isso, nada é prometido.
  const hours = shop.publicFactsConfirmed && shop.publicSchedule ? weeklyHoursSentence(shop.publicSchedule as StoreSettings) : "";
  // Canal desativado some; pausado aparece sem link e com o aviso do gestor.
  const link = (id: ChannelId, children: React.ReactNode, brand: string) => {
    const channel = channelById(channels, id); const state = channel ? channelState(channel) : "enabled";
    if (state === "disabled" || !channel?.url) return null;
    if (state === "unavailable") return <span key={id} data-brand={brand} data-brand-chip="true" data-unavailable="true" aria-disabled="true" title={channel?.note || "Indisponível por enquanto"}>{children} · indisponível por enquanto</span>;
    return <a key={id} href={channel.url} onClick={() => sendCampaignEvent(channelCode(id), "view")} target="_blank" rel="noopener noreferrer" data-brand={brand} data-brand-chip="true">{children}</a>;
  };
  return (
    <footer className={styles.footer} data-dfl-campaign-footer="true" data-dfl-theme-surface="true">
      <div className={styles.inner}>
        <div className={styles.brand}><i aria-hidden="true"><BrandMark /></i><div><span>Da Família Lanches</span><p>Aqui o sabor é de casa <Heart size={14} aria-hidden="true" /></p></div></div>
        <strong className={styles.headline}>Feito para matar a fome de verdade.</strong>
        <ul className={styles.facts}>
          <li><MapPin size={18} aria-hidden="true"/><span>{storeAddressLine(profile)}{profile.reference ? ` · ${profile.reference}` : ""}<a href="https://www.google.com/maps/search/?api=1&query=Da+Fam%C3%ADlia+Lanches+Patos+de+Minas" target="_blank" rel="noopener noreferrer" data-brand="maps" data-brand-chip="true">Como chegar ↗</a></span></li>
          {hours&&<li><Clock size={18} aria-hidden="true"/><span>Horário habitual: {hours}</span></li>}
        </ul>
        <nav className={styles.linkGroups} aria-label="Canais da Da Família Lanches"><section><h2>Converse com a Família</h2><div className={styles.links}>
          {link("whatsapp", <><MessageCircle size={18}/> WhatsApp</>, "whatsapp")}
          {link("instagram", <><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg> Instagram</>, "instagram")}
        </div></section><section><h2>Peça também pelos aplicativos</h2><div className={styles.apps}>
          <PlatformChannels groups={groupPlatforms(channels)} />
        </div></section></nav>
        <div className={styles.legal}><span>© {new Date().getFullYear()} Da Família Lanches</span><nav aria-label="Informações legais"><a href="/termos">Termos de uso</a><a href="/privacidade">Privacidade</a></nav></div>
      </div>
    <p className={styles.developer}>Desenvolvido com <Heart size={12} aria-label="carinho" /> por Álefe Jôhsefe</p></footer>
  );
}
