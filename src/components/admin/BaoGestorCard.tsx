"use client";

import { ChevronRight } from "lucide-react";
import { useCatalog } from "@/hooks/useCatalog";
import { useShopStatus } from "@/hooks/useShopStatus";
import { usePaymentFacts } from "@/hooks/usePaymentFacts";
import { activeFacts } from "@/lib/paymentFacts";
import { summarizeCatalogCompleteness } from "@/lib/catalogCompleteness";
import { baoDemand, baoGaps, baoManagerFinding, type BaoDemandOrder, type BaoGap } from "@/lib/baoGestor";
import { AdminSection } from "@/components/admin/ui/AdminSection";
import { BaoNote } from "@/components/ui/BaoNote";
import styles from "./BaoGestorCard.module.css";

export function BaoGestorCard({ pedidos, ready, historyHasMore, onGo }: { pedidos: readonly BaoDemandOrder[]; ready: boolean; historyHasMore: boolean; onGo: (tab: BaoGap["tab"]) => void }) {
  const { products, loading, error } = useCatalog();
  const shop = useShopStatus();
  const catalogReady = !loading && !error;
  const payments = usePaymentFacts();
  const gaps = baoGaps({
    hoursPublished: shop.confirmed === true ? shop.publicFactsConfirmed === true : null,
    catalog: catalogReady ? summarizeCatalogCompleteness(products) : null,
    payments: payments ? { brands: activeFacts(payments, "brand").length, vouchers: activeFacts(payments, "voucher").length, cardOff: payments.disabledMethods.includes("cartao"), acceptedCards: [...activeFacts(payments, "brand"), ...activeFacts(payments, "voucher")].filter((fact) => fact.status === "accepted").length } : null,
  });
  const demand = baoDemand(ready ? pedidos : []);
  const finding = baoManagerFinding(gaps, demand);
  return <div className={styles.manager}>
    {finding && <BaoNote headline={finding.title} tag={finding.tag}><p>{finding.text}</p></BaoNote>}
    <AdminSection title="O que o Bão ainda não sabe" aside={catalogReady && shop.confirmed === true ? gaps.length || undefined : undefined}
      hint={!catalogReady || shop.confirmed !== true || !payments ? "Ainda não consegui conferir tudo. Esta lista pode estar incompleta." : gaps.length ? undefined : "Horários, cardápio e pagamentos conferidos."}>
      {gaps.length > 0 && <ul className={styles.list}>{gaps.map((gap) => <li key={gap.key}><button type="button" onClick={() => onGo(gap.tab)}><span><strong>{gap.label}</strong><small>{gap.detail}</small></span><ChevronRight size={18} aria-hidden="true" /></button></li>)}</ul>}
      <p className={styles.note}>Bandeiras de cartão, vale-refeição e tempo de entrega ainda não têm cadastro: o Bão pede para o cliente confirmar com a equipe.</p>
    </AdminSection>
    <AdminSection title="O que os clientes têm pedido"
      hint={!ready ? "Pedidos ainda não confirmados." : `Recados repetidos em ${demand.considered === 1 ? "1 pedido carregado" : `${demand.considered} pedidos carregados`}${historyHasMore ? " (há mais no histórico)" : ""}.`}>
      {ready && (demand.asks.length > 0
        ? <ul className={styles.asks}>{demand.asks.map((ask) => <li key={ask.text}><span>{ask.text}</span><b>{ask.orders} pedidos</b></li>)}</ul>
        : <p className={styles.note}>Nenhum recado se repetiu nesses pedidos.</p>)}
    </AdminSection>
  </div>;
}
