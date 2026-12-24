"use client";

import { useCallback, useEffect, useState } from "react";
import { auth } from "@/lib/firebase";
import { loadFirestore } from "@/lib/firestoreClient";
import { useCatalog } from "@/hooks/useCatalog";
import { useShopStatus } from "@/hooks/useShopStatus";
import { usePaymentFacts } from "@/hooks/usePaymentFacts";
import { STORE_PROFILE_DOC, normalizeStoreProfile, storeProfileGaps } from "@/lib/storeProfile";
import { activeFacts } from "@/lib/paymentFacts";
import { channelTakesUrl, normalizeOfficialChannels } from "@/lib/officialChannels";
import { normalizeCommercialLinks, type CommercialLink } from "@/lib/commercialLinks";
import { summarizeCatalogCompleteness } from "@/lib/catalogCompleteness";
import { baoGaps, combosWithPausedItem, comboOfferProblems, linksWithoutOffer } from "@/lib/baoGestor";
import { EMPTY_BAO_KNOWLEDGE, type BaoKnowledge, baoCoverage, baoCoverageChecks, baoLearningItems } from "@/lib/baoKnowledge";
import type { BaoSignalSummary } from "@/lib/baoSignals";

const SIGNAL_REFRESH_MS = 120_000;

/** Uma leitura só para a Central e para os avisos nas outras telas: mesmas fontes, mesma conclusão. */
export function useBaoInsights() {
  const { products, loading, error } = useCatalog();
  const shop = useShopStatus();
  const payments = usePaymentFacts();
  // O gestor vê o cadastro completo (inclusive desligados); o público só a projeção.
  const [knowledge, setKnowledge] = useState<BaoKnowledge | null>(null);
  const catalogReady = !loading && !error;
  // Lê o documento publicado: os padrões do código nunca contam como cadastro preenchido.
  const [profile, setProfile] = useState<string[] | null>(null);
  // undefined: lendo; null: não deu para ler (nunca vira "nada aconteceu").
  const [signals, setSignals] = useState<BaoSignalSummary | null | undefined>(undefined);
  // null: não lido; a falta de leitura nunca vira "está tudo certo".
  const [noLink, setNoLink] = useState<string[] | null>(null);
  const [links, setLinks] = useState<CommercialLink[] | null>(null);
  const [round, setRound] = useState(0);
  const refresh = useCallback(() => setRound((value) => value + 1), []);
  useEffect(() => {
    let active = true;
    void loadFirestore().then(async ({ fs: { doc, getDocFromServer }, db }) => {
      const snap = await getDocFromServer(doc(db, "settings", STORE_PROFILE_DOC));
      if (active) setProfile(storeProfileGaps(normalizeStoreProfile(snap.exists() ? snap.data() : null)));
    }).catch(() => { if (active) setProfile(null); });
    void loadFirestore().then(async ({ fs: { doc, getDocFromServer }, db }) => {
      const snap = await getDocFromServer(doc(db, "settings", "officialChannels"));
      // Sem cadastro salvo, nada é cobrado: os padrões do código não são escolha da loja.
      if (active) setNoLink(snap.exists() ? normalizeOfficialChannels(snap.data()).filter((channel) => channel.enabled && channelTakesUrl(channel.kind) && !channel.url).map((channel) => channel.label) : []);
    }).catch(() => { if (active) setNoLink(null); });
    void (async () => {
      const token = await auth.currentUser?.getIdToken();
      const response = await fetch("/api/admin/commercial-links", { cache: "no-store", headers: { authorization: `Bearer ${token}` } });
      const body = response.ok ? await response.json() as { items?: unknown; configured?: boolean } : null;
      if (active) setLinks(body ? (body.configured ? normalizeCommercialLinks(body.items) : []) : null);
    })().catch(() => { if (active) setLinks(null); });
    void (async () => {
      const token = await auth.currentUser?.getIdToken();
      const response = await fetch("/api/admin/bao-knowledge", { cache: "no-store", headers: { authorization: `Bearer ${token}` } });
      if (active) setKnowledge(response.ok ? (await response.json() as { knowledge: BaoKnowledge }).knowledge : null);
    })().catch(() => { if (active) setKnowledge(null); });
    return () => { active = false; };
  }, [round]);

  // Os sinais se atualizam sozinhos com a tela à vista; uma falha mantém a última leitura, nunca vira zero.
  useEffect(() => {
    let active = true;
    const read = () => void (async () => {
      const token = await auth.currentUser?.getIdToken();
      const response = await fetch("/api/admin/bao-signals", { cache: "no-store", headers: { authorization: `Bearer ${token}` } });
      const next = response.ok ? await response.json() as BaoSignalSummary : null;
      if (active) setSignals((current) => next ?? current ?? null);
    })().catch(() => { if (active) setSignals((current) => current ?? null); });
    const visible = () => { if (document.visibilityState === "visible") read(); };
    read();
    const timer = window.setInterval(visible, SIGNAL_REFRESH_MS);
    document.addEventListener("visibilitychange", visible);
    return () => { active = false; window.clearInterval(timer); document.removeEventListener("visibilitychange", visible); };
  }, [round]);

  const catalog = catalogReady ? summarizeCatalogCompleteness(products) : null;
  const hoursPublished = shop.confirmed === true ? shop.publicFactsConfirmed === true : null;
  const gaps = baoGaps({
    profile, hoursPublished, catalog, pausedInCombos: catalogReady ? combosWithPausedItem(products) : null, offers: catalogReady ? comboOfferProblems(products) : null,
    channelsWithoutLink: noLink, brokenLinks: catalogReady && links ? linksWithoutOffer(links, products) : null,
    payments: payments ? { brands: activeFacts(payments, "brand").length, vouchers: activeFacts(payments, "voucher").length, cardOff: payments.disabledMethods.includes("cartao"), acceptedCards: [...activeFacts(payments, "brand"), ...activeFacts(payments, "voucher")].filter((fact) => fact.status === "accepted").length } : null,
  });
  const items = baoLearningItems({ gaps, signals, products: catalogReady ? products : null, payments, hoursPublished, knowledge: knowledge ?? EMPTY_BAO_KNOWLEDGE, ignored: signals?.ignored ?? [] });
  const sources = { hoursPublished, profileGaps: profile ? profile.length : null, payments, catalog };
  const coverage = baoCoverage(sources), checks = baoCoverageChecks(sources);
  const complete = catalogReady && hoursPublished !== null && Boolean(payments) && profile !== null;
  return { items, gaps, catalog, checks, coverage, complete, signals, knowledge, products: catalogReady ? products : null, refresh };
}
