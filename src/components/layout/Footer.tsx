"use client";

import { MapPin, MessageCircle, Bike, Utensils, ShoppingBag } from "lucide-react";
import { storeAddressLine } from "@/lib/storeProfile";
import { useStoreProfile } from "@/hooks/useStoreProfile";
import { channelById, channelState, isCustomChannel, type ChannelId } from "@/lib/officialChannels";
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
        <div className={styles.brand}><span>DA FAMÍLIA LANCHES</span><strong>Feito para matar a fome de verdade.</strong><p>{storeAddressLine(profile)}{profile.reference ? ` · ${profile.reference}` : ""}</p>{hours&&<p>Horário habitual: {hours}</p>}</div>
        <nav className={styles.linkGroups} aria-label="Canais da Da Família Lanches"><section><h2>Atendimento</h2><div className={styles.links}>
          {link("whatsapp", <><MessageCircle size={18}/> WhatsApp</>, "whatsapp")}
          </div></section><section><h2>Redes sociais</h2><div className={styles.links}>{link("instagram", <><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg> Instagram</>, "instagram")}</div></section><section><h2>Localização</h2><div className={styles.links}>
          <a href="https://www.google.com/maps/search/?api=1&query=Da+Fam%C3%ADlia+Lanches+Patos+de+Minas" target="_blank" rel="noopener noreferrer" data-brand="maps" data-brand-chip="true"><MapPin size={18}/> Como chegar</a>
        </div></section><section><h2>Peça também pelos aplicativos</h2><div className={styles.links}>
          {link("ifood", <><Utensils size={18}/> iFood</>, "ifood")}
          {link("ifood-premium", <><Utensils size={18}/> iFood · Premium</>, "ifood")}
          {link("food99-normal", <><b aria-hidden="true">99</b> 99Food · Normal</>, "food99")}
          {link("food99-premium", <><b aria-hidden="true">99</b> 99Food · Premium</>, "food99")}
          {link("keeta", <><Bike size={18}/> Keeta</>, "keeta")}
          {channels.filter((channel) => isCustomChannel(channel.id)).map((channel) => link(channel.id, <><ShoppingBag size={18}/> {channel.label}</>, "custom"))}
        </div></section></nav>
        <div className={styles.legal}><span>© {new Date().getFullYear()} Da Família Lanches</span><nav aria-label="Informações legais"><a href="/termos">Termos de uso</a><a href="/privacidade">Privacidade</a></nav></div>
      </div>
    <p className={styles.developer}>Desenvolvido com ❤️ por Álefe Jôhsefe</p></footer>
  );
}
