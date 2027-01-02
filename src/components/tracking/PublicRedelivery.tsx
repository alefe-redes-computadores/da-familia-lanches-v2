"use client";

import { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { RedeliveryBox } from "@/components/ui/RedeliveryBox";
import { businessWhatsAppUrl } from "@/lib/businessContact";
import styles from "./TrackingExperience.module.css";
import type { RedeliveryView } from "@/lib/redelivery";

/** O pedido de nova tentativa só aparece quando o servidor confirma que o link ainda pode pedir. Sem isso
 *  (retorno encerrado, por exemplo), o cliente não fica sem saída: fala com a loja. */
export function PublicRedelivery({ onVisible, sessionKey }: { sessionKey:string; onVisible?: (visible: boolean) => void }) {
  const [view, setView] = useState<RedeliveryView | null>(null);
  const [answered, setAnswered] = useState(false);
  useEffect(() => {
    let alive = true;
    void fetch("/acompanhar/api/redelivery", { headers:{"x-dfl-tracking-session":sessionKey}, cache: "no-store", credentials: "same-origin" })
      .then((response) => response.ok ? response.json() as Promise<{ redelivery?: RedeliveryView | null }> : null)
      .then((data) => { if (alive && data?.redelivery) setView(data.redelivery); })
      .catch(() => null)
      .finally(() => { if (alive) setAnswered(true); });
    return () => { alive = false; };
  }, [sessionKey]);
  // Com o contato ou o pedido na tela, atualizar passa a ser a ação secundária: um só botão principal.
  const visible = Boolean(view) || answered;
  useEffect(() => { onVisible?.(visible); return () => onVisible?.(false); }, [visible, onVisible]);
  if (view) return <RedeliveryBox orderId="" view={view} publicLink publicSessionKey={sessionKey} onChange={setView} />;
  return answered ? <a className={styles.directions} data-contact="loja" href={businessWhatsAppUrl("Oi! Preciso falar sobre a entrega do meu pedido.")} target="_blank" rel="noopener noreferrer"><MessageCircle size={17} aria-hidden="true" /> Falar com a loja</a> : null;
}
