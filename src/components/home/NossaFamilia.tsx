"use client";

// CX22 (desenho aprovado): quem somos, quando atendemos, como ajudar e onde mais pedir.
// Tudo vem do cadastro da loja e dos canais do Admin; nada é afirmado sem leitura confirmada.
import Link from "next/link";
import { Camera, ChevronRight, Clock, ExternalLink, MapPin, MessageCircle, ShoppingBag, Sparkles } from "lucide-react";
import { PageTopbar } from "@/components/layout/PageTopbar";
import { useStoreProfile } from "@/hooks/useStoreProfile";
import { useOfficialChannels } from "@/hooks/useOfficialChannels";
import { useShopStatus } from "@/hooks/useShopStatus";
import { storeAddressLine, storeMapsUrl } from "@/lib/storeProfile";
import { channelById, channelState, visibleChannels, type OfficialChannel } from "@/lib/officialChannels";
import { weeklyHoursSentence } from "@/lib/channelReplies";
import { sendCampaignEvent } from "@/lib/commercialLinks";
import { channelCode } from "@/lib/channelRoutes";
import type { StoreSettings } from "@/lib/storeSchedule";
import styles from "./NossaFamilia.module.css";

export function NossaFamilia() {
  const profile = useStoreProfile();
  const channels = useOfficialChannels();
  const shop = useShopStatus();
  const hours = shop.publicFactsConfirmed && shop.publicSchedule ? weeklyHoursSentence(shop.publicSchedule as StoreSettings) : "";
  const reachable = (id: "whatsapp" | "instagram") => { const channel = channelById(channels, id); return channel && channel.url && channelState(channel) === "enabled" ? channel : null; };
  const whatsapp = reachable("whatsapp");
  const instagram = reachable("instagram");
  const platforms = visibleChannels(channels, "platform").filter((channel) => channel.url);
  const external = (channel: OfficialChannel) => ({ href: channel.url as string, target: "_blank", rel: "noopener noreferrer", onClick: () => sendCampaignEvent(channelCode(channel.id), "view") });

  return (
    <div className={styles.page}>
      <div className={styles.content}>
        <PageTopbar title="Nossa família" />
        <header className={styles.intro}>
          <h1>Da Família <span>Lanches</span></h1>
          <p>Aqui o sabor é de casa.</p>
          <small>{profile.city} · {profile.state}</small>
        </header>

        <section className={styles.list} aria-label="Atendimento">
          <div className={styles.row}><Clock size={20} aria-hidden="true" /><span><b>Horário de atendimento</b><small>{hours || "Não consegui conferir o horário agora."}</small></span></div>
          <a className={styles.row} href={storeMapsUrl(profile)} target="_blank" rel="noopener noreferrer"><MapPin size={20} aria-hidden="true" /><span><b>Como chegar</b><small>{storeAddressLine(profile)}</small></span><ExternalLink size={16} aria-hidden="true" /></a>
        </section>

        <section className={styles.list}>
          <h2>Como podemos ajudar?</h2>
          <Link className={styles.row} href="/"><ShoppingBag size={20} aria-hidden="true" /><span><b>Fazer meu pedido</b><small>Cardápio oficial da família</small></span><ChevronRight size={18} aria-hidden="true" /></Link>
          {whatsapp && <a className={styles.row} {...external(whatsapp)}><MessageCircle size={20} aria-hidden="true" /><span><b>Falar com a equipe</b><small>Atendimento pelo WhatsApp</small></span><ChevronRight size={18} aria-hidden="true" /></a>}
          {instagram && <a className={styles.row} {...external(instagram)}><Camera size={20} aria-hidden="true" /><span><b>Acompanhar novidades</b><small>Nosso Instagram oficial</small></span><ChevronRight size={18} aria-hidden="true" /></a>}
          <button type="button" className={styles.row} onClick={() => window.dispatchEvent(new Event("dfl:assist-open"))}><Sparkles size={20} aria-hidden="true" /><span><b>Perguntar ao Bão</b><small>Dúvidas sobre o cardápio e pedidos</small></span><ChevronRight size={18} aria-hidden="true" /></button>
        </section>

        {platforms.length > 0 && <section className={styles.list}>
          <h2>Outras plataformas</h2>
          {platforms.map((channel) => channelState(channel) === "unavailable"
            ? <div className={styles.row} key={channel.id} aria-disabled="true"><ShoppingBag size={20} aria-hidden="true" /><span><b>{channel.label}</b><small>{channel.note || "Indisponível por enquanto"}</small></span></div>
            : <a className={styles.row} key={channel.id} {...external(channel)}><ShoppingBag size={20} aria-hidden="true" /><span><b>{channel.label}</b></span><ExternalLink size={16} aria-hidden="true" /></a>)}
        </section>}
      </div>
    </div>
  );
}
