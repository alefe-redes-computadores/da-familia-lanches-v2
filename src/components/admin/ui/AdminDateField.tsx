"use client";
import { CalendarDays, Clock } from "lucide-react";
import { brazilianDate } from "@/lib/brazilianDate";
import styles from "./AdminControls.module.css";

/** Data e horário em formato brasileiro, qualquer que seja o idioma do navegador; o seletor continua sendo o do aparelho. */
export function AdminDateField({ value, onChange, type = "date", label, disabled, min, max, placeholder }: { value: string; onChange: (value: string) => void; type?: "date" | "datetime-local" | "time"; label: string; disabled?: boolean; min?: string; max?: string; placeholder?: string }) {
  const shown = type === "time" ? value : brazilianDate(value);
  return <span className={styles.date} data-empty={!shown} data-disabled={disabled}>
    <span aria-hidden="true">{shown || placeholder || (type === "date" ? "Selecionar data" : type === "time" ? "Selecionar horário" : "Selecionar data e hora")}</span>
    {type === "time" ? <Clock size={18} aria-hidden="true" /> : <CalendarDays size={18} aria-hidden="true" />}
    <input type={type} lang="pt-BR" aria-label={label} value={value} min={min} max={max} disabled={disabled} onChange={(event) => onChange(event.target.value)} onClick={(event) => { try { event.currentTarget.showPicker(); } catch { /* navegador sem showPicker abre sozinho */ } }} />
  </span>;
}
