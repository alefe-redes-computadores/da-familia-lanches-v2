"use client";
import type { ReactNode } from "react";
import styles from "./AdminControls.module.css";

/** Liga/desliga do Admin: uma linha, estado dito em palavras e controle próprio de chave. */
export function AdminSwitch({ label, detail, icon, checked, onChange, disabled }: { label: string; detail?: ReactNode; icon?: ReactNode; checked: boolean; onChange: (next: boolean) => void; disabled?: boolean }) {
  return <button type="button" role="switch" aria-checked={checked} disabled={disabled} className={styles.row} onClick={() => onChange(!checked)}>
    {icon && <span className={styles.icon} aria-hidden="true">{icon}</span>}
    <span className={styles.copy}><b>{label}</b>{detail && <small>{detail}</small>}</span>
    <span className={styles.track} aria-hidden="true" />
  </button>;
}
