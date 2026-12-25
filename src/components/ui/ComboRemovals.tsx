"use client";
import { useState } from "react";
import { Check } from "lucide-react";
import type { ComboUnit } from "@/lib/comboRemovals";
import styles from "./ProductDetailsModal.module.css";

/** Retiradas por lanche (pranchas ER04/ER18): "Em todos" ou um lanche de cada vez. As chaves são "lanche:ingrediente". */
export function ComboRemovals({ units, removed, onChange, combos }: { units: ComboUnit[]; removed: string[]; onChange: (next: string[]) => void; combos: number }) {
  const [tab, setTab] = useState(0);
  const current = units.find((unit) => unit.unit === tab);
  const options = current ? current.removable : [...new Map(units.flatMap((unit) => unit.removable).map((item) => [item.id, item])).values()];
  const keysFor = (id: string) => (current ? [current] : units).filter((unit) => unit.removable.some((item) => item.id === id)).map((unit) => `${unit.unit}:${id}`);
  const toggle = (id: string) => { const keys = keysFor(id); const all = keys.every((key) => removed.includes(key)); onChange(all ? removed.filter((key) => !keys.includes(key)) : [...new Set([...removed, ...keys])]); };
  const count = (unit: number) => removed.filter((key) => key.startsWith(`${unit}:`)).length;
  return <section className={styles.section}>
    <div className={styles.sectionTitle}><div><strong>Personalizar cada lanche</strong><span>Sem mudar o preço{combos > 1 ? `. Vale para os ${combos} combos` : ""}</span></div></div>
    <div className={styles.unitTabs} role="group" aria-label="Escolha o lanche">
      <button type="button" aria-pressed={!current} onClick={() => setTab(0)}>Em todos</button>
      {units.map((unit) => <button type="button" key={unit.unit} aria-pressed={tab === unit.unit} onClick={() => setTab(unit.unit)}>Lanche {unit.unit}{count(unit.unit) ? <i aria-label={`${count(unit.unit)} retirados`}>{count(unit.unit)}</i> : null}</button>)}
    </div>
    {current && <p className={styles.unitName}>{current.name}</p>}
    {options.length ? <div className={styles.removals}>{options.map((item) => { const keys = keysFor(item.id); const pressed = keys.every((key) => removed.includes(key)); const some = !pressed && keys.some((key) => removed.includes(key));
      return <button type="button" key={item.id} aria-pressed={pressed} onClick={() => toggle(item.id)}><i aria-hidden="true">{pressed && <Check size={14} strokeWidth={3} />}</i>Sem {item.label.toLocaleLowerCase("pt-BR")}{some ? <small>em parte dos lanches</small> : !current && keys.length < units.length ? <small>nos {keys.length} que levam</small> : null}</button>; })}</div>
      : <p className={styles.unitName}>Este lanche não tem ingrediente para retirar.</p>}
  </section>;
}
