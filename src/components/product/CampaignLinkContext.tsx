"use client";

import { useEffect } from "react";
import { ORIGIN_STORAGE_KEY } from "@/lib/commercialLinks";
import styles from "./CampaignLinkContext.module.css";

// Faixa discreta da campanha + registro da origem no aparelho. A origem so identifica o link
// (codigo e hora); preco e desconto continuam sendo decididos pelo servidor no pedido.
export function CampaignLinkContext({ code, label, endsAt }: { code: string; label: string; endsAt?: string }) {
  useEffect(() => {
    try { localStorage.setItem(ORIGIN_STORAGE_KEY, JSON.stringify({ code, at: Date.now() })); } catch { /* sem armazenamento: segue sem origem */ }
  }, [code]);
  const until = endsAt ? new Date(endsAt).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" }) : "";
  return <div className={styles.strip} role="note" data-testid="campaign-strip">
    <b>{label}</b>{until && <span>Válido até {until}</span>}
  </div>;
}
