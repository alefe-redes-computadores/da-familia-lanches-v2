"use client";

import { ChevronRight } from "lucide-react";
import { plural } from "@/lib/plural";
import { useMemo, useState } from "react";
import { searchDistrictCatalogComplete } from "@/lib/districtCatalog";
import { DflNotice } from "@/components/ui/DflNotice";
import styles from "./DistrictQuickPicker.module.css";

/** R38: escolha assistida. Nao valida cobertura nem calcula frete; isso continua no checkout. */
export function DistrictQuickPicker({ query, configured, onSelect, onOpen }: {
  query: string;
  configured: readonly string[];
  onSelect: (name: string) => void;
  onOpen: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  // DFL-R43-AUTOCOMPLETE: exibe sugestoes ao digitar sem exigir abrir a lista.
  const [dismissedQuery, setDismissedQuery] = useState("");
  const [limit, setLimit] = useState(8);
  const catalog = useMemo(
    () => searchDistrictCatalogComplete(query, configured, limit),
    [query, configured, limit],
  );
  const selectedInConfigured = configured.some(name =>
    name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim() ===
    query.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim(),
  );
  const typed = query.trim();
  const normalized = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim();
  const selectedFromReference = catalog.matches.some(item => item.source === "reference" && normalized(item.name) === normalized(query));
  const includesReference = catalog.matches.some(item => item.source === "reference");
  // Complete local names need not reopen suggestions for already saved addresses.
  const automatic = typed.length >= 2 && typed !== dismissedQuery && !expanded && !selectedInConfigured && !selectedFromReference;
  const showResults = expanded || automatic;
  const isDirectMatch = (name: string) => {
    const candidate = normalized(name);
    const search = normalized(query);
    return candidate.startsWith(search) || (search.length >= 3 && (candidate.includes(search) || candidate.split(" ").some(word => word.startsWith(search))));
  };
  const titleCase = (name: string) => name.toLocaleLowerCase("pt-BR").replace(/(^|[\s-])([\p{L}])/gu, (_all, before: string, letter: string) => before + letter.toLocaleUpperCase("pt-BR"));
  return (
    <section className={styles.picker} data-source={catalog.source} aria-label="Escolher bairro da entrega">
      {/* DFL-R44-DISTRICT-CLARITY: evidencia quando o texto bate com bairro configurado. */}
      {selectedInConfigured && query.trim().length > 1 && <DflNotice tone="success">Bairro encontrado na lista da loja. O frete será confirmado no checkout.</DflNotice>}
      {selectedFromReference && !selectedInConfigured && !expanded && <p className={styles.referenceSelected} role="status">Nome completo reconhecido na lista da cidade. A entrega e a taxa ainda serão verificadas.</p>}
      {automatic && !selectedInConfigured && <DflNotice tone="info">
        {catalog.total
          ? catalog.source === "reference" && configured.length > 0
            ? `Encontramos um nome parecido: ${catalog.results[0]}. Selecione para confirmar o nome; entrega e taxa ainda precisam ser verificadas.`
            : `Escolha uma sugestão abaixo (${catalog.total} resultado${catalog.total === 1 ? "" : "s"}).`
          : "Nenhum bairro correspondente. Tente outra escrita ou abra a lista."}
      </DflNotice>}
      <button type="button" className={styles.toggle} aria-expanded={expanded} aria-controls="dfl-r38-district-results"
        onClick={() => { if (!expanded) onOpen(); setDismissedQuery(query.trim()); setExpanded(value => !value); setLimit(8); }}>
        <span><strong>{expanded ? "Ocultar lista de bairros" : "Ver todos os bairros"}</strong>
          <small>{catalog.source === "configured" ? "Bairros cadastrados pela loja" : "Lista de referência — confirmar disponibilidade"}</small></span>
        <span className={styles.chevron} aria-hidden="true">{expanded ? "−" : "+"}</span>
      </button>
      {showResults && <div className={styles.results} id="dfl-r38-district-results">
        <p className={styles.notice}>
          {includesReference && configured.length > 0
            ? "Bairros da tabela da loja aparecem primeiro. Outros nomes são apenas referência da cidade: entrega e taxa dependem de confirmação."
            : catalog.source === "configured"
            ? "Escolha um bairro cadastrado. O frete será consultado na tabela da loja."
            : configured.length > 0
              ? "Nome encontrado na referência da cidade, não na tabela carregada. Confirme seu bairro; disponibilidade e taxa serão verificadas na finalização."
              : "Não foi possível obter a lista cadastrada. Estes nomes são apenas sugestões; a loja confirmará a entrega e a taxa."}
        </p>
        <small className={styles.counter}>{query.trim() ? "Resultados para o que você digitou" : "Escolha um bairro ou digite para filtrar"} · {plural(catalog.total, "encontrado", "encontrados")}</small>
        {catalog.results.length > 0 ? <div className={styles.list} aria-label="Bairros sugeridos">
          {catalog.matches.map(({ name, source }) => <button type="button" key={name} data-source={source} data-selected={selectedInConfigured && normalized(name) === normalized(query)} onClick={() => {
            onSelect(name);
            setExpanded(false);
            setDismissedQuery(name);
            setLimit(8);
          }} aria-label={`Confirmar bairro ${titleCase(name)}`}><span>{titleCase(name)}<small className={styles.resultOrigin}>{source === "configured" ? "Na tabela da loja · taxa a confirmar" : "Nome da cidade · entrega a confirmar"}</small>{typed.length >= 4 && !isDirectMatch(name) && <small className={styles.didYouMean}>Você quis dizer este bairro?</small>}</span><span aria-hidden="true"><ChevronRight size={16}/></span></button>)}
        </div> : <p className={styles.empty}>Não encontramos um bairro parecido. Tente apenas parte do nome, confira a escrita ou peça ajuda pelo WhatsApp.</p>}
        {catalog.total > catalog.results.length && <button type="button" className={styles.more}
          onClick={() => setLimit(value => Math.min(80, value + 12))}>Mostrar mais bairros ({catalog.total - catalog.results.length})</button>}
        {catalog.total > 80 && catalog.results.length === 80 && <small>Digite parte do bairro para filtrar a lista completa.</small>}
      </div>}
    </section>
  );
}
// DFL-R38-DISTRICT-PICKER
