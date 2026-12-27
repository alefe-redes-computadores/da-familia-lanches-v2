"use client";
import { Fragment, useState, type ReactNode } from "react";
import { CircleCheck, Plus, Sandwich } from "lucide-react";
import type { Addon } from "@/data/addons";
import type { ComboUnit } from "@/lib/comboRemovals";
import { unitAccepts } from "@/lib/comboRemovals";
import { dropLoosePortions, eligibleUnits, loosePortions, portionsOf, portionsOn, setEveryUnit, setPortions, type ComboChoice } from "@/lib/comboPlacement";
import { DflQuantity } from "@/components/ui/form/DflQuantity";
import { DflSegmented } from "@/components/ui/form/DflForm";
import { haptic } from "@/lib/haptics";
import styles from "./ComboAddons.module.css";

const money = (value: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
const portions = (count: number) => `${count} ${count === 1 ? "porção" : "porções"}`;

/** Adicionais do combo: o cliente toca no lanche que recebe. Nenhuma porção entra sem destino. */
export function ComboAddons({ units, addons, choice, max, onChange, onLimit, note }: {
  units: ComboUnit[]; addons: Addon[]; choice: ComboChoice; max: number; onChange: (next: ComboChoice) => void; onLimit: () => void;
  /** Fala do Bão, logo abaixo da última escolha. */
  note?: ReactNode;
}) {
  const [open, setOpen] = useState<string[]>([]);
  const [modes, setModes] = useState<Record<string, "some" | "all">>({});
  // Lanches iguais cabem em quadros; produtos diferentes precisam do nome em cada linha.
  const mixed = new Set(units.map((unit) => unit.productId)).size > 1;
  const apply = (next: ComboChoice | null) => { if (!next) { haptic("error"); onLimit(); return; } haptic("step"); onChange(next); };

  const lastChosen = [...addons].reverse().find((addon) => portionsOf(choice, addon.id) > 0)?.id;

  return <div className={styles.list}>{addons.map((addon) => {
    const count = portionsOf(choice, addon.id), eligible = eligibleUnits(units, addon.id);
    if (!eligible.length) return null;
    const loose = loosePortions(choice, addon.id), name = addon.name, lower = name.toLocaleLowerCase("pt-BR");
    const per = eligible.map((unit) => portionsOn(choice.keys, unit.unit, addon.id));
    const even = per[0] > 0 && per.every((value) => value === per[0]) && !loose;
    const mode = modes[addon.id] ?? (even && eligible.length > 1 ? "all" : "some");
    const expanded = count > 0 || open.includes(addon.id);
    const chosen = units.filter((unit) => portionsOn(choice.keys, unit.unit, addon.id) > 0);
    const full = choice.ids.length >= max && !loose;
    const stepper = (unit: ComboUnit) => {
      const here = portionsOn(choice.keys, unit.unit, addon.id), accepts = unitAccepts(unit, addon.id);
      return <DflQuantity value={<b aria-live="polite" aria-label={`${portions(here)} de ${lower} no lanche ${unit.unit}`}>{here}</b>}
        less={{ label: `Tirar ${lower} do lanche ${unit.unit}`, disabled: !here, onClick: () => apply(setPortions(units, choice, unit.unit, addon.id, here - 1, max)) }}
        more={{ label: `Colocar ${lower} no lanche ${unit.unit}`, disabled: !accepts || full, onClick: () => apply(setPortions(units, choice, unit.unit, addon.id, here + 1, max)) }} />;
    };
    return <Fragment key={addon.id}><div className={styles.addon} data-combo-addon={addon.id} data-count={count} data-open={expanded}>
      {!expanded ? <button type="button" className={styles.collapsed} aria-label={`Escolher onde vai ${lower}`} onClick={() => setOpen((current) => [...current, addon.id])}>
        <span className={styles.label}><strong>{name}</strong><small>+ {money(addon.price)} por porção</small></span>
        <i aria-hidden="true"><Plus size={18} /></i>
      </button> : <div className={styles.head}>
        <span className={styles.label}><strong>{name}</strong><small>+ {money(addon.price)} por porção</small></span>
        {count > 0 ? <b>{portions(count)}</b> : <button type="button" className={styles.text} onClick={() => setOpen((current) => current.filter((id) => id !== addon.id))}>Fechar</button>}
      </div>}
      {expanded && <>
        {eligible.length > 1 && <DflSegmented label={`Quantos lanches levam ${lower}`} value={mode} onChange={(next) => {
          setModes((current) => ({ ...current, [addon.id]: next }));
          if (next === "all") apply(setEveryUnit(units, choice, addon.id, Math.max(1, ...per), max));
        }} options={[{ value: "some", title: "Alguns lanches" }, { value: "all", title: `Todos os ${eligible.length}` }]} />}
        {loose > 0 && <p className={styles.loose} role="status" data-loose={loose}>
          <span>{loose === 1 ? "1 porção ainda sem lanche. Toque em quem recebe." : `${loose} porções ainda sem lanche. Toque em quem recebe.`}</span>
          <button type="button" className={styles.text} onClick={() => apply(dropLoosePortions(choice, addon.id))}>Retirar</button>
        </p>}
        {mode === "all" && eligible.length > 1 && !loose ? <div className={styles.row}>
          <span className={styles.label}><strong>Em cada lanche</strong><small>{portions(count)} no total</small></span>
          <DflQuantity value={<b aria-live="polite" aria-label={`${portions(Math.min(...per))} de ${lower} em cada lanche`}>{Math.min(...per)}</b>}
            less={{ label: `Tirar uma porção de ${lower} de cada lanche`, disabled: !count, onClick: () => apply(setEveryUnit(units, choice, addon.id, Math.max(0, Math.min(...per) - 1), max)) }}
            more={{ label: `Colocar uma porção de ${lower} em cada lanche`, disabled: choice.ids.length + eligible.length > max, onClick: () => apply(setEveryUnit(units, choice, addon.id, Math.min(...per) + 1, max)) }} />
        </div> : mixed ? <ul className={styles.rows} aria-label={`Em quais lanches vai ${lower}`}>{units.map((unit) => <li key={unit.unit} className={styles.row} data-unit={unit.unit} data-on={portionsOn(choice.keys, unit.unit, addon.id) > 0}>
          <i aria-hidden="true"><Sandwich size={18} /></i>
          <span className={styles.label}><strong>{unit.name}</strong><small>Lanche {unit.unit}{unitAccepts(unit, addon.id) ? "" : ` · não leva ${lower}`}</small></span>
          {unitAccepts(unit, addon.id) && stepper(unit)}
        </li>)}</ul> : <>
          <p className={styles.question}>Em quais lanches você quer {lower}?</p>
          <div className={styles.tiles} role="group" aria-label={`Em quais lanches vai ${lower}`}>{units.map((unit) => {
            const here = portionsOn(choice.keys, unit.unit, addon.id), accepts = unitAccepts(unit, addon.id);
            return <button type="button" key={unit.unit} data-unit={unit.unit} aria-pressed={here > 0} disabled={!accepts || (!here && full)}
              onClick={() => apply(setPortions(units, choice, unit.unit, addon.id, loose ? here + 1 : here ? 0 : 1, max))}>
              {here ? <CircleCheck size={20} aria-hidden="true" /> : <Sandwich size={20} aria-hidden="true" />}
              <strong>Lanche {unit.unit}</strong>
              <small>{here ? `${here}× ${lower}` : accepts ? "Original" : "Não leva"}</small>
            </button>;
          })}</div>
          {chosen.length > 0 && <p className={styles.subtitle}>Quantidade por lanche</p>}
          {chosen.length > 0 && <ul className={styles.rows} aria-label={`Quantidade de ${lower} por lanche`}>{chosen.map((unit) => <li key={unit.unit} className={styles.row}>
            <span className={styles.label}><strong>Lanche {unit.unit}</strong><small>{unit.name} · {name}</small></span>{stepper(unit)}
          </li>)}</ul>}
        </>}
        {count > 0 && <p className={styles.total}>
          <span>{mixed ? `${portions(count)} em ${chosen.length} ${chosen.length === 1 ? "lanche" : "lanches"}` : `${chosen.length} de ${units.length} lanches levam ${lower}`}</span><b>+ {money(addon.price * count)}</b>
        </p>}
      </>}
    </div>{addon.id === lastChosen && note}</Fragment>;
  })}</div>;
}
