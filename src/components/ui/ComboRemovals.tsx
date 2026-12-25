"use client";
import { useState } from "react";
import { ChevronDown, Sparkles } from "lucide-react";
import type { ComboUnit } from "@/lib/comboRemovals";
import styles from "./ProductDetailsModal.module.css";

export type RemovalRow = { id: string; label: string; name: string; pressed: boolean; status: string; onToggle: () => void };

/** Lista de ingredientes (pranchas ER03/O3): nome, situação e "Retirar". Curta; o que foi retirado continua visível. */
export function RemovalList({ rows }: { rows: RemovalRow[] }) {
  const [all, setAll] = useState(false);
  return <div className={styles.removals}>
    {rows.filter((row, index) => all || rows.length <= 4 || index < 3 || row.pressed).map((row) => <button type="button" key={row.id} aria-label={row.label} aria-pressed={row.pressed} onClick={row.onToggle}>
      <span><strong>{row.name}</strong><small>{row.status}</small></span><em aria-hidden="true">{row.pressed ? "Voltar" : "Retirar"}</em>
    </button>)}
    {rows.length > 4 && <button type="button" className={styles.removalsMore} aria-expanded={all} onClick={() => setAll((current) => !current)}>{all ? "Mostrar menos" : "Ver todos os ingredientes"}<ChevronDown size={15} aria-hidden="true" /></button>}
  </div>;
}

const capital = (text: string) => text.charAt(0).toLocaleUpperCase("pt-BR") + text.slice(1);

/** Retiradas por lanche (pranchas ER04/ER18/O4): recolhidas; "Em todos" ou um lanche de cada vez. As chaves são "lanche:ingrediente". */
export function ComboRemovals({ units, removed, onChange, combos }: { units: ComboUnit[]; removed: string[]; onChange: (next: string[]) => void; combos: number }) {
  const [tab, setTab] = useState(0);
  const [open, setOpen] = useState(removed.length > 0);
  const current = units.find((unit) => unit.unit === tab);
  const options = current ? current.removable : [...new Map(units.flatMap((unit) => unit.removable).map((item) => [item.id, item])).values()];
  const keysFor = (id: string) => (current ? [current] : units).filter((unit) => unit.removable.some((item) => item.id === id)).map((unit) => `${unit.unit}:${id}`);
  const toggle = (id: string) => { const keys = keysFor(id); const all = keys.every((key) => removed.includes(key)); onChange(all ? removed.filter((key) => !keys.includes(key)) : [...new Set([...removed, ...keys])]); };
  const count = (unit: number) => removed.filter((key) => key.startsWith(`${unit}:`)).length;
  return <section className={styles.section}>
    <button type="button" className={styles.unitDisclosure} aria-expanded={open} onClick={() => setOpen((value) => !value)}>
      <span><strong>Personalizar cada lanche</strong><small>{removed.length ? `${removed.length} ${removed.length === 1 ? "retirada" : "retiradas"}` : "Sem mudar o preço"}{combos > 1 ? `. Vale para os ${combos} combos` : ""}</small></span><ChevronDown size={18} aria-hidden="true" data-open={open} />
    </button>
    {open && <>
      <div className={styles.unitTabs} role="group" aria-label="Escolha o lanche">
        <button type="button" aria-pressed={!current} onClick={() => setTab(0)}>Em todos</button>
        {units.map((unit) => <button type="button" key={unit.unit} aria-pressed={tab === unit.unit} onClick={() => setTab(unit.unit)}>Lanche {unit.unit}{count(unit.unit) ? <i aria-label={`${count(unit.unit)} retirados`}>{count(unit.unit)}</i> : null}</button>)}
      </div>
      {current && <p className={styles.unitName}>{current.name}</p>}
      {options.length ? <RemovalList key={tab} rows={options.map((item) => {
        const keys = keysFor(item.id); const pressed = keys.every((key) => removed.includes(key)); const some = !pressed && keys.some((key) => removed.includes(key));
        const only = !current && keys.length < units.length ? (keys.length === 1 ? " · só 1 lanche leva" : ` · ${keys.length} lanches levam`) : "";
        return { id: item.id, label: `Sem ${item.label.toLocaleLowerCase("pt-BR")}`, name: capital(item.label), pressed, status: pressed ? "Retirado" : some ? "Retirado em parte dos lanches" : `Mantido${only}`, onToggle: () => toggle(item.id) };
      })} /> : <p className={styles.unitName}>Este lanche não tem ingrediente para retirar.</p>}
    </>}
  </section>;
}

export function ComboNote() {
  return <p className={styles.comboNote}><Sparkles size={16} aria-hidden="true" /><span>Cada lanche pode ser diferente. Adicione em todos e, se quiser, tire ingredientes de um só.</span></p>;
}
