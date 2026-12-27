"use client";

import { resolveBaoService } from "@/lib/baoService";
import { plural } from "@/lib/plural";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Heart, Lightbulb, MessageCircleWarning, AlertTriangle, ArrowLeft, ArrowRight, BrainCircuit, Check, CheckCircle2, ChevronDown, ChevronRight, CreditCard, Ellipsis, ListFilter, MapPin, Pencil, Search, ShieldCheck, ShoppingBag, Sparkles, Store, UtensilsCrossed, WholeWord } from "lucide-react";
import { auth } from "@/lib/firebase";
import { haptic } from "@/lib/haptics";
import { recordChange } from "@/lib/changeHistoryClient";
import { rememberBaoView, setAdminFocus, takeBaoView, type AdminAnchor, type AdminFocus } from "@/lib/adminFocus";
import { productGaps } from "@/lib/catalogCompleteness";
import { baoDemand, baoEvidence, baoManagerFinding, baoPairs, type BaoDemandOrder, type BaoGap } from "@/lib/baoGestor";
import { answerNeedsOfficialRecord, answerStatesOfficialFact, applyAliases, plainTerm, type BaoAlias, type BaoCategory, type BaoItem, type BaoItemStatus, type BaoKnowledge } from "@/lib/baoKnowledge";
import { autoLearnable, baoMaturity, interpretTerm, lessonEffect, opportunityScore } from "@/lib/baoLearning";
import { normalizeBaoSpeech } from "@/lib/baoFollowUp";
import { didYouMean, rankCatalogProducts } from "@/lib/catalogSearch";
import { servings } from "@/lib/dflAssistRecommendations";
import { AdminChoiceSelect } from "@/components/admin/ui/AdminChoiceSelect";
import { AdminPills, AdminSection } from "@/components/admin/ui/AdminSection";
import { BaoOpportunity } from "./BaoOpportunity";
import { ChangeHistory } from "./ChangeHistory";
import { BaoVoiceSettings } from "./BaoVoiceSettings";
import { normalizeBaoVoiceStyle, BAO_TONES } from "@/lib/baoTone";
import { useBaoInsights } from "./useBaoInsights";
import styles from "./BaoGestorCard.module.css";

const CATEGORIES = [
  { key: "cardapio", title: "Cardápio e ingredientes", detail: "Ingredientes, retiradas e personalizações", Icon: UtensilsCrossed },
  { key: "pagamentos", title: "Pagamentos", detail: "Bandeiras, vales e condições", Icon: CreditCard },
  { key: "loja", title: "Informações da loja", detail: "Horários, endereço e atendimento", Icon: Store },
  { key: "demanda", title: "Demandas não atendidas", detail: "O que os clientes procuram e não acham", Icon: Search },
  { key: "compra", title: "Dificuldades na compra", detail: "Pedidos que travaram no fechamento", Icon: ShoppingBag },
] as const;
const LISTENING = [
  { kind: "elogio", title: "Elogios", Icon: Heart, action: "Ver o cardápio", tab: "catalogo" },
  { kind: "sugestao", title: "Sugestões", Icon: Lightbulb, action: "Avaliar no cardápio", tab: "catalogo" },
  { kind: "reclamacao", title: "Reclamações", Icon: MessageCircleWarning, action: "Ver os pedidos", tab: "operacao" },
] as const;
const CAUSE = { cadastro: "Informação comercial incompleta", consulta: "Informação disponível, mas não consultada", compreensao: "Falha de compreensão" } as const;
const STATUS: ReadonlyArray<readonly [BaoItemStatus, string]> = [["pendente", "Pendentes"], ["respondido", "Respondidas"], ["ignorado", "Ignoradas"]];
type View = BaoCategory | "cobertura" | "produtos" | "ensinado" | "voz" | "escuta" | `item:${string}` | `licao:${string}` | null;
type Lesson = { term: string; type: "alias" | "answer"; value: string; active: boolean; origin?: string; at?: string; before?: number };
const PRODUCT_GAP = { ingredients: "Sem ingredientes", confirm: "Confirmar a lista", removals: "Definir o que pode sair" } as const;
/** O campo ou cadastro que resolve cada falta. */
const GAP_ANCHOR: Partial<Record<string, AdminAnchor>> = { horarios: "funcionamento", cadastro: "cadastro", bandeiras: "pagamentos", vales: "pagamentos", contradicao: "pagamentos" };
const times = (item: BaoItem) => `${item.count} ${item.source === "busca" ? (item.count === 1 ? "busca" : "buscas") : item.count === 1 ? "pergunta" : "perguntas"}`;
const day = (at?: string) => at ? at.split("-").reverse().join("/") : "";
const today = () => new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);

export function BaoGestorCard({ pedidos, ready, historyHasMore, onGo }: { pedidos: readonly BaoDemandOrder[]; ready: boolean; historyHasMore: boolean; onGo: (tab: BaoGap["tab"]) => void }) {
  const { items, gaps, checks, coverage, complete, signals, knowledge, products, refresh } = useBaoInsights();
  // Volta para a mesma tela depois de resolver no cadastro.
  const [view, setView] = useState<View>(() => takeBaoView() as View);
  const [source, setSource] = useState<"todas" | "busca" | "pergunta">("todas");
  const [status, setStatus] = useState<BaoItemStatus>("pendente");
  const [filtering, setFiltering] = useState(false);
  const [menu, setMenu] = useState<"fechado" | "aberto" | "contagem">("fechado");
  const [query, setQuery] = useState("");
  const [target, setTarget] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [showQuiet, setShowQuiet] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const [trial, setTrial] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const open = (next: View) => { setView(next); setSource("todas"); setStatus("pendente"); setFiltering(false); setQuery(""); setTarget(""); setAnswer(null); setEditing(false); setMessage(""); };
  const go = (tab: BaoGap["tab"], focus?: AdminFocus) => { rememberBaoView(view); if (focus) setAdminFocus(focus); onGo(tab); };

  const comboSizes = products ? (() => { const byId = new Map(products.map((product) => [product.id, product]));
    return products.filter((product) => product.disponivel !== false && /combo/i.test(`${product.category} ${product.name}`)).flatMap((product) => { const size = servings(product, byId); return size ? [size] : []; }); })() : null;
  const evidence = baoEvidence(signals, comboSizes);
  const demand = baoDemand(ready ? pedidos : []);
  const pairs = baoPairs(ready ? pedidos : []);
  const finding = baoManagerFinding(gaps, demand, signals);
  const pendingAll = items.filter((item) => item.status === "pendente");
  const pending = (category: BaoCategory) => pendingAll.filter((item) => item.category === category).length;
  const weight = (category: BaoCategory) => pendingAll.filter((item) => item.category === category).reduce((sum, item) => sum + opportunityScore(item), 0);
  // O que pesa mais vem primeiro; assunto sem pendência fica recolhido, nunca apagado.
  const ordered = [...CATEGORIES].sort((a, b) => weight(b.key) - weight(a.key));
  const quiet = signals === undefined ? [] : ordered.filter((item) => !pending(item.key));
  const priority = pendingAll.filter((item) => item.term).sort((a, b) => opportunityScore(b) - opportunityScore(a))[0] ?? null;
  const gap = !priority ? finding : null;
  const lessons: Lesson[] = [...(knowledge?.aliases ?? []).map((item) => ({ ...item, type: "alias" as const, value: item.target })), ...(knowledge?.answers ?? []).map((item) => ({ ...item, type: "answer" as const, value: item.answer }))];
  const effects = new Map(lessons.map((lesson) => [`${lesson.type}:${lesson.term}`, lessonEffect(lesson, signals, products)]));
  const toReview = lessons.filter((lesson) => effects.get(`${lesson.type}:${lesson.term}`)?.review);
  const measures = baoMaturity(signals, lessons.filter((item) => item.active).length);
  const gained = coverage !== null && typeof signals?.coverageMonthStart === "number" ? coverage - signals.coverageMonthStart : 0;
  const productNeeds = (products ?? []).flatMap((product) => { const missing = productGaps(product); return missing.length && product.disponivel !== false ? [{ product, missing }] : []; });

  // Guarda a leitura do dia; a evolução mostrada depois é sempre a diferença entre leituras reais.
  useEffect(() => {
    if (coverage === null) return;
    void auth.currentUser?.getIdToken().then((token) => fetch("/api/admin/bao-signals", { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ action: "coverage", value: coverage }) })).catch(() => undefined);
  }, [coverage]);

  /** Relê o cadastro antes de gravar: nada ensinado em outra aba se perde. */
  const change = async (edit: (current: BaoKnowledge) => BaoKnowledge, done: string, unattended = false): Promise<boolean> => {
    if (busy) return false;
    setBusy(true); if (!unattended) setMessage("");
    try {
      const authorization = `Bearer ${await auth.currentUser?.getIdToken()}`;
      const read = await fetch("/api/admin/bao-knowledge", { cache: "no-store", headers: { authorization } });
      if (!read.ok) throw new Error(String(read.status));
      const previous = (await read.json() as { knowledge: BaoKnowledge }).knowledge;
      const saved = await fetch("/api/admin/bao-knowledge", { method: "PUT", headers: { authorization, "content-type": "application/json" }, body: JSON.stringify({ knowledge: edit(previous) }) });
      // Conta só de leitura: o aprendizado automático continua como sugestão, sem alarme.
      if (unattended && saved.status === 401) return false;
      if (saved.status === 422) { setMessage("Não guardei: isso parece telefone, e-mail, CEP ou documento. Contatos e endereço ficam nos cadastros próprios."); haptic("error"); return false; }
      if (!saved.ok) throw new Error(String(saved.status));
      recordChange("baoKnowledge", { schemaVersion: 1, ...previous });
      setMessage(done); if (!unattended) haptic("success"); refresh(); return true;
    } catch (error) { console.error(error); if (!unattended) { setMessage("Não foi possível salvar. Nada mudou."); haptic("error"); } return false; }
    finally { setBusy(false); }
  };
  const learn = async (item: BaoItem, value: string) => {
    const term = plainTerm(item.term);
    if (!products || !rankCatalogProducts([...products], value).length) { setMessage("Não achei isso no cardápio. Escolha um item ou ingrediente que existe."); return; }
    const alias: BaoAlias = { term, target: value, active: true, origin: "demanda", at: today(), before: item.count };
    if (await change((current) => ({ ...current, aliases: [alias, ...current.aliases.filter((entry) => entry.term !== term)] }), "Aprendizado incorporado.")) { setView(`licao:alias:${term}`); setTarget(""); }
  };
  const teachAnswer = async (item: BaoItem, value: string) => {
    const term = plainTerm(item.term);
    if (answerNeedsOfficialRecord(term) || answerStatesOfficialFact(value)) { setMessage("Preço, pagamento, horário, entrega e disponibilidade vêm do cadastro. Ajuste lá e eu já respondo certo."); return; }
    if (await change((current) => ({ ...current, answers: [{ term, answer: value, active: true, origin: "demanda", at: today(), before: item.count }, ...current.answers.filter((entry) => entry.term !== term)] }), "Aprendizado incorporado.")) { setView(`licao:answer:${term}`); setAnswer(null); }
  };
  const setIgnored = async (term: string, action: "ignore" | "restore") => {
    if (busy) return;
    setBusy(true); setMessage("");
    try {
      const token = await auth.currentUser?.getIdToken();
      const response = await fetch("/api/admin/bao-signals", { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ action, term }) });
      if (!response.ok) throw new Error(String(response.status));
      haptic("success"); setMessage(action === "ignore" ? "Ignorado. Dá para voltar a acompanhar quando quiser." : "Voltei a acompanhar."); refresh();
    } catch { setMessage("Não foi possível salvar. Nada mudou."); haptic("error"); }
    finally { setBusy(false); }
  };

  // Abreviação inequívoca e repetida é aprendida sozinha, uma vez, com registro e botão de desligar.
  const tried = useRef(false);
  useEffect(() => {
    if (tried.current || !products || !knowledge || !signals) return;
    const found = autoLearnable(items, products, knowledge);
    if (!found.length) return;
    tried.current = true;
    void change((current) => ({ ...current, aliases: [...found.filter((item) => !current.aliases.some((alias) => alias.term === item.term)).map((item) => ({ ...item, active: true, origin: "automatico", at: today() })), ...current.aliases] }), "Aprendi uma abreviação sozinho. Está em Aprendizados, onde dá para desligar.", true);
  });

  const top = (title: string, subtitle: string, back: View, extra?: ReactNode) => <header className={styles.detailTop}>
    <button type="button" className={styles.icon} aria-label={back ? "Voltar" : "Voltar para o Bão Gestor"} onClick={() => open(back)}><ArrowLeft size={20} aria-hidden="true" /></button>
    <div><h3>{title}</h3><p>{subtitle}</p></div>
    {extra}
  </header>;
  const row = (key: string, tone: string, icon: ReactNode, title: string, detail: string, onClick: () => void, trailing?: ReactNode) => <li key={key}>
    <button type="button" data-tone={tone} onClick={onClick}>
      <span className={styles.badge} aria-hidden="true">{icon}</span>
      <span className={styles.copy}><strong>{title}</strong><small>{detail}</small></span>
      <b>{trailing}</b>
      <ChevronRight size={18} aria-hidden="true" />
    </button>
  </li>;
  const status_ = message ? <p className={styles.note} role="status">{message}</p> : null;
  const coverageCard = <section className={styles.coverage} aria-label="Conhecimento da loja">
    <span>{view === "cobertura" ? "Cobertura das informações oficiais" : "Conhecimento da loja"}</span>
    <div><strong>{coverage === null ? "—" : `${coverage}%`}</strong><small data-gain={gained > 0 || undefined}>{coverage === null ? "Ainda conferindo os cadastros" : gained > 0 ? `+${gained} ${gained === 1 ? "ponto" : "pontos"} neste mês` : gained < 0 ? `${gained} neste mês` : "do cadastro preenchido"}</small></div>
    <span className={styles.bar} role="progressbar" aria-label="Cobertura do conhecimento" aria-valuemin={0} aria-valuemax={100} aria-valuenow={coverage ?? undefined}><i style={{ width: `${coverage ?? 0}%` }} /></span>
    <p>{coverage === null ? "Assim que eu ler os cadastros, mostro o que falta." : view === "cobertura" ? "Primeiro o que mais faz falta aos clientes." : "É o que está preenchido. Como estou atendendo fica logo abaixo."}</p>
    {view !== "cobertura" && checks && <button type="button" className={styles.link} onClick={() => open("cobertura")}>Entender a cobertura<ChevronRight size={18} aria-hidden="true" /></button>}
  </section>;

  if (view === "cobertura") {
    const payment = gaps.filter((item) => item.key === "bandeiras" || item.key === "vales" || item.key === "contradicao");
    const store = gaps.filter((item) => item.key === "cadastro" || item.key === "horarios");
    const done = (checks ?? []).filter((check) => check.share === 1);
    return <div className={styles.manager}>
      {top("Conhecimento da loja", "Entenda o que ainda posso aprender", null)}
      {coverageCard}
      <h4 className={styles.heading}>O que precisa da sua atenção</h4>
      {!checks ? <p className={styles.note}>Ainda não li todos os cadastros; não vou dizer que está tudo certo.</p> : !productNeeds.length && !payment.length && !store.length && <p className={styles.note}>Nada faltando nos cadastros que confiro.</p>}
      <ul className={styles.categories}>
        {productNeeds.length > 0 && row("produtos", "cardapio", <UtensilsCrossed size={22} />, "Ingredientes", `${productNeeds.length} ${productNeeds.length === 1 ? "produto precisa" : "produtos precisam"} de revisão`, () => open("produtos"))}
        {payment.length > 0 && row("pagamentos", "pagamentos", <CreditCard size={22} />, "Pagamentos", payment.length === 1 ? payment[0].label : `${payment.length} informações não confirmadas`, () => go("operacao", { anchor: "pagamentos" }))}
        {store.map((item) => row(item.key, "loja", <MapPin size={22} />, item.key === "horarios" ? "Horários" : "Informações da loja", item.detail, () => go("operacao", { anchor: GAP_ANCHOR[item.key] })))}
      </ul>
      {done.length > 0 && <>
        <button type="button" className={styles.disclosure} aria-expanded={showDone} onClick={() => setShowDone(!showDone)}><CheckCircle2 size={18} aria-hidden="true" /><span>Informações já confirmadas</span><ChevronDown size={18} aria-hidden="true" /></button>
        {showDone && <ul className={styles.plain}>{done.map((check) => <li key={check.label}>{check.label}</li>)}</ul>}
      </>}
    </div>;
  }

  if (view === "produtos") return <div className={styles.manager}>
    {top("Ingredientes", "Toque para abrir o produto no campo certo", "cobertura")}
    {!productNeeds.length && <p className={styles.note}>Nenhum produto pendente.</p>}
    <ul className={styles.categories}>{productNeeds.slice(0, 40).map(({ product, missing }) => row(product.id, "cardapio", <UtensilsCrossed size={22} />, product.name, missing.map((key) => PRODUCT_GAP[key]).join(" · "), () => go("catalogo", { productId: product.id })))}</ul>
  </div>;

  if (view?.startsWith("item:")) {
    const item = items.find((entry) => entry.id === view.slice(5));
    if (item?.term) {
      const guess = products ? interpretTerm(item.term, products) : null;
      const names = [...new Set([...(products ?? []).map((product) => product.name), ...(products ?? []).flatMap((product) => product.detailsItems ?? [])])];
      const chosen = target || (guess ? names.find((name) => plainTerm(name) === plainTerm(guess.target)) ?? guess.target : "");
      const options = [{ value: "", label: "Selecionar produto do cardápio" }, ...[...new Set([...(chosen ? [chosen] : []), ...(products ?? []).map((product) => product.name)])].map((name) => ({ value: name, label: name, group: "Produtos" })), ...names.filter((name) => !(products ?? []).some((product) => product.name === name) && name !== chosen).map((name) => ({ value: name, label: name, group: "Ingredientes" }))];
      const canAlias = item.teach.includes("alias"), canAnswer = item.teach.includes("answer");
      return <div className={styles.manager}>
        {top(item.status === "respondido" ? "O que já respondo" : "Oportunidade de aprendizado", item.kind ?? item.subject, item.category)}
        {status_}
        <section className={styles.card} aria-label="O que os clientes perguntaram">
          <span className={styles.label}>O que os clientes {item.source === "busca" ? "procuraram" : "perguntaram"}</span>
          <h4 className={styles.quote}>“{item.term}”</h4>
          <p className={styles.count}>{times(item)} nos últimos 14 dias{item.fresh ? " · novo nesta semana" : ""}</p>
          {item.variants && item.variants.length > 0 && <><hr /><span className={styles.label}>Outras formas de perguntar</span><p className={styles.variants}>{item.variants.map((variant) => `“${variant}”`).join(" · ")}</p></>}
        </section>
        <section className={styles.insight} aria-label="Minha interpretação">
          <h4><Sparkles size={18} aria-hidden="true" />Minha interpretação</h4>
          <p>{guess ? <>Acredito que procurem <b>{guess.target}</b>. {guess.why}</> : item.problem}</p>
          <small>{guess ? `Confiança ${guess.confidence}. Confirme antes de eu incorporar.` : item.count === 1 ? "Vi uma vez só: confira antes de agir." : item.status === "pendente" ? "Não tenho uma correspondência segura para sugerir." : item.need}</small>
        </section>
        {item.tab && <button type="button" className={styles.save} onClick={() => go(item.tab!, item.category === "pagamentos" ? { anchor: "pagamentos" } : item.category === "loja" ? { anchor: "cadastro" } : products ? { productId: rankCatalogProducts(products.filter((product) => product.disponivel === false), item.term!)[0]?.id } : undefined)}>Resolver no cadastro<ArrowRight size={18} aria-hidden="true" /></button>}
        {item.status === "pendente" && canAlias && answer === null && <>
          <div className={styles.field}>
            <AdminChoiceSelect label="Produto correspondente" value={chosen} options={options} onChange={setTarget} searchable searchPlaceholder="Buscar no cardápio" disabled={!products || busy} /></div>
          <button type="button" className={styles.save} disabled={!chosen || busy} onClick={() => void learn(item, chosen)}>Confirmar e validar aprendizado</button>
        </>}
        {item.status === "pendente" && canAnswer && (answer === null
          ? <button type="button" className={styles.textButton} onClick={() => setAnswer("")}>{canAlias ? "Não corresponde a um produto" : "Escrever a resposta"}</button>
          : <form className={styles.form} onSubmit={(event) => { event.preventDefault(); if (answer.trim()) void teachAnswer(item, answer.trim()); }}>
            <label>Resposta que o Bão vai dar<textarea autoFocus rows={3} maxLength={240} value={answer} onChange={(event) => setAnswer(event.target.value)} /></label>
            <button type="submit" className={styles.save} disabled={busy || !answer.trim()}>Ensinar o Bão</button>
            <button type="button" className={styles.textButton} onClick={() => setAnswer(null)}>Cancelar</button>
          </form>)}
        {item.status !== "respondido" && <button type="button" className={styles.textButton} disabled={busy} onClick={() => void setIgnored(item.term!, item.status === "ignorado" ? "restore" : "ignore")}>{item.status === "ignorado" ? "Voltar a acompanhar" : "Ignorar esta pergunta"}</button>}
      </div>;
    }
  }

  if (view?.startsWith("licao:")) {
    const [, type, ...rest] = view.split(":"), lesson = lessons.find((entry) => entry.type === type && entry.term === rest.join(":"));
    if (lesson && knowledge) {
      const effect = effects.get(`${lesson.type}:${lesson.term}`)!;
      // Conferência com as mesmas regras do atendimento: o nome precisa ser reconhecido dentro da frase.
      const phrases = [`tem ${lesson.term}?`, `vcs vendem ${lesson.term}?`, `queria um ${lesson.term}`];
      const understood = (phrase: string) => lesson.type === "alias" ? plainTerm(applyAliases(normalizeBaoSpeech(phrase), knowledge)).includes(plainTerm(lesson.value)) && Boolean(products && rankCatalogProducts([...products], lesson.value).length) : plainTerm(phrase).includes(lesson.term);
      const saveEdit = (value: string) => {
        if (lesson.type === "alias" && (!products || !rankCatalogProducts([...products], value).length)) { setMessage("Não achei isso no cardápio."); return; }
        if (lesson.type === "answer" && answerStatesOfficialFact(value)) { setMessage("Preço, pagamento, horário, entrega e disponibilidade vêm do cadastro."); return; }
        setEditing(false);
        void change((current) => lesson.type === "alias" ? { ...current, aliases: current.aliases.map((entry) => entry.term === lesson.term ? { ...entry, target: value } : entry) }
          : { ...current, answers: current.answers.map((entry) => entry.term === lesson.term ? { ...entry, answer: value } : entry) }, "Ensinamento atualizado.");
      };
      return <div className={styles.manager}>
        {top("Evolução do aprendizado", "Acompanhe os resultados", "ensinado")}
        {status_}
        <section className={styles.verdict} data-state={!lesson.active ? "off" : effect.review ? "review" : "ok"} aria-label="Situação">
          <h4>{!lesson.active ? <AlertTriangle size={18} aria-hidden="true" /> : effect.review ? <AlertTriangle size={18} aria-hidden="true" /> : <CheckCircle2 size={18} aria-hidden="true" />}{!lesson.active ? "Desligado" : effect.review ? "Precisa de revisão" : "Aprendizado em uso"}</h4>
          <p>{!lesson.active ? "Não uso este ensinamento até você ligar." : effect.review ?? (lesson.type === "alias" ? `Quando falarem “${lesson.term}”, entendo “${lesson.value}”.` : `Quando falarem “${lesson.term}”, respondo: ${lesson.value}`)}</p>
        </section>
        {lesson.active && <><h4 className={styles.heading}>Verificação de compreensão</h4>
          <ul className={styles.phrases}>{phrases.map((phrase) => <li key={phrase} data-ok={understood(phrase)}><span><strong>{phrase}</strong><small>{understood(phrase) ? (lesson.type === "alias" ? "Nome reconhecido" : "Resposta encontrada") : "Não reconheci"}</small></span>{understood(phrase) ? <CheckCircle2 size={20} aria-hidden="true" /> : <AlertTriangle size={20} aria-hidden="true" />}</li>)}</ul></>}
        <section className={styles.card} aria-label="Resultado observado">
          <span className={styles.label}>Resultado observado</span>
          <div className={styles.compare}>
            <div><span>Antes</span><strong>{lesson.before ?? "—"}</strong><small>sem resposta quando ensinei</small></div>
            <div><span>Depois</span><strong data-good={effect.used > 0 && effect.missed === 0 || undefined}>{effect.used || effect.missed ? effect.missed : "—"}</strong><small>{effect.used || effect.missed ? `sem resposta · ${effect.used} resolvidas` : "ainda sem uso contado"}</small></div>
          </div>
          <p>Contagens dos últimos 14 dias{lesson.at ? `; ensinado em ${day(lesson.at)}` : ""}. Mostra o que aconteceu, não prova a causa.</p>
        </section>
        {editing ? <form className={styles.form} onSubmit={(event) => { event.preventDefault(); const value = String(new FormData(event.currentTarget).get("value") ?? "").trim(); if (value) saveEdit(value); }}>
          <label>{lesson.type === "alias" ? "Interpretar como" : "Resposta que o Bão dá"}{lesson.type === "alias" ? <input name="value" defaultValue={lesson.value} maxLength={60} autoFocus /> : <textarea name="value" rows={3} defaultValue={lesson.value} maxLength={240} autoFocus />}</label>
          <button type="submit" className={styles.save} disabled={busy}>Salvar</button><button type="button" className={styles.textButton} onClick={() => setEditing(false)}>Cancelar</button>
        </form> : <ul className={styles.categories}>
          {row("editar", "ensinado", <Pencil size={20} />, "Corrigir", lesson.origin === "automatico" ? "Aprendi sozinho" : lesson.origin === "demanda" ? "Veio de uma pergunta de cliente" : "Ensinado pela gestão", () => setEditing(true))}
        </ul>}
        <div className={styles.switchRow}><span>Usar este aprendizado</span>
          <button type="button" role="switch" aria-checked={lesson.active} aria-label={`Usar o que ensinei sobre ${lesson.term}`} className={styles.toggle} disabled={busy}
            onClick={() => void change((current) => lesson.type === "alias" ? { ...current, aliases: current.aliases.map((entry) => entry.term === lesson.term ? { ...entry, active: !lesson.active } : entry) }
              : { ...current, answers: current.answers.map((entry) => entry.term === lesson.term ? { ...entry, active: !lesson.active } : entry) }, lesson.active ? "Desligado. O Bão deixou de usar." : "Ligado.")}><Check size={18} aria-hidden="true" /></button></div>
      </div>;
    }
  }

  if (view === "escuta") {
    const heard = signals?.feedback ?? [], missed = (signals?.searches ?? []).slice(0, 8);
    return <div className={styles.manager}>
      {top("Escuta do cliente", "Elogios, sugestões, reclamações e buscas sem resultado", null)}
      {signals === null ? <p className={styles.note}>Não consegui ler agora. Isso não quer dizer que não houve.</p>
        : !heard.length && !missed.length ? <p className={styles.note}>Nada registrado nos últimos 14 dias.</p> : <>
          {LISTENING.map(({ kind, title, Icon, action, tab }) => { const list = heard.filter((item) => item.kind === kind); return list.length > 0 && <AdminSection key={kind} title={title}>
            <ul className={styles.asks}>{list.map((item) => <li key={item.subject}><span><Icon size={16} aria-hidden="true" /> {item.subject === "geral" ? "Sem item citado" : item.subject.replace(/(^| )\w/g, (letter) => letter.toUpperCase())}</span><b>{item.count === 1 ? "1 vez" : `${item.count} vezes`}</b></li>)}</ul>
            <button type="button" className={styles.link} onClick={() => go(tab)}>{action}<ChevronRight size={18} aria-hidden="true" /></button>
          </AdminSection>; })}
          {missed.length > 0 && <AdminSection title="Buscas não resolvidas"><ul className={styles.asks}>{missed.map((item) => <li key={item.term}><span><Search size={16} aria-hidden="true" /> {item.term}</span><b>{item.count} vezes</b></li>)}</ul>
            <button type="button" className={styles.link} onClick={() => open("demanda")}>Melhorar a descoberta<ChevronRight size={18} aria-hidden="true" /></button></AdminSection>}
        </>}
      <p className={styles.protected}><ShieldCheck size={18} aria-hidden="true" />Guardo só o tipo e o item citado, nunca a frase. Nada muda em preço ou cardápio sem você.</p>
    </div>;
  }

  if (view === "voz") {
    return <div className={styles.manager}>
      {top("Personalidade do Bão", "Identidade e comunicação", null)}
      {status_}
      {knowledge ? <BaoVoiceSettings saved={normalizeBaoVoiceStyle(knowledge.voice)} busy={busy} onSave={(voice) => change((current) => ({ ...current, voice }), "Personalidade salva.")} />
        : <p className={styles.note}>Não consegui ler o cadastro agora. Nada foi alterado.</p>}
      <ChangeHistory target="baoKnowledge" onReverted={refresh} />
    </div>;
  }

  if (view === "ensinado") {
    const groups = [["Precisam de revisão", toReview], ["Em uso", lessons.filter((lesson) => lesson.active && !toReview.includes(lesson))], ["Desligados", lessons.filter((lesson) => !lesson.active)]] as const;
    const said = trial.trim() && knowledge ? applyAliases(normalizeBaoSpeech(trial.trim()), knowledge) : "";
    const found = said && products ? rankCatalogProducts(products.filter((product) => product.disponivel !== false), said).slice(0, 3) : [];
    const suggestion = said && products && !found.length ? didYouMean(products, said) : null;
    // Pergunta de atendimento (Pix, entrega, troco) não é procura de item: mostra o assunto que o cliente recebe.
    const service = said ? resolveBaoService(said) : null;
    return <div className={styles.manager}>
      {top("Aprendizados", "Em uso, o resultado de cada um e o que revisar", null)}
      {status_}
      <div className={styles.field}><label className={styles.search}><Search size={18} aria-hidden="true" /><input type="search" value={trial} maxLength={80} onChange={(event) => setTrial(event.target.value)} placeholder="Testar uma procura, como o cliente escreve" aria-label="Testar como o Bão interpreta" /></label>
        {said && service && <p className={styles.note} role="status">{`Reconheço como atendimento: “${service.title}”. O texto segue o cadastro do momento.`}</p>}
        {said && !service && <p className={styles.note} role="status">{plainTerm(said) !== plainTerm(trial) ? `Entendo como “${said}”. ` : ""}{found.length ? `No cardápio: ${found.map((product) => product.name).join(", ")}.` : suggestion ? `Não bate direto. O cliente vê: “Você quis dizer ${suggestion.label}?”` : "Não encontro no cardápio."}</p>}</div>
      {!lessons.length && <p className={styles.note}>{knowledge ? "Ainda não há aprendizados." : "Não consegui ler os aprendizados agora."}</p>}
      {groups.map(([title, list]) => list.length > 0 && <div key={title}><h4 className={styles.heading}>{title}</h4>
        <ul className={styles.categories}>{list.map((lesson) => { const effect = effects.get(`${lesson.type}:${lesson.term}`)!; return row(`${lesson.type}:${lesson.term}`, effect.review ? "atencao" : "ensinado", <WholeWord size={22} />, `“${lesson.term}”`, lesson.type === "alias" ? `Entendo como ${lesson.value}` : "Resposta oficial sua", () => open(`licao:${lesson.type}:${lesson.term}`), effect.used || null); })}</ul></div>)}
      <ChangeHistory target="baoKnowledge" onReverted={refresh} />
      <p className={styles.protected}><ShieldCheck size={18} aria-hidden="true" />Preços, pagamentos, horários e disponibilidade continuam vindo dos cadastros oficiais.</p>
    </div>;
  }

  const section = CATEGORIES.find((entry) => entry.key === view);
  if (section) {
    const inSection = items.filter((item) => item.category === view);
    const listed = inSection.filter((item) => item.status === status && (source === "todas" || item.source === source) && (!query || plainTerm(`${item.title} ${item.problem}`).includes(plainTerm(query)))).sort((a, b) => opportunityScore(b) - opportunityScore(a));
    const demanding = view === "demanda";
    return <div className={styles.manager}>
      {top(section.title, demanding ? "Descubra o que seus clientes procuram" : "O que falta para atender melhor", null, <button type="button" className={styles.icon} aria-label="Filtrar por situação" aria-pressed={filtering} onClick={() => setFiltering(!filtering)}><ListFilter size={20} aria-hidden="true" /></button>)}
      {status_}
      {demanding && <AdminPills label="Origem" options={[["todas", "Todas"], ["busca", "Buscas"], ["pergunta", "Perguntas"]] as const} value={source} onChange={setSource} />}
      {(filtering || status !== "pendente") && <AdminPills label="Situação" options={STATUS} value={status} onChange={setStatus} />}
      {inSection.length > 6 && <label className={styles.search}><Search size={18} aria-hidden="true" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar nesta lista" aria-label="Buscar nesta lista" /></label>}
      {!listed.length && <p className={styles.note}>{signals === null ? "Não consegui ler as procuras agora." : status === "pendente" ? "Nada pendente aqui." : "Nada nesta situação."}</p>}
      <ul className={styles.categories}>{listed.map((item) => row(item.id, item.category, <section.Icon size={22} />, item.term ? `“${item.term}”` : item.title, item.cause ? CAUSE[item.cause] : item.term ? `${item.kind ?? item.subject}${item.fresh ? " · novo" : ""}` : item.problem,
        () => { if (item.term) open(`item:${item.id}`); else { const key = item.id.slice(4); if (item.id.startsWith("gap:") && item.tab === "catalogo") open("produtos"); else go(item.tab!, { anchor: GAP_ANCHOR[key] }); } }, item.term ? item.count : null))}</ul>
      {(demanding || view === "compra") && <p className={styles.note}>Contagens dos últimos 14 dias, sem expor conversas.</p>}
    </div>;
  }

  return <div className={styles.manager}>
    <header className={styles.top}>
      <span className={styles.mark} aria-hidden="true"><BrainCircuit size={24} /></span>
      <div><h3>Bão Gestor</h3><p>Inteligência comercial</p></div>
      <button type="button" className={styles.icon} aria-label="Opções do Bão Gestor" aria-expanded={menu !== "fechado"} onClick={() => setMenu(menu === "fechado" ? "aberto" : "fechado")}><Ellipsis size={20} aria-hidden="true" /></button>
    </header>
    {menu === "aberto" && <div className={styles.menu}>
      <button type="button" onClick={() => { setMenu("fechado"); refresh(); }}>Atualizar agora</button>
      <button type="button" onClick={() => setMenu("contagem")}>Como eu conto</button>
    </div>}
    {menu === "contagem" && <p className={styles.note}>Conto por dia o termo curto que ficou sem resultado, sem conta nem aparelho, e apago depois de 14 dias. O que foi visto uma vez só aparece quando fala de algo que a loja conhece. O que o cliente digita nunca vira informação da loja.</p>}
    {status_}
    {coverageCard}

    {(priority || gap) && <>
      <div className={styles.row}><h4 className={styles.heading}>Prioridade de hoje</h4><small>{pendingAll.length === 1 ? "1 oportunidade" : `${pendingAll.length} oportunidades`}</small></div>
      {priority ? <BaoOpportunity tag="Bão identificou" headline={priority.count === 1 ? `Perguntaram por “${priority.term}” uma vez` : `Clientes estão procurando “${priority.term}”`} text={priority.problem}
        action={{ label: "Analisar e resolver", onClick: () => open(`item:${priority.id}`) }} />
        : <BaoOpportunity tag="Bão identificou" headline={gap!.title} text={gap!.text} action={{ label: "Ver o que falta", onClick: () => open("cobertura") }} />}
    </>}

    <AdminSection title="Como estou atendendo" hint="Últimos 14 dias. Conto o que aconteceu; não guardo as conversas.">
      {!measures ? <p className={styles.note}>{signals === null ? "Não consegui ler agora. Isso não quer dizer que não houve conversa." : "Lendo…"}</p>
        : measures.every((item) => !item.value || item.key === "learned") && !lessons.length ? <p className={styles.note}>Ainda sem conversas contadas para medir. Aparece aqui assim que houver.</p>
        : <ul className={styles.measures}>{measures.map((item) => <li key={item.key}><span><strong>{item.label}</strong><small>{item.detail}</small></span><b>{item.value ?? "—"}{item.trend && <em data-trend={item.trend}>{item.trend}</em>}</b></li>)}</ul>}
    </AdminSection>

    {evidence.length > 0 && <>
      <h4 className={styles.heading}>O que os clientes mostram</h4>
      <ul className={styles.evidence}>{evidence.map((card) => <li key={card.id} data-good={card.good || undefined}>
        <small>{card.tag}</small><strong>{card.title}</strong>
        <p className={styles.figure}><b>{card.figure}</b><span>{card.figureLabel}</span></p>
        <p>{card.text}</p>
        {card.suggestion && card.tab && <button type="button" className={styles.link} onClick={() => go(card.tab!, card.tab === "operacao" ? { anchor: card.id.endsWith("payment") ? "pagamentos" : "funcionamento" } : undefined)}>{card.suggestion}<ChevronRight size={18} aria-hidden="true" /></button>}
      </li>)}</ul>
    </>}

    <h4 className={styles.heading}>Oportunidades de aprendizado</h4>
    {(signals === null || !complete) && <p className={styles.note}>{signals === null ? "Não consegui ler as buscas agora. Isso não quer dizer que não houve." : "Ainda não consegui conferir tudo; a lista pode estar incompleta."}</p>}
    <ul className={styles.categories}>
      {ordered.filter((item) => showQuiet || !quiet.includes(item)).map(({ key, title, detail, Icon }) => row(key, key, <Icon size={22} />, title, detail, () => open(key), signals === undefined ? "…" : pending(key)))}
      {quiet.length > 0 && <li><button type="button" className={styles.quietRow} aria-expanded={showQuiet} onClick={() => setShowQuiet(!showQuiet)}>
        <span className={styles.copy}><strong>{showQuiet ? "Recolher os sem pendência" : "Sem pendências"}</strong>{!showQuiet && <small>{quiet.map((item) => item.title).join(" · ")}</small>}</span><ChevronRight size={18} aria-hidden="true" />
      </button></li>}
      {row("ensinado", toReview.length ? "atencao" : "ensinado", <WholeWord size={22} />, "Aprendizados", toReview.length ? `${toReview.length} para revisar` : "O que você ensinou e o que aprendi", () => open("ensinado"), lessons.length)}
      {row("escuta", "ensinado", <Heart size={22} />, "Escuta do cliente", signals === null ? "Não consegui ler agora" : "Elogios, sugestões e reclamações", () => open("escuta"), signals?.feedback?.reduce((sum, item) => sum + item.count, 0) || "")}
      {row("voz", "ensinado", <Sparkles size={22} />, "Personalidade do Bão", knowledge ? `Tom ${BAO_TONES.find(([tone]) => tone === normalizeBaoVoiceStyle(knowledge.voice).tone)![1].toLowerCase()}` : "Tom das respostas", () => open("voz"))}
    </ul>

    {pairs.length > 0 && <AdminSection title="Saem juntos" hint="Nos pedidos carregados. Se fizer sentido uma oferta, o preço é você que decide.">
      <ul className={styles.asks}>{pairs.map((pair) => <li key={pair.names.join()}><span>{pair.names.join(" + ")}</span><b>{plural(pair.orders, "pedido", "pedidos")}</b></li>)}</ul>
    </AdminSection>}
    <AdminSection title="O que os clientes têm pedido"
      hint={!ready ? "Pedidos ainda não confirmados." : `Recados repetidos em ${demand.considered === 1 ? "1 pedido carregado" : `${demand.considered} pedidos carregados`}${historyHasMore ? " (há mais no histórico)" : ""}.`}>
      {ready && (demand.asks.length > 0
        ? <ul className={styles.asks}>{demand.asks.map((ask) => <li key={ask.text}><span>{ask.text}</span><b>{plural(ask.orders, "pedido", "pedidos")}</b></li>)}</ul>
        : <p className={styles.note}>Nenhum recado se repetiu nesses pedidos.</p>)}
    </AdminSection>
  </div>;
}
