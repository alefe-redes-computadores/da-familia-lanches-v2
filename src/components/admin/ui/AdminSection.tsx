"use client";
import type { ReactNode } from "react";
import styles from "./AdminSection.module.css";

/** Peças do padrão aprovado do Admin: seção sem caixa, pílulas de escolha e resumo do que foi configurado. */
export function AdminSection({ title, aside, hint, children }: { title: string; aside?: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return <section className={styles.section}>
    <header className={styles.head}><h3>{title}</h3>{aside && <span className={styles.aside}>{aside}</span>}</header>
    {hint && <p className={styles.hint}>{hint}</p>}
    {children}
  </section>;
}

export function AdminPills<T extends string | number>({ label, options, value, onChange }: { label: string; options: ReadonlyArray<readonly [T, string]>; value: T; onChange: (next: T) => void }) {
  return <div className={styles.pillsField}>
    <span>{label}</span>
    <div className={styles.pills} role="group" aria-label={label}>{options.map(([key, text]) => <button type="button" key={key} aria-pressed={value === key} onClick={() => onChange(key)}>{text}</button>)}</div>
  </div>;
}

export function AdminSummary({ icon, label, value, detail }: { icon: ReactNode; label: string; value: string; detail: string }) {
  return <div className={styles.summary}>
    <span className={styles.summaryIcon} aria-hidden="true">{icon}</span>
    <div><small>{label}</small><strong>{value}</strong><small>{detail}</small></div>
  </div>;
}
