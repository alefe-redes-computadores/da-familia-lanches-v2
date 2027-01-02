"use client";
import { useEffect, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { Copy } from "lucide-react";
import { auth, db } from "@/lib/firebase";
import type { OfficialChannel } from "@/lib/officialChannels";
import { hasPublishedStoreAuthority, normalizeStoreSettings } from "@/lib/storeSchedule";
import { buildChannelReplies, weeklyHoursSentence } from "@/lib/channelReplies";
import { channelCode, ENTRY_ORIGINS, entryCode, entryPath, type EntryOrigin } from "@/lib/channelRoutes";
import { originInsight, type OriginResult } from "@/lib/welcomeCampaign";
import { currentWelcomeCoupon, welcomeCouponSentence, WELCOME_COUPON_CODE } from "@/lib/welcomeCoupon";
import { SITE_ORIGIN } from "@/lib/publicSiteIdentity";
import type { CommercialLinkResultFull } from "@/lib/commercialLinks";
import { sevenDaysLabel } from "@/lib/commercialLinks";
import styles from "./OfficialChannelsAdmin.module.css";
import { BaoNote } from "@/components/ui/BaoNote";

const ORIGIN_LABEL: Record<EntryOrigin, string> = { instagram: "Instagram", whatsapp: "WhatsApp", direto: "Link direto" };
const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

// Medido pelos links próprios, desde o início. Acesso não é venda; pedido dentro de aplicativo não chega aqui.
export function ChannelPerformanceAdmin({ channels }: { channels: OfficialChannel[] }) {
  const [results, setResults] = useState<CommercialLinkResultFull[] | null>(null);
  const [failed, setFailed] = useState(false);
  const platforms = channels.filter((c) => c.url);
  const codes = [...ENTRY_ORIGINS.map(entryCode), ...platforms.map((c) => channelCode(c.id))].join(",");
  const load = async () => {
    setFailed(false);
    try {
      const token = await auth.currentUser?.getIdToken();
      const response = await fetch(`/api/admin/commercial-links/results?codes=${encodeURIComponent(codes)}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error("results");
      setResults(data.results);
    } catch { setFailed(true); }
  };
  const byCode = (code: string) => results?.find((item) => item.code === code);
  const origins: OriginResult[] = ENTRY_ORIGINS.map((origin) => {
    const r = byCode(entryCode(origin));
    return { origin, label: ORIGIN_LABEL[origin], views: r?.views ?? 0, orders: r?.orders ?? 0, completed: r?.completed ?? 0, revenue: r?.revenue ?? 0 };
  });
  const total = origins.reduce((sum, o) => ({ views: sum.views + o.views, completed: sum.completed + o.completed, revenue: sum.revenue + o.revenue }), { views: 0, completed: 0, revenue: 0 });
  // Semana de todos os acessos de entrada; o rótulo diz desde quando há contagem diária.
  const weeks = ENTRY_ORIGINS.map((origin) => byCode(entryCode(origin))?.views7).filter((w) => w !== null && w !== undefined);
  const week = weeks.length ? { total: weeks.reduce((sum, w) => sum + w.total, 0), since: weeks.map((w) => w.since).every(Boolean) ? weeks.map((w) => w.since!).sort()[0] : null } : null;
  const most = Math.max(1, ...origins.map((o) => o.orders));
  const insight = originInsight(origins);
  const exits = platforms.map((c) => ({ label: c.label, clicks: byCode(channelCode(c.id))?.views ?? 0 })).filter((e) => e.clicks > 0);
  return (
    <details className={styles.disclosure} onToggle={(e) => { if ((e.currentTarget as HTMLDetailsElement).open && !results) void load(); }}>
      <summary>Resultados dos seus links</summary>
      {failed ? <p>Não consegui carregar agora. <button type="button" className={styles.copy} onClick={() => void load()}>Tentar de novo</button></p>
        : !results ? <p>Carregando…</p> : <>
          <p data-scope="links">Só o que veio dos links de entrada, desde o início. Não é o total da loja.</p>
          <dl className={styles.metrics}>
            <div><dt>Acessos</dt><dd>{total.views}</dd></div>
            {week && <div><dt>{sevenDaysLabel(week)}</dt><dd>{week.total}</dd></div>}
            <div><dt>Pedidos concluídos</dt><dd>{total.completed}</dd></div>
            <div><dt>Vendas concluídas</dt><dd>{money(total.revenue)}</dd></div>
            <div><dt>Ticket médio</dt><dd>{total.completed ? money(total.revenue / total.completed) : "—"}</dd></div>
          </dl>
          {origins.map((o) => <div key={o.origin} className={styles.bar} data-origin={o.origin}>
            <span><b>{o.label}</b><small>{o.views} acessos · {o.orders} {o.orders === 1 ? "pedido" : "pedidos"}</small></span>
            <i style={{ width: `${Math.round((o.orders / most) * 100)}%` }} />
          </div>)}
          {insight && <BaoNote><p>{insight}</p></BaoNote>}
          {exits.length > 0 && <p>Cliques para fora: {exits.map((e) => `${e.label} ${e.clicks}`).join(" · ")}</p>}
          <small>Conta desde o início, sem o filtro de período acima, e só quem entrou por um destes links. Acessos são aproximados; pedidos feitos dentro dos aplicativos não aparecem aqui.</small>
        </>}
    </details>
  );
}

// Respostas prontas: somente copiar. Nenhuma automação externa, nenhum envio.
export function ChannelRepliesAdmin({ channels }: { channels: OfficialChannel[] }) {
  const [store, setStore] = useState<{ hours: string; pickupOnly: boolean }>({ hours: "", pickupOnly: false });
  const [coupon, setCoupon] = useState<{ sentence: string; stacks: boolean }>({ sentence: "", stacks: false });
  const [message, setMessage] = useState("");
  useEffect(() => {
    void getDoc(doc(db, "settings", "store")).then((snap) => {
      if (!snap.exists() || !hasPublishedStoreAuthority(snap.data())) return;
      const settings = normalizeStoreSettings(snap.data());
      setStore({ hours: weeklyHoursSentence(settings), pickupOnly: settings.mode === "platforms_pickup_only" });
    }).catch(() => undefined);
    void getDoc(doc(db, "Cupons", WELCOME_COUPON_CODE)).then((snap) => {
      const rules = currentWelcomeCoupon(snap.exists() ? snap.data() : null);
      if (rules) setCoupon({ sentence: welcomeCouponSentence(rules), stacks: rules.stackWithPromotions });
    }).catch(() => undefined);
  }, []);

  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); setMessage("Copiado."); }
    catch { setMessage("Não consegui copiar. Selecione o texto e copie."); }
  };
  const replies = buildChannelReplies({ origin: SITE_ORIGIN, channels, hours: store.hours, pickupOnly: store.pickupOnly, coupon: coupon.sentence });

  return (
    <details className={styles.disclosure}>
      <summary>Respostas prontas para Instagram e WhatsApp</summary>
      {coupon.stacks && <p>Atenção: o cupom {WELCOME_COUPON_CODE} está somando com itens em promoção. Se não deve somar, ajuste em Cupons.</p>}
      {replies.map((r) => <div key={r.id} className={styles.reply}>
        <div className={styles.top}><div><b>{r.title}</b><small>{r.where}</small></div><button type="button" className={styles.copy} onClick={() => void copy(r.text)}><Copy size={16} aria-hidden="true" /> Copiar</button></div>
        <p>{r.text}</p>
      </div>)}
      {message && <div className={styles.feedback} role="status">{message}</div>}
    </details>
  );
}
