"use client";

import { AdminChoiceSelect } from "@/components/admin/ui/AdminChoiceSelect";
import { DflNotice } from "@/components/ui/DflNotice";
import { noticeTone } from "@/lib/noticeTone";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Copy, ExternalLink, Link2, PauseCircle, PlayCircle, Plus, Save, Share2, Trash2 } from "lucide-react";
import { auth } from "@/lib/firebase";
import { useCatalog } from "@/hooks/useCatalog";
import {
  COMMERCIAL_LINK_CODE, MAX_COMMERCIAL_LINKS, commercialLinkState, commercialLinkHealth, dayToEndISO, dayToStartISO,
  endISOToDay, slugifyLinkCode, startISOToDay, sevenDaysLabel, type CommercialLink, type CommercialLinkResultFull as CommercialLinkResult,
} from "@/lib/commercialLinks";
import { SITE_ORIGIN } from "@/lib/publicSiteIdentity";
import { AdminDateField } from "@/components/admin/ui/AdminDateField";
import styles from "./CommercialLinksAdmin.module.css";

const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const fullUrl = (code: string) => `${SITE_ORIGIN}/p/${code}`;

export function CommercialLinksAdmin() {
  const { products, loading: catalogLoading } = useCatalog();
  const [items, setItems] = useState<CommercialLink[]>([]);
  const [revision, setRevision] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [openCode, setOpenCode] = useState("");
  const [results, setResults] = useState<Record<string, CommercialLinkResult>>({});
  const [resultsFailed, setResultsFailed] = useState(false);

  const token = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) throw new Error("login");
    return user.getIdToken();
  }, []);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/commercial-links", { headers: { Authorization: `Bearer ${await token()}` }, cache: "no-store" });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error("read");
      setItems(data.items); setRevision(data.revision); setDirty(false); setLoaded(true); setNotice("");
    } catch { setNotice("Não consegui carregar os links agora. Nada foi alterado. Tente novamente em instantes."); }
  }, [token]);
  useEffect(() => { void load(); }, [load]);
  const loadedCodes = useMemo(() => items.map((l) => l.code).join(","), [loaded]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!loaded || !loadedCodes) return;
    (async () => {
      try {
        const response = await fetch(`/api/admin/commercial-links/results?codes=${encodeURIComponent(loadedCodes)}`, { headers: { Authorization: `Bearer ${await token()}` }, cache: "no-store" });
        const data = await response.json();
        if (!response.ok || !data.ok) throw new Error("results");
        setResults(Object.fromEntries((data.results as CommercialLinkResult[]).map((r) => [r.code, r]))); setResultsFailed(false);
      } catch { setResultsFailed(true); }
    })();
  }, [loaded, loadedCodes, token]);

  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const sortedProducts = useMemo(() => [...products].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")), [products]);
  const patch = (code: string, change: Partial<CommercialLink>) => { setItems((list) => list.map((l) => l.code === code ? { ...l, ...change } : l)); setDirty(true); };

  const add = () => {
    if (items.length >= MAX_COMMERCIAL_LINKS) return;
    let code = "novo-link", n = 2;
    while (items.some((l) => l.code === code)) code = `novo-link-${n++}`;
    setItems((list) => [...list, { code, productId: sortedProducts[0]?.id || "", label: "Nova oferta", status: "paused", afterEnd: "offers" }]);
    setOpenCode(code); setDirty(true);
  };
  const rename = (oldCode: string, value: string) => {
    const code = slugifyLinkCode(value);
    setItems((list) => list.map((l) => l.code === oldCode ? { ...l, code } : l)); setOpenCode(code); setDirty(true);
  };
  const remove = (code: string) => { setItems((list) => list.filter((l) => l.code !== code)); setDirty(true); setOpenCode(""); };

  const problems = useMemo(() => {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const l of items) {
      if (!COMMERCIAL_LINK_CODE.test(l.code)) out.push(`O endereço "${l.code || "(vazio)"}" precisa ter de 2 a 32 letras, números ou hífen.`);
      if (seen.has(l.code)) out.push(`O endereço "${l.code}" está repetido.`);
      seen.add(l.code);
      if (!catalogLoading && (!l.productId || !productById.has(l.productId))) out.push(`"${l.label}": escolha um produto do cardápio.`);
      if (l.startsAt && l.endsAt && Date.parse(l.endsAt) <= Date.parse(l.startsAt)) out.push(`"${l.label}": a data final precisa ser depois da inicial.`);
    }
    return out;
  }, [items, productById, catalogLoading]);

  const save = async () => {
    if (problems.length || busy) return;
    setBusy(true); setNotice("");
    try {
      const response = await fetch("/api/admin/commercial-links", { method: "POST", headers: { Authorization: `Bearer ${await token()}`, "Content-Type": "application/json" }, body: JSON.stringify({ items, expectedRevision: revision }) });
      const data = await response.json().catch(() => ({}));
      if (response.status === 409) { setNotice("Outra pessoa alterou os links enquanto você editava. Recarreguei a lista; refaça sua alteração."); await load(); return; }
      if (!response.ok || !data.ok) throw new Error("save");
      setItems(data.items); setRevision(data.revision); setDirty(false);
      setNotice(data.cacheInvalidated === false ? "Salvo. Pode levar até 1 minuto para valer no site." : "Salvo. Já vale no site.");
    } catch { setNotice("Não consegui salvar. Nada foi alterado. Tente novamente."); }
    finally { setBusy(false); }
  };

  const copy = async (code: string) => {
    try { await navigator.clipboard.writeText(fullUrl(code)); setNotice("Link copiado."); }
    catch { setNotice(`Copie manualmente: ${fullUrl(code)}`); }
  };
  const share = async (l: CommercialLink) => {
    if (typeof navigator.share !== "function") return copy(l.code);
    try { await navigator.share({ title: l.label, url: fullUrl(l.code) }); } catch { /* cancelado */ }
  };

  return <section className={styles.root} aria-label="Links personalizados de campanha">
    <header className={styles.head}>
      <div><span>Links personalizados</span><h3>Links privados para anúncios</h3>
        <p>Cada link leva direto a uma oferta. Eles <b>não aparecem no site</b>: só quem recebe o endereço entra. Preço e o que vem no combo vêm sempre do cardápio.</p></div>
      <button type="button" onClick={add} disabled={!loaded || busy || items.length >= MAX_COMMERCIAL_LINKS}><Plus size={16} aria-hidden="true" /> Novo link</button>
    </header>
    {!loaded && !notice && <p className={styles.muted}>Carregando links...</p>}
    <ul className={styles.list}>
      {items.map((l) => {
        const product = productById.get(l.productId);
        const { state, label: stateLabel } = catalogLoading ? { state: commercialLinkState(l), label: "Conferindo" } : commercialLinkHealth(l, product);
        const open = openCode === l.code;
        return <li key={l.code} className={styles.card} data-state={state}>
          <button type="button" className={styles.cardTop} aria-expanded={open} onClick={() => setOpenCode(open ? "" : l.code)}>
            <span><strong>{l.label}</strong><small>/p/{l.code}{product ? ` · ${product.name} · ${money(product.price)}` : " · produto não encontrado"}</small></span>
            <em className={styles.chip} data-state={state}>{stateLabel}</em>
          </button>
          {open && <div className={styles.body}>
            <label>Nome da oferta (aparece na faixa)<input value={l.label} maxLength={80} onChange={(e) => patch(l.code, { label: e.target.value })} /></label>
            <label>Endereço do link<span className={styles.prefix}>/p/<input value={l.code} maxLength={32} onChange={(e) => rename(l.code, e.target.value)} aria-label="Endereço do link" /></span></label>
            <AdminChoiceSelect label="Produto do cardápio" searchable value={l.productId} onChange={(productId) => patch(l.code, { productId })}
              options={[...(!product ? [{ value: l.productId, label: "Produto não encontrado" }] : []), ...sortedProducts.map((p) => ({ value: p.id, label: `${p.name} — ${money(p.price)}` }))]} />
            <div className={styles.results} aria-label="Resultados deste link">
              <strong>Resultados deste link</strong>
              {resultsFailed ? <small>Não consegui carregar os resultados agora.</small> : results[l.code] ? <dl>
                <div><dt>Visitas ao link</dt><dd>{results[l.code].views}</dd></div>
                {results[l.code].views7 && <div><dt>{sevenDaysLabel(results[l.code].views7!)}</dt><dd>{results[l.code].views7!.total}</dd></div>}
                <div><dt>Conversas iniciadas no WhatsApp</dt><dd>{results[l.code].whatsapp}</dd></div>
                <div><dt>Pedidos feitos</dt><dd>{results[l.code].orders}</dd></div>
                <div><dt>Pedidos concluídos</dt><dd>{results[l.code].completed}</dd></div>
                <div><dt>Vendas concluídas</dt><dd>{money(results[l.code].revenue)}</dd></div>
                <div><dt>Ticket médio</dt><dd>{results[l.code].completed ? money(results[l.code].avgTicket) : "—"}</dd></div>
              </dl> : <small>Carregando...</small>}
              <small>Contam só pedidos feitos neste site por quem abriu o link (nos últimos 7 dias antes de pedir). Pedidos cancelados ficam de fora e o valor só soma pedidos concluídos. Visitas e conversas no WhatsApp são aproximadas (cada aparelho conta uma vez a cada 30 minutos) e não são vendas.</small>
            </div>
            <div className={styles.dates}>
              <label>Começa em<AdminDateField label="Começa em" value={startISOToDay(l.startsAt)} onChange={(v) => patch(l.code, { startsAt: dayToStartISO(v) })} /></label>
              <label>Vale até (dia inteiro)<AdminDateField label="Vale até" value={endISOToDay(l.endsAt)} onChange={(v) => patch(l.code, { endsAt: dayToEndISO(v) })} /></label>
            </div>
            <small className={styles.muted}>Sem datas, o link vale sempre. Depois de encerrado, o cliente vê um aviso claro e um botão para o cardápio normal.</small>
            <div className={styles.actions}>
              <button type="button" onClick={() => copy(l.code)}><Copy size={16} aria-hidden="true" /> Copiar link</button>
              <button type="button" onClick={() => share(l)}><Share2 size={16} aria-hidden="true" /> Compartilhar</button>
              <a href={fullUrl(l.code)} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} aria-hidden="true" /> Ver como cliente</a>
              <button type="button" onClick={() => patch(l.code, { status: l.status === "paused" ? "active" : "paused" })}>
                {l.status === "paused" ? <><PlayCircle size={16} aria-hidden="true" /> Reativar</> : <><PauseCircle size={16} aria-hidden="true" /> Pausar</>}</button>
              <button type="button" className={styles.danger} onClick={() => remove(l.code)}><Trash2 size={16} aria-hidden="true" /> Excluir</button>
            </div>
            {dirty && <small className={styles.muted}>Para ver como cliente com as mudanças, salve primeiro.</small>}
          </div>}
        </li>;
      })}
    </ul>
    {loaded && items.length === 0 && <p className={styles.muted}><Link2 size={14} aria-hidden="true" /> Nenhum link. Toque em “Novo link”.</p>}
    {problems.length > 0 && <ul className={styles.problems} role="alert">{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
    {notice && <DflNotice surface="dark" tone={noticeTone(notice)}>{notice}</DflNotice>}
    <div className={styles.saveBar}><span>{dirty ? "Alterações não salvas" : "Tudo salvo"}</span>
      <button type="button" onClick={save} disabled={!dirty || busy || problems.length > 0}><Save size={16} aria-hidden="true" /> {busy ? "Salvando..." : "Salvar links"}</button></div>
  </section>;
}
