"use client";

import { useEffect } from "react";
import { writeCampaignOrigin } from "@/lib/commercialLinks";
import styles from "./CampaignLinkContext.module.css";

// Faixa discreta da campanha + registro da origem no aparelho. A origem so identifica o link
// (codigo e hora); preco e desconto continuam sendo decididos pelo servidor no pedido.
export function CampaignLinkContext({ code, label, endsAt }: { code: string; label: string; endsAt?: string }) {
  useEffect(() => {
    writeCampaignOrigin(code);
  }, [code]);
  const until = endsAt ? new Date(endsAt).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" }) : "";
  return <div className={styles.strip} role="note" data-testid="campaign-strip">
    <b>{label}</b>{until && <span>Válido até {until}</span>}
  </div>;
}
