"use client";

import { ChevronDown, History, RefreshCw, ShoppingBag } from "lucide-react";
import { BaoAnswer, BaoLeftover, BaoPrimary, BaoQuiet } from "./BaoKit";
import styles from "./BaoKit.module.css";

const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const PEOPLE = ["", "uma pessoa", "duas pessoas", "três pessoas", "quatro pessoas", "cinco pessoas", "seis pessoas"];

/** Retomada (GOLD 30): um foco só, síntese expansível com valores da última vez e aviso de que serão conferidos. */
export function BaoResume({ age, people, budget, total, items, onResume, onDiscard }: {
  age: string; people: number | null; budget: number | null; /** Total visto na época, ainda não revalidado. */ total: number; items: string[];
  onResume: () => void; onDiscard: () => void;
}) {
  const left = budget === null ? null : Math.round((budget - total) * 100) / 100;
  const list = items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} e ${items[items.length - 1]}`;
  return <div className={styles.resume} data-bao-resume>
    <BaoAnswer title="Vamos continuar de onde paramos?" lead={<>{age}, montamos uma combinação{people ? <> para <strong>{PEOPLE[people] ?? `${people} pessoas`}</strong></> : null}.</>} />
    <details className={styles.summary} open>
      <summary><span className={styles.tile}><History size={20} aria-hidden="true" /></span><span><strong>Sua última simulação</strong><small>{[people ? (people === 1 ? "1 pessoa" : `${people} pessoas`) : "", age].filter(Boolean).join(" · ")}</small></span><ChevronDown size={18} aria-hidden="true" /></summary>
      <dl className={styles.figures}>{budget !== null ? <div><dt>Orçamento</dt><dd>{money(budget)}</dd></div> : null}<div><dt>Último total</dt><dd>{money(total)}</dd></div></dl>
      {left !== null && left >= 0 ? <BaoLeftover label="Valor restante" value={money(left)} used={budget! > 0 ? total / budget! : 0} /> : null}
      {list ? <p><ShoppingBag size={16} aria-hidden="true" />{list}</p> : null}
    </details>
    <p className={styles.check}><RefreshCw size={16} aria-hidden="true" />Vou conferir os preços e a disponibilidade antes de continuar.</p>
    <BaoPrimary onClick={onResume}>Continuar minha simulação</BaoPrimary>
    <BaoQuiet onClick={onDiscard}>Começar uma nova compra</BaoQuiet>
  </div>;
}
