"use client";

import { useDialogKeys } from "@/hooks/useDialogKeys";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Keyboard, Search, X, Bookmark } from "lucide-react";
import { SAVED_SEARCHES_KEY, addSavedSearch, canSaveSearch, isSavedSearch, readSavedSearches, removeSavedSearch } from "@/lib/adminSavedSearches";
import styles from "./AdminQuickSwitcher.module.css";
import { quickSearchScore } from "@/lib/adminQuickSearch";
import { searchCoupons, searchOrders, searchProducts, type OrderHit, type OrderTab, type SearchableCoupon, type SearchableProduct } from "@/lib/adminGlobalSearch";
import type { AdminOrder } from "@/lib/adminOrders";

export type AdminQuickTarget =
  | "cozinha" | "agendados" | "expedicao" | "concluidos" | "cancelados"
  | "catalogo" | "operacao" | "agendamentos" | "frete" | "cupons"
  | "fidelidade" | "mensageria" | "canais" | "gestao" | "relatorios" | "preferencias";

type QuickAction = "attention" | "notifications" | "store" | "hml";
type Entry = {
  id: AdminQuickTarget | QuickAction;
  name: string;
  hint: string;
  group: "Pedidos encontrados" | "Produtos e cupons encontrados" | "Pedidos" | "Loja e catálogo" | "Ferramentas";
  terms: string;
  target?: AdminQuickTarget;
  /** Parte da tela que o atalho promete: sem rolar até ela, "Equipe e acesso" parecia não existir. */
  anchor?: string;
  action?: QuickAction;
  order?: OrderHit;
};

const ENTRIES: ReadonlyArray<Entry> = [
  { id:"cozinha", name:"Cozinha", hint:"Novos pedidos e produção", group:"Pedidos", terms:"pendente preparo fila", target:"cozinha" },
  { id:"attention", name:"Pedidos que precisam de atenção", hint:"Ir direto às prioridades da cozinha", group:"Pedidos", terms:"urgentes atrasados problemas alerta", action:"attention" },
  { id:"agendados", name:"Agendados", hint:"Pedidos futuros e horários", group:"Pedidos", terms:"agenda calendário programação", target:"agendados" },
  { id:"expedicao", name:"Expedição", hint:"Prontos e saídas para entrega", group:"Pedidos", terms:"motoboy rota retirada entrega", target:"expedicao" },
  { id:"concluidos", name:"Histórico", hint:"Pedidos concluídos", group:"Pedidos", terms:"finalizados fechados consulta", target:"concluidos" },
  { id:"cancelados", name:"Cancelados", hint:"Pedidos cancelados", group:"Pedidos", terms:"cancelamento motivos", target:"cancelados" },
  { id:"catalogo", name:"Catálogo", hint:"Produtos, combos e disponibilidade", group:"Loja e catálogo", terms:"lanche lanches sanduíche sanduíches hamburguer burguer cardápio cardapio carda cadim cadom cadin cardim cardap catálogos editor pausar adicionais preços", target:"catalogo" },
  { id:"operacao", name:"Funcionamento da loja", hint:"Horários e abertura", group:"Loja e catálogo", terms:"abrir fechar manutenção status", target:"operacao" },
  { id:"store", name:"Controle rápido da loja", hint:"Abrir painel de operação rápida", group:"Loja e catálogo", terms:"abertura fechar manutenção agora", action:"store" },
  { id:"agendamentos", name:"Configurar agendamentos", hint:"Capacidade e horários futuros", group:"Loja e catálogo", terms:"dias horas capacidade", target:"agendamentos" },
  { id:"frete", name:"Entrega e frete", hint:"Bairros, taxas e frete grátis", group:"Loja e catálogo", terms:"preço taxa bairros delivery", target:"frete" },
  { id:"cupons", name:"Cupons e promoções", hint:"Campanhas e descontos", group:"Ferramentas", terms:"cupom promoção oferta campanhas", target:"cupons" },
  { id:"fidelidade", name:"Fidelidade", hint:"Recompensas dos clientes", group:"Ferramentas", terms:"pontos vantagens recompensas", target:"fidelidade" },
  { id:"canais", name:"Canais oficiais", hint:"WhatsApp, redes e plataformas de pedido", group:"Loja e catálogo", terms:"central de canais whatsapp instagram facebook ifood keeta 99food link loja plataforma", target:"canais" },
  { id:"mensageria", name:"Central de mensageria", hint:"Fila, histórico e falhas (somente leitura)", group:"Ferramentas", terms:"whatsapp mensagens envio cliente status notificações erro", target:"mensageria" },
  { id:"gestao", name:"Saúde da operação", hint:"Serviços, turno e ligações", group:"Ferramentas", terms:"saúde diagnóstico firestore monitoramento", target:"gestao" },
  { id:"relatorios", name:"Relatórios", hint:"Vendas, pagamentos e produtos", group:"Ferramentas", terms:"relatórios vendas faturamento desempenho pagamentos produtos", target:"relatorios" },
  { id:"notifications", name:"Notificações", hint:"Permissões e status do push", group:"Ferramentas", terms:"avisos alerta celular som vibração", action:"notifications" },
  { id:"preferencias", name:"Equipe e acesso", hint:"Quem pode entrar no painel", group:"Ferramentas", terms:"equipe permissões permissoes acesso administradores contas usuários usuarios", target:"preferencias", anchor:"pref-team" },
  // Só no build de homologação: é onde ficam as contas de teste e as permissões delas.
  ...(process.env.NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION === "1" ? [{ id:"hml" as const, name:"Centro de homologação", hint:"Equipe de teste, contas e cenários", group:"Ferramentas" as const, terms:"equipe permissões acesso contas teste cenários", action:"hml" as const }] : []),
];

// A tela pode carregar depois do clique: espera a parte aparecer, por pouco tempo, e desiste em silêncio.
function scrollWhenReady(id: string, tries = 40) {
  const target = document.getElementById(id);
  if (target) target.scrollIntoView({ behavior: "auto", block: "start" });
  else if (tries > 0) window.setTimeout(() => scrollWhenReady(id, tries - 1), 75);
}

export function AdminQuickSwitcher({
  open, onClose, currentTab, onNavigate, onAttention, onNotifications, onStore, onHml,
  counts, orders = [], onOpenOrder, products = [], coupons = [],
}: {
  open: boolean;
  onClose: () => void;
  currentTab: AdminQuickTarget;
  onNavigate: (target: AdminQuickTarget) => void;
  onAttention: () => void;
  onNotifications: () => void;
  onStore: () => void;
  /** Quem abre o Centro é o painel; a busca só pede. */
  onHml?: () => void;
  counts: { cozinha: number; agendados: number; expedicao: number; attention: number };
  /** Pedidos já carregados na tela; a busca não faz nenhuma leitura nova. */
  orders?: ReadonlyArray<AdminOrder>;
  onOpenOrder?: (id: string, tab: OrderTab) => void;
  /** Produtos e cupons já carregados por quem chama; a busca em si não lê nada. */
  products?: ReadonlyArray<SearchableProduct>;
  coupons?: ReadonlyArray<SearchableCoupon>;
}) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  // DFL-R80-ADMIN-FOCUS: resultado selecionado nao muda apenas por toque incidental.
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  useDialogKeys(panelRef, onClose, open);
  const previousFocus = useRef<HTMLElement | null>(null);
  // DFL-R85-ADMIN-UX: seleção sempre limitada aos resultados reais.
  const [showOnlyCurrent, setShowOnlyCurrent] = useState(false);
  const matches = useMemo(() => {
    const candidates = showOnlyCurrent ? ENTRIES.filter((entry) => entry.target === currentTab) : ENTRIES;
    if (!query.trim()) return candidates;
    const groupOrder = { "Pedidos encontrados": -2, "Produtos e cupons encontrados": -1, "Pedidos": 0, "Loja e catálogo": 1, "Ferramentas": 2 } as const;
    const tools = candidates.map((entry, index) => ({ entry, index, score: quickSearchScore(entry, query) }))
      .filter(item => item.score > 0)
      .sort((a, b) => groupOrder[a.entry.group] - groupOrder[b.entry.group] || b.score - a.score || a.index - b.index)
      .map(item => item.entry);
    // UX08: pedidos já carregados que combinam com o texto (nome, telefone, código, endereço...).
    const found: Entry[] = showOnlyCurrent ? [] : searchOrders(orders, query).map((hit) => (
      { id: `pedido-${hit.id}` as Entry["id"], name: hit.title, hint: hit.hint, group: "Pedidos encontrados", terms: "", order: hit }));
    // Produto e cupom abrem a tela certa (Catálogo / Cupons); cada tela tem a própria busca para chegar ao item.
    const catalogFound: Entry[] = showOnlyCurrent ? [] : [
      ...searchProducts(products, query).map((hit): Entry => ({ id: `produto-${hit.id}` as Entry["id"], name: hit.title, hint: `${hit.hint} · abre o Catálogo`, group: "Produtos e cupons encontrados", terms: "", target: "catalogo" })),
      ...searchCoupons(coupons, query).map((hit): Entry => ({ id: `cupom-${hit.id}` as Entry["id"], name: hit.title, hint: `${hit.hint} · abre Cupons`, group: "Produtos e cupons encontrados", terms: "", target: "cupons" })),
    ];
    return [...found, ...catalogFound, ...tools];
  }, [query, showOnlyCurrent, currentTab, orders, products, coupons]);

  const [saved, setSaved] = useState<string[]>([]);
  const storeSaved = (list: string[]) => { setSaved(list); try { window.localStorage.setItem(SAVED_SEARCHES_KEY, JSON.stringify(list)); } catch { /* sem armazenamento: vale só nesta abertura */ } };

  useEffect(() => {
    if (!open) return;
    previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Reset no frame de abertura, sem criar render em cascata no efeito.
    const resetFrame = window.requestAnimationFrame(() => {
      setQuery("");
      setSelected(0);
      setShowOnlyCurrent(false);
      try { setSaved(readSavedSearches(window.localStorage.getItem(SAVED_SEARCHES_KEY))); } catch { setSaved([]); }
      inputRef.current?.focus();
    });
    return () => {
      window.cancelAnimationFrame(resetFrame);
      document.body.style.overflow = previousOverflow;
      previousFocus.current?.focus();
    };
  }, [open]);

  const choose = (entry: Entry) => {
    onClose();
    if (entry.order) { onOpenOrder?.(entry.order.id, entry.order.tab); return; }
    if (entry.target) onNavigate(entry.target);
    if (entry.anchor) scrollWhenReady(entry.anchor);
    if (entry.action === "attention") onAttention();
    if (entry.action === "notifications") onNotifications();
    if (entry.action === "store") onStore();
    if (entry.action === "hml") onHml?.();
  };

  const handleKeyboard = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") { event.preventDefault(); setSelected((value) => (value + 1) % Math.max(1, matches.length)); }
    if (event.key === "ArrowUp") { event.preventDefault(); setSelected((value) => (value + matches.length - 1) % Math.max(1, matches.length)); }
    if (event.key === "Enter" && matches.length) { event.preventDefault(); choose(matches[Math.min(selected, matches.length - 1)]); }
  };

  if (!open) return null;
  const badgeCount = (id: Entry["id"]) => {
    if (id === "cozinha") return counts.cozinha;
    if (id === "agendados") return counts.agendados;
    if (id === "expedicao") return counts.expedicao;
    if (id === "attention") return counts.attention;
    return 0;
  };

  return (
    <div className={styles.backdrop} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section ref={panelRef} className={styles.panel} role="dialog" aria-modal="true" aria-labelledby="dfl-quick-title">
        <div className={styles.head}>
          <div><small>Central de acesso rápido</small><h2 id="dfl-quick-title">Para onde vamos?</h2><p>Encontre qualquer ferramenta sem navegar por várias telas.</p></div>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Fechar acesso rápido"><X size={20} /></button>
        </div>
        <label className={styles.search}>
          <Search size={19} aria-hidden="true" />
          <input ref={inputRef} type="search" value={query} onChange={(event) => { setQuery(event.target.value); setSelected(0); }}
            onKeyDown={handleKeyboard} placeholder="Buscar pedido, cliente, produto, cupom ou ferramenta" aria-label="Buscar pedidos e ferramentas do Admin"
            role="combobox" aria-autocomplete="list" aria-expanded="true" aria-controls="dfl-quick-results"
            aria-activedescendant={matches.length ? `dfl-quick-${matches[Math.min(selected, matches.length - 1)].id}` : undefined}/>
          <kbd className={styles.desktopShortcut}>Esc</kbd>
        </label>
        <div className={styles.resultsHeading} role="status" aria-live="polite"><strong>{query.trim() ? 'Resultados da busca' : 'Todos os atalhos'}</strong><span>{matches.length} {matches.length === 1 ? 'opção' : 'opções'}</span></div>
        {/* DFL-R81-ADMIN-SEARCH: grupos claros, teclas e seleção preservadas. */}
        {query.trim()
          ? canSaveSearch(query) && <div className={styles.saved}><button type="button" aria-pressed={isSavedSearch(saved, query)} onClick={() => storeSaved(isSavedSearch(saved, query) ? removeSavedSearch(saved, query) : addSavedSearch(saved, query))}><Bookmark size={14} aria-hidden="true" />{isSavedSearch(saved, query) ? "Busca salva · remover" : "Salvar busca"}</button></div>
          : saved.length > 0 && <div className={styles.saved} role="group" aria-label="Buscas salvas">{saved.map((term) => <button type="button" key={term} onClick={() => { setQuery(term); setSelected(0); inputRef.current?.focus(); }}><Bookmark size={14} aria-hidden="true" />{term}</button>)}</div>}
        <div className={styles.r85Tools} role="group" aria-label="Filtros de ferramentas">
          <button type="button" aria-pressed={!showOnlyCurrent} data-active={!showOnlyCurrent} onClick={() => { setShowOnlyCurrent(false); setSelected(0); }}>Todas as ferramentas</button>
          <button type="button" aria-pressed={showOnlyCurrent} data-active={showOnlyCurrent} onClick={() => { setShowOnlyCurrent(true); setSelected(0); }}>Tela atual</button>
        </div>
        <div id="dfl-quick-results" role="listbox" aria-label="Ferramentas disponíveis" className={styles.results}>
          {matches.length ? matches.map((entry, index) => {
            const count = badgeCount(entry.id);
            const groupStart = index === 0 || matches[index - 1].group !== entry.group;
            return <div className={styles.resultBlock} key={entry.id} role="presentation">
              {groupStart && <div className={styles.groupLabel} role="presentation">{entry.group}</div>}
              <button type="button" id={`dfl-quick-${entry.id}`} role="option" aria-selected={index === selected}
                className={styles.option} data-active={index === selected} data-current={entry.target === currentTab}
                onMouseEnter={() => setSelected(index)} onClick={() => choose(entry)}>
                <span className={styles.optionBody}><strong>{entry.name}</strong><em>{entry.hint}</em></span>
                {count > 0 && <b className={styles.count}>{count}</b>}
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>;
          }) : <div className={styles.empty}><strong>Nada encontrado</strong><span>Tente o nome do cliente, o telefone, “cardápio”, “horário” ou “cozinha”. Procuramos nos pedidos já carregados, no cardápio e nos cupons; aceitamos pequenas trocas de letras nas ferramentas.</span></div>}
        </div>
        <footer className={styles.footer}><Keyboard size={16} /><span>↑ ↓ para navegar · Enter para abrir · Esc para fechar</span><b>DFL COMMAND</b></footer>
      </section>
    </div>
  );
}
