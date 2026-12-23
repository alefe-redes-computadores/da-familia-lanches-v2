"use client";

import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { auth } from "@/lib/firebase";
import type { BaoSignalSummary } from "@/lib/baoSignals";
import { useCatalog } from "@/hooks/useCatalog";
import { useShopStatus } from "@/hooks/useShopStatus";
import { usePaymentFacts } from "@/hooks/usePaymentFacts";
import { loadFirestore } from "@/lib/firestoreClient";
import { STORE_PROFILE_DOC, normalizeStoreProfile, storeProfileGaps } from "@/lib/storeProfile";
import { activeFacts } from "@/lib/paymentFacts";
import { summarizeCatalogCompleteness } from "@/lib/catalogCompleteness";
import { baoDemand, baoGaps, baoManagerFinding, baoPairs, type BaoDemandOrder, type BaoGap } from "@/lib/baoGestor";
import { AdminSection } from "@/components/admin/ui/AdminSection";
import { BaoNote } from "@/components/ui/BaoNote";
import styles from "./BaoGestorCard.module.css";

export function BaoGestorCard({ pedidos, ready, historyHasMore, onGo }: { pedidos: readonly BaoDemandOrder[]; ready: boolean; historyHasMore: boolean; onGo: (tab: BaoGap["tab"]) => void }) {
  const { products, loading, error } = useCatalog();
  const shop = useShopStatus();
  const catalogReady = !loading && !error;
  const payments = usePaymentFacts();
  // Lê o documento publicado: os padrões do código nunca contam como cadastro preenchido.
  const [profile, setProfile] = useState<string[] | null>(null);
  useEffect(() => {
    let active = true;
    void loadFirestore().then(async ({ fs: { doc, getDocFromServer }, db }) => {
      const snap = await getDocFromServer(doc(db, "settings", STORE_PROFILE_DOC));
      if (active) setProfile(storeProfileGaps(normalizeStoreProfile(snap.exists() ? snap.data() : null)));
    }).catch(() => { if (active) setProfile(null); });
    return () => { active = false; };
  }, []);
  const gaps = baoGaps({
    profile,
    hoursPublished: shop.confirmed === true ? shop.publicFactsConfirmed === true : null,
    catalog: catalogReady ? summarizeCatalogCompleteness(products) : null,
    payments: payments ? { brands: activeFacts(payments, "brand").length, vouchers: activeFacts(payments, "voucher").length, cardOff: payments.disabledMethods.includes("cartao"), acceptedCards: [...activeFacts(payments, "brand"), ...activeFacts(payments, "voucher")].filter((fact) => fact.status === "accepted").length } : null,
  });
  const demand = baoDemand(ready ? pedidos : []);
  const pairs = baoPairs(ready ? pedidos : []);
  // undefined: lendo; null: não deu para ler (nunca vira "nada aconteceu").
  const [signals, setSignals] = useState<BaoSignalSummary | null | undefined>(undefined);
  useEffect(() => {
    let active = true;
    void (async () => {
      const token = await auth.currentUser?.getIdToken();
      const response = await fetch("/api/admin/bao-signals", { cache: "no-store", headers: { authorization: `Bearer ${token}` } });
      if (active) setSignals(response.ok ? await response.json() as BaoSignalSummary : null);
    })().catch(() => { if (active) setSignals(null); });
    return () => { active = false; };
  }, []);
  const finding = baoManagerFinding(gaps, demand, signals);
  const quiet = signals && !signals.searches.length && !signals.unanswered.length && !signals.refusals.length;
  const terms = [...(signals?.searches ?? []).map((item) => ({ ...item, what: "buscas" })), ...(signals?.unanswered ?? []).map((item) => ({ ...item, what: "perguntas" }))];
  return <div className={styles.manager}>
    {finding && <BaoNote headline={finding.title} tag={finding.tag}><p>{finding.text}</p></BaoNote>}
    <AdminSection title="O que o Bão ainda não sabe" aside={catalogReady && shop.confirmed === true ? gaps.length || undefined : undefined}
      hint={!catalogReady || shop.confirmed !== true || !payments || !profile ? "Ainda não consegui conferir tudo. Esta lista pode estar incompleta." : gaps.length ? undefined : "Horários, cardápio, pagamentos e cadastro da loja conferidos."}>
      {gaps.length > 0 && <ul className={styles.list}>{gaps.map((gap) => <li key={gap.key}><button type="button" onClick={() => onGo(gap.tab)}><span><strong>{gap.label}</strong><small>{gap.detail}</small></span><ChevronRight size={18} aria-hidden="true" /></button></li>)}</ul>}
    </AdminSection>
    <AdminSection title="O que não acharam ou o Bão não soube" hint={signals === undefined ? "Conferindo os últimos 14 dias." : signals === null ? "Não consegui ler agora. Isso não quer dizer que não houve buscas." : quiet ? "Nada se repetiu nos últimos 14 dias." : "Últimos 14 dias, sem conta nem aparelho. Só aparece o que se repetiu."}>
      {terms.length > 0 && <ul className={styles.asks}>{terms.map((item) => <li key={item.what + item.term}><span>{item.term}</span><b>{item.count} {item.what}</b></li>)}</ul>}
    </AdminSection>
    {signals && signals.refusals.length > 0 && <AdminSection title="Onde o pedido travou" hint="Recusas no fechamento nos últimos 14 dias.">
      <ul className={styles.asks}>{signals.refusals.map((item) => <li key={item.code}><span>{item.label}</span><b>{item.count} {item.count === 1 ? "vez" : "vezes"}</b></li>)}</ul>
    </AdminSection>}
    {pairs.length > 0 && <AdminSection title="Saem juntos" hint="Nos pedidos carregados. Se fizer sentido uma oferta, o preço é você que decide.">
      <ul className={styles.asks}>{pairs.map((pair) => <li key={pair.names.join()}><span>{pair.names.join(" + ")}</span><b>{pair.orders} pedidos</b></li>)}</ul>
    </AdminSection>}
    <AdminSection title="O que os clientes têm pedido"
      hint={!ready ? "Pedidos ainda não confirmados." : `Recados repetidos em ${demand.considered === 1 ? "1 pedido carregado" : `${demand.considered} pedidos carregados`}${historyHasMore ? " (há mais no histórico)" : ""}.`}>
      {ready && (demand.asks.length > 0
        ? <ul className={styles.asks}>{demand.asks.map((ask) => <li key={ask.text}><span>{ask.text}</span><b>{ask.orders} pedidos</b></li>)}</ul>
        : <p className={styles.note}>Nenhum recado se repetiu nesses pedidos.</p>)}
    </AdminSection>
  </div>;
}
