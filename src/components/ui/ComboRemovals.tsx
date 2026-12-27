"use client";
import { DflQuantity } from "@/components/ui/form/DflQuantity";
import { useState } from "react";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import type { ComboUnit } from "@/lib/comboRemovals";
import styles from "./ProductDetailsModal.module.css";

export type RemovalRow = { id: string; label: string; name: string; pressed: boolean; status: string; onToggle: () => void; /** Só quando o Gestor informou as fatias. */ portions?: { count: number; total: number; set: (next: number) => void } };

/** Lista de ingredientes (pranchas ER03/O3): nome, situação e "Retirar". Curta; o que foi retirado continua visível. */
export function RemovalList({ rows }: { rows: RemovalRow[] }) {
  const [all, setAll] = useState(false);
  return <div className={styles.removals}>
    {rows.filter((row, index) => all || rows.length <= 4 || index < 3 || row.pressed).map((row) => row.portions ? <div className={styles.portionRow} role="group" aria-label={row.label} key={row.id}>
      <span><strong>{row.name}</strong><small aria-live="polite">{row.status}</small></span>
      <DflQuantity value={<b>{row.portions.count}</b>} less={{ label: `Devolver uma fatia de ${row.name}`, disabled: row.portions.count === 0, onClick: () => row.portions!.set(row.portions!.count - 1) }} more={{ label: `Retirar uma fatia de ${row.name}`, disabled: row.portions.count >= row.portions.total, onClick: () => row.portions!.set(row.portions!.count + 1) }} />
    </div> : <button type="button" key={row.id} aria-label={row.label} aria-pressed={row.pressed} onClick={row.onToggle}>
      <span><strong>{row.name}</strong><small>{row.status}</small></span><em aria-hidden="true">{row.pressed ? "Desfazer" : "Retirar"}</em>
    </button>)}
    {rows.length > 4 && <button type="button" className={styles.removalsMore} aria-expanded={all} onClick={() => setAll((current) => !current)}>{all ? "Mostrar menos" : "Ver todos os ingredientes"}<ChevronDown size={15} aria-hidden="true" /></button>}
  </div>;
}

const capital = (text: string) => text.charAt(0).toLocaleUpperCase("pt-BR") + text.slice(1);

/** Retiradas por lanche (pranchas ER04/ER18/O4): recolhidas; "Em todos" ou um lanche de cada vez. As chaves são "lanche:ingrediente". */
export type UnitExtra = { id: string; name: string; price: string; loose: boolean };
type Extras = { options: (unit: ComboUnit) => UnitExtra[]; full: boolean; onPlace: (unit: number, addonId: string) => void; onTake: (unit: number, addonId: string) => void };

/** Chave "lanche:+adicional" guarda o que entra; "lanche:ingrediente" o que sai. */
export function ComboRemovals({ units, removed, onChange, combos, extras }: { units: ComboUnit[]; removed: string[]; onChange: (next: string[]) => void; combos: number; extras?: Extras }) {
  const [tab, setTab] = useState(0);
  const [open, setOpen] = useState(removed.length > 0);
  const current = units.find((unit) => unit.unit === tab);
  const options = current ? current.removable : [...new Map(units.flatMap((unit) => unit.removable).map((item) => [item.id, item])).values()];
  const keysFor = (id: string) => (current ? [current] : units).filter((unit) => unit.removable.some((item) => item.id === id)).map((unit) => `${unit.unit}:${id}`);
  const toggle = (id: string) => { const keys = keysFor(id); const all = keys.every((key) => removed.includes(key)); onChange(all ? removed.filter((key) => !keys.includes(key)) : [...removed, ...keys.filter((key) => !removed.includes(key))]); };
  const count = (unit: number) => removed.filter((key) => key.startsWith(`${unit}:`)).length;
  const added = removed.filter((key) => key.includes(":+")).length;
  const gone = removed.length - added;
  const summary = [gone ? `${gone} ${gone === 1 ? "retirada" : "retiradas"}` : "", added ? `${added} ${added === 1 ? "adicional a mais" : "adicionais a mais"}` : ""].filter(Boolean).join(" · ");
  // Resumo por lanche, separando o que entra do que sai (mesmas escolhas que vão no pedido).
  const changes = units.flatMap((unit) => {
    const added = (extras?.options(unit) ?? []).flatMap((item) => { const times = removed.filter((key) => key === `${unit.unit}:+${item.id}`).length; return times ? [times > 1 ? `${times}× ${item.name}` : item.name] : []; });
    const without = unit.removable.filter((item) => removed.includes(`${unit.unit}:${item.id}`)).map((item) => item.label.toLocaleLowerCase("pt-BR"));
    return added.length || without.length ? [{ unit, added, without }] : [];
  });
  return <section className={styles.section}>
    <button type="button" className={styles.unitDisclosure} aria-expanded={open} onClick={() => setOpen((value) => !value)}>
      <SlidersHorizontal size={20} aria-hidden="true" /><span><strong>Personalizar cada lanche</strong><small>{summary || (extras ? "Retiradas e adicionais individuais" : "Retiradas de um lanche por vez")}{combos > 1 ? `. Vale para os ${combos} combos` : ""}</small></span><ChevronDown size={18} aria-hidden="true" data-open={open} />
    </button>
    {changes.length > 0 && <ul className={styles.unitSummary} aria-label="Resumo por lanche">{changes.map(({ unit, added, without }) => <li key={unit.unit}>
      <strong>Lanche {unit.unit} · {unit.name}</strong>
      {added.length > 0 && <span data-kind="add">Adicionado: {added.join(", ")}</span>}
      {without.length > 0 && <span data-kind="remove">Sem: {without.join(", ")}</span>}
    </li>)}</ul>}
    {open && <>
      <div className={styles.unitTabs} role="group" aria-label="Escolha o lanche">
        <button type="button" aria-pressed={!current} onClick={() => setTab(0)}>Em todos</button>
        {units.map((unit) => <button type="button" key={unit.unit} aria-pressed={tab === unit.unit} onClick={() => setTab(unit.unit)}>Lanche {unit.unit}{count(unit.unit) ? <i aria-label={`${count(unit.unit)} mudanças`}>{count(unit.unit)}</i> : null}</button>)}
      </div>
      {current && <p className={styles.unitName}>{current.name}</p>}
      {options.length > 0 && <h4 className={styles.unitHeading}>Retirar ingredientes</h4>}
      {options.length ? <RemovalList key={tab} rows={options.map((item) => {
        const keys = keysFor(item.id); const pressed = keys.every((key) => removed.includes(key)); const some = !pressed && keys.some((key) => removed.includes(key));
        const only = !current && keys.length < units.length ? (keys.length === 1 ? " · só 1 lanche leva" : ` · ${keys.length} lanches levam`) : "";
        return { id: item.id, label: `Sem ${item.label.toLocaleLowerCase("pt-BR")}`, name: capital(item.label), pressed, status: pressed ? "Retirado" : some ? "Retirado em parte dos lanches" : `Mantido${only}`, onToggle: () => toggle(item.id) };
      })} /> : <p className={styles.unitName}>Este lanche não tem ingrediente para retirar.</p>}
      {current && extras && extras.options(current).length > 0 && <h4 className={styles.unitHeading}>Adicionar neste lanche</h4>}
      {current && extras && extras.options(current).length > 0 && <div className={styles.removals} role="group" aria-label={`Acrescentar no lanche ${current.unit}`} data-add="true">
        {extras.options(current).map((item) => { const on = removed.includes(`${current.unit}:+${item.id}`); return <button type="button" key={item.id} aria-pressed={on} disabled={!on && !item.loose && extras.full} aria-label={on ? `Remover o adicional ${item.name} do lanche ${current.unit}` : `Adicionar ${item.name} no lanche ${current.unit}`} onClick={() => on ? extras.onTake(current.unit, item.id) : extras.onPlace(current.unit, item.id)}>
          <span><strong>{item.name}</strong><small>{on ? "Adicionado neste lanche" : item.loose ? "Já está no pedido" : `+ ${item.price}`}</small></span><em aria-hidden="true">{on ? "Desfazer" : "Adicionar"}</em>
        </button>; })}
      </div>}
    </>}
  </section>;
}
