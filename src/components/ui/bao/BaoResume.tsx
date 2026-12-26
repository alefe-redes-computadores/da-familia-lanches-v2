"use client";

import { ChevronRight, RefreshCw } from "lucide-react";
import { BaoAnswer, BaoLeftover, BaoPrimary, BaoQuiet } from "./BaoKit";
import { BaoIconTile } from "./BaoIcon";
import { BAO_ICON } from "./baoIcons";
import styles from "./BaoKit.module.css";

const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const PEOPLE = ["", "uma pessoa", "duas pessoas", "três pessoas", "quatro pessoas", "cinco pessoas", "seis pessoas"];

/**
 * Retomada (GOLD 30 e 74): um foco só. Os valores mostrados são os de agora, já conferidos no cardápio;
 * o que mudou desde a última vez é dito antes de continuar. Nada vai para a sacola sem o cliente.
 */
export function BaoResume({ age, people, budget, total, before, units, changes, onResume, onDrink, onDelivery, onPayment, onDiscard }: {
  age: string; people: number | null; budget: number | null; /** Total revalidado. */ total: number; /** Total visto na época. */ before: number; units: number;
  /** Itens que saíram e preços que mudaram. */ changes: string[];
  onResume: () => void; onDrink: () => void; onDelivery: () => void; onPayment: () => void; onDiscard: () => void;
}) {
  const left = budget === null ? null : Math.round((budget - total) * 100) / 100;
  const who = people ? <> para <strong>{PEOPLE[people] ?? `${people} pessoas`}</strong></> : null;
  const rows = [
    { icon: BAO_ICON.budget, title: "Sua simulação", detail: `${units === 1 ? "1 item" : `${units} itens`} · ${age.toLocaleLowerCase("pt-BR")}`, value: money(total), onClick: onResume },
    { icon: BAO_ICON.delivery, title: "Entrega", detail: "Consultar pelo endereço", onClick: onDelivery },
    { icon: BAO_ICON.card, title: "Pagamento", detail: "Ver as formas aceitas", onClick: onPayment },
  ];
  return <div className={styles.resume} data-bao-resume>
    <BaoAnswer title={changes.length ? "Vamos continuar de onde paramos?" : "Sua compra está quase pronta!"}
      lead={left !== null && left > 0 ? <>Você já tem uma combinação{who} e ainda pode aproveitar <strong>{money(left)} do seu orçamento</strong>.</> : <>Você já tem uma combinação{who}.</>} />
    {changes.length > 0 && <div className={styles.changes} role="status"><BaoIconTile icon={BAO_ICON.attention} /><p>{changes.join(" ")}{before !== total ? ` Antes o total era ${money(before)}.` : ""}</p></div>}
    <ul className={styles.steps}>{rows.map(({ icon, title, detail, value, onClick }) => <li key={title}><button type="button" onClick={onClick}>
      <BaoIconTile icon={icon} /><span><strong>{title}</strong><small>{detail}</small></span>{value ? <b>{value}</b> : <ChevronRight size={18} aria-hidden="true" />}
    </button></li>)}</ul>
    {left !== null && left >= 0 ? <BaoLeftover label="Orçamento restante" value={money(left)} used={budget! > 0 ? total / budget! : 0} detail={`${money(total)} de ${money(budget!)} · Sem entrega`} />
      : left !== null ? <BaoLeftover over label="Passou do orçamento" value={money(-left)} used={1} detail={`${money(total)} de ${money(budget!)}`} /> : null}
    <p className={styles.check}><RefreshCw size={16} aria-hidden="true" />Preços e disponibilidade conferidos agora.</p>
    <BaoPrimary onClick={onResume}>Continuar minha compra</BaoPrimary>
    <div className={styles.chipRow}>
      {units > 0 && budget !== null && <button type="button" className={styles.chip} onClick={onDrink}><BAO_ICON.drink size={16} aria-hidden="true" />Incluir bebidas</button>}
      <button type="button" className={styles.chip} onClick={onResume}><BAO_ICON.adjust size={16} aria-hidden="true" />Ajustar simulação</button>
    </div>
    <BaoQuiet onClick={onDiscard}>Começar uma nova compra</BaoQuiet>
  </div>;
}
