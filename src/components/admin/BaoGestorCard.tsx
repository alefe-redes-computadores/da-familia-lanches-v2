"use client";

import { baoEvidence } from "@/lib/baoGestor";
import { servings } from "@/lib/dflAssistRecommendations";
import { useEffect, useState } from "react";
import { ArrowLeft, BookOpen, BrainCircuit, Check, ChevronRight, CreditCard, Ellipsis, ListFilter, Pencil, Search, ShieldCheck, ShoppingBag, Store, UtensilsCrossed, WholeWord } from "lucide-react";
import { auth } from "@/lib/firebase";
import { haptic } from "@/lib/haptics";
import { recordChange } from "@/lib/changeHistoryClient";
import { baoDemand, baoManagerFinding, baoPairs, type BaoDemandOrder, type BaoGap } from "@/lib/baoGestor";
import { answerNeedsOfficialRecord, answerStatesOfficialFact, plainTerm, type BaoCategory, type BaoItem, type BaoItemStatus, type BaoKnowledge } from "@/lib/baoKnowledge";
import { rankCatalogProducts } from "@/lib/catalogSearch";
import { AdminPills, AdminSection } from "@/components/admin/ui/AdminSection";
import { BaoOpportunity } from "./BaoOpportunity";
import { ChangeHistory } from "./ChangeHistory";
import { useBaoInsights } from "./useBaoInsights";
import styles from "./BaoGestorCard.module.css";

const CATEGORIES = [
  { key: "cardapio", title: "Cardápio e ingredientes", detail: "Ingredientes, retiradas e personalizações", Icon: UtensilsCrossed },
  { key: "pagamentos", title: "Pagamentos", detail: "Bandeiras, vales e condições", Icon: CreditCard },
  { key: "loja", title: "Informações da loja", detail: "Horários, endereço e atendimento", Icon: Store },
  { key: "demanda", title: "Demandas não atendidas", detail: "O que os clientes procuram e não acham", Icon: Search },
  { key: "compra", title: "Dificuldades na compra", detail: "Pedidos que travaram no fechamento", Icon: ShoppingBag },
] as const;
const STATUS: ReadonlyArray<readonly [BaoItemStatus, string]> = [["pendente", "Pendentes"], ["respondido", "Respondidas"], ["ignorado", "Ignoradas"]];
const STATUS_LABEL: Record<BaoItemStatus, string> = { pendente: "Pendente", respondido: "Respondido", ignorado: "Ignorado" };

export function BaoGestorCard({ pedidos, ready, historyHasMore, onGo }: { pedidos: readonly BaoDemandOrder[]; ready: boolean; historyHasMore: boolean; onGo: (tab: BaoGap["tab"]) => void }) {
  const { items, gaps, checks, coverage, complete, signals, knowledge, products, refresh } = useBaoInsights();
  const [view, setView] = useState<BaoCategory | "ensinado" | "cobertura" | null>(null);
  const [source, setSource] = useState<"todas" | "busca" | "pergunta">("todas");
  const [status, setStatus] = useState<BaoItemStatus>("pendente");
  const [filtering, setFiltering] = useState(false);
  const [menu, setMenu] = useState<"fechado" | "aberto" | "contagem">("fechado");
  const [query, setQuery] = useState("");
  const [teaching, setTeaching] = useState<{ id: string; kind: "alias" | "answer"; value: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const comboSizes = products ? (() => { const byId = new Map(products.map((product) => [product.id, product]));
    return products.filter((product) => product.disponivel !== false && /combo/i.test(`${product.category} ${product.name}`)).flatMap((product) => { const size = servings(product, byId); return size ? [size] : []; }); })() : null;
  const evidence = baoEvidence(signals, comboSizes);
  const demand = baoDemand(ready ? pedidos : []);
  const pairs = baoPairs(ready ? pedidos : []);
  const finding = baoManagerFinding(gaps, demand, signals);
  const pending = (category: BaoCategory) => items.filter((item) => item.category === category && item.status === "pendente").length;
  const taught = (knowledge?.aliases.length ?? 0) + (knowledge?.answers.length ?? 0);
  const open = (next: BaoCategory | "ensinado" | "cobertura" | null) => { setView(next); setSource("todas"); setStatus("pendente"); setFiltering(false); setQuery(""); setTeaching(null); setMessage(""); };

  // Guarda a leitura do dia; a evolução mostrada depois é sempre a diferença entre leituras reais.
  useEffect(() => {
    if (coverage === null) return;
    void auth.currentUser?.getIdToken().then((token) => fetch("/api/admin/bao-signals", { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ action: "coverage", value: coverage }) })).catch(() => undefined);
  }, [coverage]);
  const gained = coverage !== null && typeof signals?.coverageMonthStart === "number" ? coverage - signals.coverageMonthStart : 0;
  const today = () => new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);

  /** Relê o cadastro antes de gravar: nada ensinado em outra aba se perde. */
  const change = async (edit: (current: BaoKnowledge) => BaoKnowledge, done: string) => {
    if (busy) return;
    setBusy(true); setMessage("");
    try {
      const authorization = `Bearer ${await auth.currentUser?.getIdToken()}`;
      const read = await fetch("/api/admin/bao-knowledge", { cache: "no-store", headers: { authorization } });
      if (!read.ok) throw new Error(String(read.status));
      const previous = (await read.json() as { knowledge: BaoKnowledge }).knowledge;
      const saved = await fetch("/api/admin/bao-knowledge", { method: "PUT", headers: { authorization, "content-type": "application/json" }, body: JSON.stringify({ knowledge: edit(previous) }) });
      if (saved.status === 422) { setMessage("Não guardei: isso parece telefone, e-mail, CEP ou documento. Contatos e endereço ficam nos cadastros próprios."); haptic("error"); return; }
      if (!saved.ok) throw new Error(String(saved.status));
      recordChange("baoKnowledge", { schemaVersion: 1, ...previous });
      setTeaching(null); setMessage(done); haptic("success"); refresh();
    } catch (error) { console.error(error); setMessage("Não foi possível salvar. Nada mudou."); haptic("error"); }
    finally { setBusy(false); }
  };
  const teach = (item: BaoItem) => {
    if (!teaching || !item.term) return;
    const value = teaching.value.trim(), term = plainTerm(item.term);
    if (teaching.kind === "alias") {
      if (!products || !rankCatalogProducts([...products], value).length) { setMessage("Não achei isso no cardápio. Escreva o nome de um item ou ingrediente que existe."); return; }
      void change((current) => ({ ...current, aliases: [{ term, target: value, active: true, origin: "demanda", at: today() }, ...current.aliases.filter((alias) => alias.term !== term)] }), "Pronto. A busca e o Bão já entendem esse nome.");
    } else {
      if (answerNeedsOfficialRecord(term) || answerStatesOfficialFact(value)) { setMessage("Preço, pagamento, horário, entrega e disponibilidade vêm do cadastro. Ajuste lá e eu já respondo certo."); return; }
      if (value) void change((current) => ({ ...current, answers: [{ term, answer: value, active: true, origin: "demanda", at: today() }, ...current.answers.filter((answer) => answer.term !== term)] }), "Pronto. O Bão já responde com isso.");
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
  const demanding = view === "demanda";
  const inSection = items.filter((item) => item.category === view);
  const listed = inSection.filter((item) => item.status === status && (source === "todas" || item.source === source) && (!query || plainTerm(`${item.title} ${item.problem}`).includes(plainTerm(query))));
  const pendingAll = items.filter((item) => item.status === "pendente");
  // Prioridade: o que mais se repetiu entre clientes; sem procura repetida, a primeira falta do cadastro.
  const priority = pendingAll.find((item) => item.term) ?? null;
  const gap = !priority ? finding : null;
  const [editing, setEditing] = useState<string | null>(null);
  const saveEdit = (kind: "alias" | "answer", term: string, value: string) => {
    if (kind === "alias" && (!products || !rankCatalogProducts([...products], value).length)) { setMessage("Não achei isso no cardápio."); return; }
    setEditing(null);
    void change((current) => kind === "alias" ? { ...current, aliases: current.aliases.map((entry) => entry.term === term ? { ...entry, target: value } : entry) }
      : { ...current, answers: current.answers.map((entry) => entry.term === term ? { ...entry, answer: value } : entry) }, "Ensinamento atualizado.");
  };
  const lessons = [...(knowledge?.aliases ?? []).map((item) => ({ ...item, type: "alias" as const, value: item.target })), ...(knowledge?.answers ?? []).map((item) => ({ ...item, type: "answer" as const, value: item.answer }))];
  const day = (at?: string) => at ? at.split("-").reverse().join("/") : "";

  return <div className={styles.manager}>
    {!view ? <>
      <header className={styles.top}>
        <span className={styles.mark} aria-hidden="true"><BrainCircuit size={24} /></span>
        <div><h3>Bão Gestor</h3><p>Inteligência comercial</p></div>
        <button type="button" className={styles.icon} aria-label="Opções do Bão Gestor" aria-expanded={menu !== "fechado"} onClick={() => setMenu(menu === "fechado" ? "aberto" : "fechado")}><Ellipsis size={20} aria-hidden="true" /></button>
      </header>
      {menu === "aberto" && <div className={styles.menu}>
        <button type="button" onClick={() => { setMenu("fechado"); refresh(); }}>Atualizar agora</button>
        <button type="button" onClick={() => setMenu("contagem")}>Como eu conto</button>
      </div>}
      {menu === "contagem" && <p className={styles.note}>Conto por dia o termo curto que não teve resultado, sem conta nem aparelho, e apago depois de 14 dias. Só aparece o que se repetiu. O que o cliente digita nunca vira informação da loja: quem escreve é você.</p>}

      <section className={styles.coverage} aria-label="Conhecimento da loja">
        <span>Conhecimento da loja</span>
        <div><strong>{coverage === null ? "—" : `${coverage}%`}</strong><small data-gain={gained > 0 || undefined}>{coverage === null ? "Ainda conferindo os cadastros" : gained > 0 ? `+${gained} ${gained === 1 ? "ponto" : "pontos"} neste mês` : "do que consigo conferir"}</small></div>
        <span className={styles.bar} role="progressbar" aria-label="Cobertura do conhecimento" aria-valuemin={0} aria-valuemax={100} aria-valuenow={coverage ?? undefined}><i style={{ width: `${coverage ?? 0}%` }} /></span>
        <p>{coverage === null ? "Assim que eu ler os cadastros, mostro o que falta." : coverage >= 75 ? "Conheço a maior parte das informações necessárias para atender seus clientes." : "Complete as informações que mais fazem falta aos clientes."}</p>
        {checks && <button type="button" className={styles.link} onClick={() => open("cobertura")}>Entender a cobertura<ChevronRight size={18} aria-hidden="true" /></button>}
      </section>

      {(priority || gap) && <>
        <div className={styles.row}><h4 className={styles.heading}>Prioridade de hoje</h4><small>{pendingAll.length === 1 ? "1 oportunidade" : `${pendingAll.length} oportunidades`}</small></div>
        {priority ? <BaoOpportunity tag="Bão identificou" headline={`Clientes estão procurando “${priority.term}”`} text={priority.problem}
          action={priority.tab ? { label: priority.tab === "catalogo" ? "Revisar o cardápio" : "Revisar no cadastro", onClick: () => onGo(priority.tab!) } : { label: "Analisar e ensinar", onClick: () => open(priority.category) }} />
          : <BaoOpportunity tag="Bão identificou" headline={gap!.title} text={gap!.text} action={{ label: "Ver o que falta", onClick: () => open("cobertura") }} />}
      </>}

      {evidence.length > 0 && <>
        <h4 className={styles.heading}>O que os clientes mostram</h4>
        <ul className={styles.evidence}>{evidence.map((card) => <li key={card.id} data-good={card.good || undefined}>
          <small>{card.tag}</small><strong>{card.title}</strong>
          <p className={styles.figure}><b>{card.figure}</b><span>{card.figureLabel}</span></p>
          <p>{card.text}</p>
          {card.suggestion && card.tab && <button type="button" className={styles.link} onClick={() => onGo(card.tab!)}>{card.suggestion}<ChevronRight size={18} aria-hidden="true" /></button>}
        </li>)}</ul>
      </>}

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
        <li><button type="button" data-tone="ensinado" onClick={() => open("ensinado")}>
          <span className={styles.badge} aria-hidden="true"><WholeWord size={22} /></span>
          <span className={styles.copy}><strong>O que você ensinou</strong><small>Apelidos e respostas; dá para editar e desligar</small></span>
          <b>{taught}</b><ChevronRight size={18} aria-hidden="true" />
        </button></li>
      </ul>

      {pairs.length > 0 && <AdminSection title="Saem juntos" hint="Nos pedidos carregados. Se fizer sentido uma oferta, o preço é você que decide.">
        <ul className={styles.asks}>{pairs.map((pair) => <li key={pair.names.join()}><span>{pair.names.join(" + ")}</span><b>{pair.orders} pedidos</b></li>)}</ul>
      </AdminSection>}
      {signals?.quality && (() => { const q = signals.quality, total = q.answered + q.unknown + q.handoff, rated = q.helped + q.not_helped; return <AdminSection title="Qualidade das respostas" hint="Últimos 14 dias. Conto o desfecho; não guardo as conversas.">
        {total + rated === 0 ? <p className={styles.note}>Ainda não há conversas contadas.</p> : <>
          <ul className={styles.asks}><li><span>Respondidas</span><b>{q.answered}</b></li><li><span>Sem resposta</span><b>{q.unknown}</b></li><li><span>Levadas à equipe</span><b>{q.handoff}</b></li>
            <li><span>Disseram que ajudou</span><b>{rated ? `${q.helped} de ${rated}` : "ninguém avaliou"}</b></li></ul>
          {total < 10 && <p className={styles.note}>Ainda é pouco movimento para tirar conclusão.</p>}
        </>}
      </AdminSection>; })()}
      <AdminSection title="O que os clientes têm pedido"
        hint={!ready ? "Pedidos ainda não confirmados." : `Recados repetidos em ${demand.considered === 1 ? "1 pedido carregado" : `${demand.considered} pedidos carregados`}${historyHasMore ? " (há mais no histórico)" : ""}.`}>
        {ready && (demand.asks.length > 0
          ? <ul className={styles.asks}>{demand.asks.map((ask) => <li key={ask.text}><span>{ask.text}</span><b>{ask.orders} pedidos</b></li>)}</ul>
          : <p className={styles.note}>Nenhum recado se repetiu nesses pedidos.</p>)}
      </AdminSection>
    </> : <>
      <header className={styles.detailTop}>
        <button type="button" className={styles.icon} aria-label="Voltar para o Bão Gestor" onClick={() => open(null)}><ArrowLeft size={20} aria-hidden="true" /></button>
        <div><h3>{section?.title ?? (view === "cobertura" ? "Cobertura do conhecimento" : "O que você ensinou")}</h3>
          <p>{view === "demanda" ? "Descubra o que seus clientes procuram" : view === "ensinado" ? "Conhecimento aprovado pela gestão" : view === "cobertura" ? "O que eu confiro nos cadastros" : "O que falta para atender melhor"}</p></div>
        {section && <button type="button" className={styles.icon} aria-label="Filtrar por situação" aria-pressed={filtering} onClick={() => setFiltering(!filtering)}><ListFilter size={20} aria-hidden="true" /></button>}
      </header>
      {message && <p className={styles.note} role="status">{message}</p>}
      {view === "cobertura" ? <ul className={styles.checks}>{(checks ?? []).map((check) => <li key={check.label}>
        <button type="button" onClick={() => onGo(check.tab)}>
          <span><strong>{check.label}</strong><small>{check.share === 1 ? "Completo" : check.share === 0 ? "Falta preencher" : `${Math.floor(check.share * 100)}% preenchido`}</small></span>
          <span className={styles.bar} aria-hidden="true"><i style={{ width: `${check.share * 100}%` }} /></span><ChevronRight size={18} aria-hidden="true" />
        </button></li>)}</ul> : section ? <>
        {(demanding || view === "compra") && <p className={styles.note}>Últimos 14 dias</p>}
        {demanding && <>
          <div className={styles.stats}>
            <div><span>Ocorrências</span><strong>{inSection.reduce((sum, item) => sum + item.count, 0)}</strong></div>
            <div><span>Oportunidades</span><b>{inSection.filter((item) => item.status === "pendente").length}</b></div>
          </div>
          <AdminPills label="Origem" options={[["todas", "Todas"], ["busca", "Buscas"], ["pergunta", "Perguntas"]] as const} value={source} onChange={setSource} />
        </>}
        {(filtering || status !== "pendente") && <AdminPills label="Situação" options={STATUS} value={status} onChange={setStatus} />}
        {inSection.length > 6 && <label className={styles.search}><Search size={18} aria-hidden="true" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar nesta lista" aria-label="Buscar nesta lista" /></label>}
        {!listed.length && <p className={styles.note}>{status === "pendente" ? "Nada pendente aqui." : "Nada nesta situação."}</p>}
        {listed.map((item) => <article key={item.id} className={styles.card} data-tone={item.category}>
          <div className={styles.cardHead}><span>{item.kind ?? item.subject}</span><b>{item.term ? `${item.count} ${item.source === "busca" ? (item.count === 1 ? "busca" : "buscas") : item.count === 1 ? "pergunta" : "perguntas"}` : item.occurrences.split(" nos ")[0]}</b></div>
          <h4>{item.term ? `“${item.term}”` : item.title}</h4>
          <p>{item.problem}</p>
          {item.status !== "pendente" && <em data-status={item.status}>{STATUS_LABEL[item.status]}</em>}
          {teaching?.id === item.id ? <form className={styles.form} onSubmit={(event) => { event.preventDefault(); teach(item); }}>
            <label>{teaching.kind === "alias" ? `“${item.term}” é o mesmo que` : "Resposta que o Bão vai dar"}
              {teaching.kind === "alias"
                ? <input autoFocus list="bao-nomes" value={teaching.value} maxLength={60} onChange={(event) => setTeaching({ ...teaching, value: event.target.value })} placeholder="Nome no cardápio" />
                : <textarea autoFocus rows={3} value={teaching.value} maxLength={240} onChange={(event) => setTeaching({ ...teaching, value: event.target.value })} />}
            </label>
            <datalist id="bao-nomes">{products?.map((product) => <option key={product.id} value={product.name} />)}</datalist>
            <div className={styles.actions}><button type="submit" className={styles.primary} disabled={busy || !teaching.value.trim()}>Ensinar o Bão</button><button type="button" onClick={() => { setTeaching(null); setMessage(""); }}>Cancelar</button></div>
          </form> : <div className={styles.links}>
            {item.status === "pendente" && item.tab && <button type="button" onClick={() => onGo(item.tab!)}>Resolver no cadastro</button>}
            {item.status === "pendente" && item.teach.map((kind) => <button type="button" key={kind} onClick={() => setTeaching({ id: item.id, kind, value: "" })}>{kind === "alias" ? "É outro nome" : "Escrever resposta"}</button>)}
            {item.term && item.status !== "respondido" && <button type="button" className={styles.quiet} disabled={busy} onClick={() => void setIgnored(item.term!, item.status === "ignorado" ? "restore" : "ignore")}>{item.status === "ignorado" ? "Voltar a acompanhar" : "Ignorar"}</button>}
          </div>}
        </article>)}
        {(demanding || view === "compra") && <p className={styles.note}>Ocorrências agregadas, sem exposição de conversas privadas.</p>}
      </> : <>
        <section className={styles.card} aria-label="Conhecimentos ativos">
          <div className={styles.summary}><BookOpen size={20} aria-hidden="true" /><span>Conhecimentos ativos</span><strong>{lessons.filter((item) => item.active).length}</strong></div>
          <p>Você pode revisar, corrigir ou desativar um ensinamento a qualquer momento.</p>
        </section>
        {lessons.length > 0 && <h4 className={styles.heading}>Expressões, apelidos e respostas</h4>}
        {lessons.map((lesson) => <article key={`${lesson.type}:${lesson.term}`} className={styles.card}>
          <div className={styles.lesson}><div><h4>“{lesson.term}”</h4><p>{lesson.type === "alias" ? "Apelido de produto" : "Resposta oficial"}</p></div>
            <button type="button" role="switch" aria-checked={lesson.active} aria-label={`Usar o que ensinei sobre ${lesson.term}`} className={styles.toggle} disabled={busy}
              onClick={() => void change((current) => lesson.type === "alias" ? { ...current, aliases: current.aliases.map((entry) => entry.term === lesson.term ? { ...entry, active: !lesson.active } : entry) }
                : { ...current, answers: current.answers.map((entry) => entry.term === lesson.term ? { ...entry, active: !lesson.active } : entry) }, lesson.active ? "Desligado. O Bão deixou de usar." : "Ligado.")}><Check size={18} aria-hidden="true" /></button></div>
          {editing === `${lesson.type}:${lesson.term}` ? <form className={styles.form} onSubmit={(event) => { event.preventDefault(); const value = String(new FormData(event.currentTarget).get("value") ?? "").trim(); if (value) saveEdit(lesson.type, lesson.term, value); }}>
            <label>{lesson.type === "alias" ? "Interpretar como" : "Resposta que o Bão dá"}{lesson.type === "alias" ? <input name="value" defaultValue={lesson.value} maxLength={60} autoFocus /> : <textarea name="value" rows={3} defaultValue={lesson.value} maxLength={240} autoFocus />}</label>
            <div className={styles.actions}><button type="submit" className={styles.primary} disabled={busy}>Salvar</button><button type="button" onClick={() => setEditing(null)}>Cancelar</button></div>
          </form> : <>
            <div className={styles.meaning}><span>{lesson.type === "alias" ? "Interpretar como" : "Responder"}</span><b>{lesson.value}</b></div>
            <hr />
            <div className={styles.origin}><span>{lesson.origin === "demanda" ? "Origem: demanda de clientes" : "Ensinado pela gestão"}{day(lesson.at) ? ` · ${day(lesson.at)}` : ""}</span><em data-status={lesson.active ? "respondido" : "ignorado"}>{lesson.active ? "Ativo" : "Desligado"}</em></div>
            <button type="button" className={styles.edit} onClick={() => { setEditing(`${lesson.type}:${lesson.term}`); setMessage(""); }}>Editar ensinamento<Pencil size={16} aria-hidden="true" /></button>
          </>}
        </article>)}
        <ChangeHistory target="baoKnowledge" onReverted={refresh} />
        <section className={styles.protected}><span><ShieldCheck size={18} aria-hidden="true" />Conhecimento protegido</span><p>Preços, pagamentos, horários e disponibilidade continuam vindo dos cadastros oficiais.</p></section>
      </>}
    </>}
  </div>;
}
