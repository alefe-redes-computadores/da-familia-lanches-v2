"use client";

import type { ReactNode } from "react";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { BaoIconTile } from "./BaoIcon";
import styles from "./BaoKit.module.css";

/**
 * Gramática das respostas do Bão (protótipos "Experience Gold"): título que responde, uma frase de apoio,
 * cartão principal, alternativa discreta, conta legível e escolhas. Cada resposta usa só o que precisa.
 */
export function BaoAnswer({ title, lead, children }: { title: ReactNode; lead?: ReactNode; children?: ReactNode }) {
  return <div className={styles.answer} role="status"><p className={styles.title} data-bao-answer>{title}</p>{lead ? <p className={styles.lead}>{lead}</p> : null}{children}</div>;
}

/** Seção complementar ("Por R$ 1,00 a mais", "Quer completar o pedido?"): nunca compete com a resposta. */
export function BaoSection({ title, icon: Icon, children }: { title: ReactNode; icon?: LucideIcon; children: ReactNode }) {
  return <section className={styles.section}><h4>{Icon ? <Icon size={18} aria-hidden="true" /> : null}{title}</h4>{children}</section>;
}

export function BaoBox({ children }: { children: ReactNode }) { return <div className={styles.box}>{children}</div>; }

export type BaoMoneyLine = { label: ReactNode; value: ReactNode; strong?: boolean; good?: boolean };
export function BaoMoney({ lines }: { lines: BaoMoneyLine[] }) {
  return <dl className={styles.money}>{lines.map((line, index) => <div key={index} data-strong={line.strong ? "true" : undefined} data-good={line.good ? "true" : undefined}><dt>{line.label}</dt><dd>{line.value}</dd></div>)}</dl>;
}

/** Barra única do Bão: orçamento (o que já foi usado) e metas (entrega grátis). */
export function BaoMeter({ percent, tone = "success", label }: { percent: number; tone?: "success" | "goal"; label?: string }) {
  return <progress className={styles.meter} data-tone={tone} max={100} value={percent} aria-label={label} aria-hidden={label ? undefined : true} />;
}

/** "Você ainda tem R$ 10,00": quanto do orçamento foi usado, sem empurrar a gastar o resto. */
export function BaoLeftover({ label, value, used, detail, over }: { label: string; value: string; used: number; detail?: string; over?: boolean }) {
  const share = Math.max(0, Math.min(100, Math.round(used * 100)));
  const state = over ? "over" : used >= 1 ? "full" : "ok";
  return <div className={styles.leftover} data-bao-leftover data-state={state}><p><span>{label}</span><strong>{value}</strong></p><BaoMeter percent={share} />{detail ? <small>{detail}</small> : null}</div>;
}

export function BaoPrimary({ children, onClick, label }: { children: ReactNode; onClick: () => void; label?: string }) {
  return <button type="button" className={styles.primary} onClick={onClick} aria-label={label}>{children}<ChevronRight size={18} aria-hidden="true" /></button>;
}

export function BaoQuiet({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return <button type="button" className={styles.quiet} onClick={onClick}>{children}</button>;
}

export type BaoChoice = { key: string; title: string; hint?: string; icon: LucideIcon; onClick: () => void };
export function BaoChoices({ question, choices, bare }: { question?: string; choices: BaoChoice[]; bare?: boolean }) {
  if (!choices.length) return null;
  return <div className={bare ? styles.bare : styles.box}>{question ? <p className={styles.question}>{question}</p> : null}
    <div className={styles.choices}>{choices.map(({ key, title, hint, icon: Icon, onClick }) => <button type="button" key={key} onClick={onClick}>
      <BaoIconTile icon={Icon} /><span><strong>{title}</strong>{hint ? <small>{hint}</small> : null}</span><ChevronRight size={20} aria-hidden="true" />
    </button>)}</div></div>;
}
