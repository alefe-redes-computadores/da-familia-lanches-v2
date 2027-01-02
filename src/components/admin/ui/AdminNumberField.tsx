"use client";
import { Minus, Plus } from "lucide-react";
import styles from "./AdminControls.module.css";

/** Número do Admin: − e + grandes no lugar das setinhas do navegador; com `prefix` (dinheiro) só o campo.
 * O campo vem primeiro no código para o toque no rótulo focar o número, nunca um botão. */
export function AdminNumberField({ value, onChange, min = 0, max, step = 1, prefix, label }: {
  value: number | string; onChange: (raw: string) => void; min?: number; max?: number; step?: number; prefix?: string; label?: string;
}) {
  const current = value === "" ? null : Number(value);
  const nudge = (direction: 1 | -1) => onChange(String(Math.min(max ?? Infinity, Math.max(min, (current ?? min - direction * step) + direction * step))));
  return <span className={styles.number} data-money={Boolean(prefix) || undefined}>
    <input type="number" inputMode={prefix ? "decimal" : "numeric"} aria-label={label} min={min} max={max} step={prefix ? 0.01 : step} value={value} onChange={(event) => onChange(event.target.value)} />
    {prefix ? <i aria-hidden="true">{prefix}</i> : <>
      <button type="button" data-side="less" aria-label={`Diminuir${label ? ` ${label}` : ""}`} disabled={current !== null && current <= min} onClick={() => nudge(-1)}><Minus size={16} aria-hidden="true" /></button>
      <button type="button" data-side="more" aria-label={`Aumentar${label ? ` ${label}` : ""}`} disabled={current !== null && max !== undefined && current >= max} onClick={() => nudge(1)}><Plus size={16} aria-hidden="true" /></button>
    </>}
  </span>;
}
