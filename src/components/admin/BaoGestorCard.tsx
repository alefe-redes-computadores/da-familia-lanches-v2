"use client";

import { useState } from "react";
import { ArrowLeft, BrainCircuit, ChevronRight, CreditCard, Ellipsis, ListFilter, Search, Store, TrendingUp, UtensilsCrossed, WholeWord } from "lucide-react";
import { doc, getDocFromServer, serverTimestamp, setDoc } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { haptic } from "@/lib/haptics";
import { recordChange } from "@/lib/changeHistoryClient";
import { baoDemand, baoManagerFinding, baoPairs, type BaoDemandOrder, type BaoGap } from "@/lib/baoGestor";
import { BAO_KNOWLEDGE_DOC, answerNeedsOfficialRecord, normalizeBaoKnowledge, plainTerm, type BaoCategory, type BaoItem, type BaoItemStatus, type BaoKnowledge } from "@/lib/baoKnowledge";
import { rankCatalogProducts } from "@/lib/catalogSearch";
import { AdminPills, AdminSection } from "@/components/admin/ui/AdminSection";
import { AdminSwitch } from "@/components/admin/ui/AdminSwitch";
import { BaoNote } from "@/components/ui/BaoNote";
import { ChangeHistory } from "./ChangeHistory";
import { useBaoInsights } from "./useBaoInsights";
import styles from "./BaoGestorCard.module.css";

const CATEGORIES = [
  { key: "cardapio", title: "Cardápio e ingredientes", detail: "Ingredientes, retiradas e personalizações", Icon: UtensilsCrossed },
  { key: "pagamentos", title: "Pagamentos", detail: "Bandeiras, vales e condições", Icon: CreditCard },
  { key: "loja", title: "Informações da loja", detail: "Horários, endereço e atendimento", Icon: Store },
  { key: "demanda", title: "Demandas não atendidas", detail: "O que os clientes procuram e não conseguem", Icon: TrendingUp },
] as const;
const STATUS: ReadonlyArray<readonly [BaoItemStatus, string]> = [["pendente", "Pendentes"], ["respondido", "Respondidas"], ["ignorado", "Ignoradas"]];
const STATUS_LABEL: Record<BaoItemStatus, string> = { pendente: "Pendente", respondido: "Respondido", ignorado: "Ignorado" };

export function BaoGestorCard({ pedidos, ready, historyHasMore, onGo }: { pedidos: readonly BaoDemandOrder[]; ready: boolean; historyHasMore: boolean; onGo: (tab: BaoGap["tab"]) => void }) {
  const { items, gaps, coverage, complete, signals, knowledge, products, refresh } = useBaoInsights();
  const [view, setView] = useState<BaoCategory | "ensinado" | null>(null);
  const [status, setStatus] = useState<BaoItemStatus>("pendente");
  const [filtering, setFiltering] = useState(false);
  const [menu, setMenu] = useState<"fechado" | "aberto" | "contagem">("fechado");
  const [query, setQuery] = useState("");
  const [teaching, setTeaching] = useState<{ id: string; kind: "alias" | "answer"; value: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const demand = baoDemand(ready ? pedidos : []);
  const pairs = baoPairs(ready ? pedidos : []);
  const finding = baoManagerFinding(gaps, demand, signals);
  const pending = (category: BaoCategory) => items.filter((item) => item.category === category && item.status === "pendente").length;
  const taught = (knowledge?.aliases.length ?? 0) + (knowledge?.answers.length ?? 0);
  const open = (next: BaoCategory | "ensinado" | null) => { setView(next); setStatus("pendente"); setFiltering(false); setQuery(""); setTeaching(null); setMessage(""); };

  /** Relê o cadastro antes de gravar: nada ensinado em outra aba se perde. */
  const change = async (edit: (current: BaoKnowledge) => BaoKnowledge, done: string) => {
    if (busy) return;
    setBusy(true); setMessage("");
    try {
      const ref = doc(db, "settings", BAO_KNOWLEDGE_DOC);
      const previous = await getDocFromServer(ref).then((snap) => snap.data() ?? null);
      await setDoc(ref, { schemaVersion: 1, ...normalizeBaoKnowledge(edit(normalizeBaoKnowledge(previous))), updatedAt: serverTimestamp() });
      recordChange("baoKnowledge", previous);
      setTeaching(null); setMessage(done); haptic("success"); refresh();
    } catch (error) { console.error(error); setMessage("Não foi possível salvar. Nada mudou."); haptic("error"); }
    finally { setBusy(false); }
  };
  const teach = (item: BaoItem) => {
    if (!teaching || !item.term) return;
    const value = teaching.value.trim(), term = plainTerm(item.term);
    if (teaching.kind === "alias") {
      if (!products || !rankCatalogProducts([...products], value).length) { setMessage("Não achei isso no cardápio. Escreva o nome de um item ou ingrediente que existe."); return; }
      void change((current) => ({ ...current, aliases: [{ term, target: value, active: true }, ...current.aliases.filter((alias) => alias.term !== term)] }), "Pronto. A busca e o Bão já entendem esse nome.");
    } else {
      if (answerNeedsOfficialRecord(value) && answerNeedsOfficialRecord(term)) { setMessage("Esse assunto tem cadastro próprio."); return; }
      if (value) void change((current) => ({ ...current, answers: [{ term, answer: value, active: true }, ...current.answers.filter((answer) => answer.term !== term)] }), "Pronto. O Bão já responde com isso.");
    }
  };
  const setIgnored = async (term: string, action: "ignore" | "restore") => {
    if (busy) return;
    setBusy(true); setMessage("");
    try {
      const token = await auth.currentUser?.getIdToken();
      const response = await fetch("/api/admin/bao-signals", { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ action, term }) });
      if (!response.ok) throw new Error(String(response.status));
      haptic("success"); refresh();
    } catch { setMessage("Não foi possível salvar. Nada mudou."); haptic("error"); }
    finally { setBusy(false); }
  };

  const section = CATEGORIES.find((item) => item.key === view);
  const listed = items.filter((item) => item.category === view && item.status === status && (!query || plainTerm(`${item.title} ${item.problem}`).includes(plainTerm(query))));
  const total = items.filter((item) => item.category === view).length;

  return <div className={styles.manager}>
    {!view ? <>
      <header className={styles.top}>
        <span className={styles.mark} aria-hidden="true"><BrainCircuit size={24} /></span>
        <div><h3>Bão Gestor</h3><p>Conhecimento e inteligência comercial</p></div>
        <button type="button" className={styles.icon} aria-label="Opções do Bão Gestor" aria-expanded={menu !== "fechado"} onClick={() => setMenu(menu === "fechado" ? "aberto" : "fechado")}><Ellipsis size={20} aria-hidden="true" /></button>
      </header>
      {menu === "aberto" && <div className={styles.menu}>
        <button type="button" onClick={() => { setMenu("fechado"); refresh(); }}>Atualizar agora</button>
        <button type="button" onClick={() => setMenu("contagem")}>Como eu conto</button>
      </div>}
      {menu === "contagem" && <p className={styles.note}>Conto por dia o termo curto que não teve resultado, sem conta nem aparelho, e apago depois de 14 dias. Só aparece o que se repetiu. O que o cliente digita nunca vira informação da loja: quem escreve é você.</p>}
      {finding && <BaoNote headline={finding.title} tag={finding.tag}><p>{finding.text}</p></BaoNote>}

      <section className={styles.coverage} aria-label="Conhecimento da loja">
        <span>Conhecimento da loja</span>
        <div><strong>{coverage === null ? "—" : `${coverage}%`}</strong><small>{coverage === null ? "Ainda conferindo os cadastros" : "do que consigo conferir"}</small></div>
        <span className={styles.bar} role="progressbar" aria-label="Cobertura do conhecimento" aria-valuemin={0} aria-valuemax={100} aria-valuenow={coverage ?? undefined}><i style={{ width: `${coverage ?? 0}%` }} /></span>
        <p>{coverage === 100 ? "Os cadastros que eu consigo conferir estão completos." : "Complete as informações que mais fazem falta aos clientes."}</p>
      </section>

      <h4 className={styles.heading}>Oportunidades de aprendizado</h4>
      {(signals === null || !complete) && <p className={styles.note}>{signals === null ? "Não consegui ler as buscas agora. Isso não quer dizer que não houve." : "Ainda não consegui conferir tudo; a lista pode estar incompleta."}</p>}
      <ul className={styles.categories}>{CATEGORIES.map(({ key, title, detail, Icon }) => <li key={key}>
        <button type="button" data-tone={key} onClick={() => open(key)}>
          <span className={styles.badge} aria-hidden="true"><Icon size={22} /></span>
          <span className={styles.copy}><strong>{title}</strong><small>{detail}</small></span>
          <b aria-label={`${pending(key)} pendentes`}>{signals === undefined ? "…" : pending(key)}</b>
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      </li>)}
        {taught > 0 && <li><button type="button" data-tone="ensinado" onClick={() => open("ensinado")}>
          <span className={styles.badge} aria-hidden="true"><WholeWord size={22} /></span>
          <span className={styles.copy}><strong>O que você ensinou</strong><small>Outros nomes e respostas; dá para desligar</small></span>
          <b>{taught}</b><ChevronRight size={18} aria-hidden="true" />
        </button></li>}
      </ul>

      {pairs.length > 0 && <AdminSection title="Saem juntos" hint="Nos pedidos carregados. Se fizer sentido uma oferta, o preço é você que decide.">
        <ul className={styles.asks}>{pairs.map((pair) => <li key={pair.names.join()}><span>{pair.names.join(" + ")}</span><b>{pair.orders} pedidos</b></li>)}</ul>
      </AdminSection>}
      <AdminSection title="O que os clientes têm pedido"
        hint={!ready ? "Pedidos ainda não confirmados." : `Recados repetidos em ${demand.considered === 1 ? "1 pedido carregado" : `${demand.considered} pedidos carregados`}${historyHasMore ? " (há mais no histórico)" : ""}.`}>
        {ready && (demand.asks.length > 0
          ? <ul className={styles.asks}>{demand.asks.map((ask) => <li key={ask.text}><span>{ask.text}</span><b>{ask.orders} pedidos</b></li>)}</ul>
          : <p className={styles.note}>Nenhum recado se repetiu nesses pedidos.</p>)}
      </AdminSection>
    </> : <>
      <header className={styles.detailTop}>
        <button type="button" className={styles.icon} aria-label="Voltar para o Bão Gestor" onClick={() => open(null)}><ArrowLeft size={20} aria-hidden="true" /></button>
        <h3>{section?.title ?? "O que você ensinou"}</h3>
        {section && <button type="button" className={styles.icon} aria-label="Filtrar por situação" aria-pressed={filtering} onClick={() => setFiltering(!filtering)}><ListFilter size={20} aria-hidden="true" /></button>}
      </header>
      {message && <p className={styles.note} role="status">{message}</p>}
      {section ? <>
        {(filtering || status !== "pendente") && <AdminPills label="Situação" options={STATUS} value={status} onChange={setStatus} />}
        {total > 6 && <label className={styles.search}><Search size={18} aria-hidden="true" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar nesta lista" aria-label="Buscar nesta lista" /></label>}
        {!listed.length && <p className={styles.note}>{status === "pendente" ? "Nada pendente aqui." : "Nada nesta situação."}</p>}
        {listed.map((item) => <article key={item.id} className={styles.card}>
          <div className={styles.cardHead}><span>{item.subject}</span><em data-status={item.status}>{STATUS_LABEL[item.status]}</em></div>
          <h4>{item.title}</h4>
          <p>{item.occurrences}</p>
          <hr />
          <p>{item.problem}</p>
          <strong className={styles.need}>{item.need}</strong>
          {teaching?.id === item.id ? <form className={styles.form} onSubmit={(event) => { event.preventDefault(); teach(item); }}>
            <label>{teaching.kind === "alias" ? `“${item.term}” é o mesmo que` : "Resposta que o Bão vai dar"}
              {teaching.kind === "alias"
                ? <input autoFocus list="bao-nomes" value={teaching.value} maxLength={60} onChange={(event) => setTeaching({ ...teaching, value: event.target.value })} placeholder="Nome no cardápio" />
                : <textarea autoFocus rows={3} value={teaching.value} maxLength={240} onChange={(event) => setTeaching({ ...teaching, value: event.target.value })} />}
            </label>
            <datalist id="bao-nomes">{products?.map((product) => <option key={product.id} value={product.name} />)}</datalist>
            <div className={styles.actions}><button type="submit" className={styles.primary} disabled={busy || !teaching.value.trim()}>Ensinar o Bão</button><button type="button" onClick={() => { setTeaching(null); setMessage(""); }}>Cancelar</button></div>
          </form> : <div className={styles.actions}>
            {item.status === "pendente" && item.tab && <button type="button" className={styles.primary} onClick={() => onGo(item.tab!)}>Resolver no cadastro</button>}
            {item.status === "pendente" && item.teach.map((kind) => <button type="button" key={kind} onClick={() => setTeaching({ id: item.id, kind, value: "" })}>{kind === "alias" ? "É outro nome" : "Escrever resposta"}</button>)}
            {item.term && item.status !== "respondido" && <button type="button" className={styles.quiet} disabled={busy} onClick={() => void setIgnored(item.term!, item.status === "ignorado" ? "restore" : "ignore")}>{item.status === "ignorado" ? "Voltar a acompanhar" : "Ignorar"}</button>}
          </div>}
        </article>)}
      </> : <>
        {knowledge?.aliases.map((alias) => <AdminSwitch key={`a:${alias.term}`} label={`“${alias.term}” é ${alias.target}`} detail={alias.active ? "A busca e o Bão entendem" : "Desligado"} checked={alias.active} disabled={busy}
          onChange={(active) => void change((current) => ({ ...current, aliases: current.aliases.map((entry) => entry.term === alias.term ? { ...entry, active } : entry) }), active ? "Ligado." : "Desligado. O Bão deixou de usar.")} />)}
        {knowledge?.answers.map((answer) => <AdminSwitch key={`r:${answer.term}`} label={`Sobre “${answer.term}”`} detail={answer.answer} checked={answer.active} disabled={busy}
          onChange={(active) => void change((current) => ({ ...current, answers: current.answers.map((entry) => entry.term === answer.term ? { ...entry, active } : entry) }), active ? "Ligado." : "Desligado. O Bão deixou de responder.")} />)}
        <ChangeHistory target="baoKnowledge" onReverted={refresh} />
      </>}
    </>}
  </div>;
}
