"use client";

import { useEffect } from "react";
import { MessageCircle } from "lucide-react";
import { campaignWhatsAppMessage, sendCampaignEvent, writeCampaignOrigin } from "@/lib/commercialLinks";
import { trackPixel } from "@/lib/metaPixel";
import { businessWhatsAppUrl } from "@/lib/businessContact";
import styles from "./CampaignLinkContext.module.css";

// Faixa discreta da campanha + registro da origem no aparelho. A origem so identifica o link
// (codigo e hora); preco e desconto continuam sendo decididos pelo servidor no pedido.
export function CampaignLinkContext({ code, label, endsAt, productId }: { code: string; label: string; endsAt?: string; productId?: string }) {
  useEffect(() => {
    writeCampaignOrigin(code);
    sendCampaignEvent(code, "view");
    trackPixel("ViewContent", { content_ids: productId ? [productId] : [], content_name: label, content_type: "product" });
  }, [code, productId, label]);
  const until = endsAt ? new Date(endsAt).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" }) : "";
  return <div className={styles.strip} role="note" data-testid="campaign-strip">
    <b>{label}</b>{until && <span>Válido até {until}</span>}
    <a className={styles.assist} data-brand="whatsapp" data-brand-chip="true" href={businessWhatsAppUrl(campaignWhatsAppMessage(label, code))} target="_blank" rel="noopener noreferrer" onClick={() => sendCampaignEvent(code, "whatsapp")}><MessageCircle size={18} aria-hidden="true" /> Prefere pedir pelo WhatsApp?</a>
  </div>;
}
