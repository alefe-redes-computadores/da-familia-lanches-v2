"use client";
import { CalendarDays } from "lucide-react";
import { brazilianDate } from "@/lib/brazilianDate";
import styles from "./AdminControls.module.css";

/** Data em formato brasileiro, qualquer que seja o idioma do navegador; o calendário continua sendo o do aparelho. */
export function AdminDateField({ value, onChange, type = "date", label, disabled, min, max, placeholder }: { value: string; onChange: (value: string) => void; type?: "date" | "datetime-local"; label: string; disabled?: boolean; min?: string; max?: string; placeholder?: string }) {
  const shown = brazilianDate(value);
  return <span className={styles.date} data-empty={!shown} data-disabled={disabled}>
    <span aria-hidden="true">{shown || placeholder || (type === "date" ? "Selecionar data" : "Selecionar data e hora")}</span>
    <CalendarDays size={18} aria-hidden="true" />
    <input type={type} lang="pt-BR" aria-label={label} value={value} min={min} max={max} disabled={disabled} onChange={(event) => onChange(event.target.value)} onClick={(event) => { try { event.currentTarget.showPicker(); } catch { /* navegador sem showPicker abre sozinho */ } }} />
  </span>;
}
