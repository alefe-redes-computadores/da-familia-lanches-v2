"use client";

import type { ReactNode } from "react";
import { Check, type LucideIcon } from "lucide-react";
import { BaoIconTile } from "./BaoIcon";
import styles from "./BaoSelect.module.css";

/** Marca de seleção única do Bão: mesma forma em escolha exclusiva, múltipla e nos itens da simulação. */
export function BaoMark({ on }: { on?: boolean }) {
  return <span className={styles.mark} data-on={on ? "true" : undefined} aria-hidden="true"><Check size={13} strokeWidth={3} /></span>;
}

export type BaoSelectOption = {
  key: string;
  label: string;
  detail?: string;
  price?: string | null;
  /** Foto do produto; sem ela, o ícone da decisão. */
  media?: ReactNode;
  icon?: LucideIcon;
  /** Saída discreta ("seguir sem"): sem moldura. */
  plain?: boolean;
  disabled?: boolean;
};

/**
 * Autoridade única de seleção do Bão (AX59–AX62, GOLD 51 e 58). A área inteira é o controle; por baixo
 * continuam os `radio`/`checkbox` nativos, então teclado, foco e leitor de tela seguem iguais.
 */
export function BaoSelect({ legend, name, options, value, multiple = false, onChange, announce = false }: {
  legend: string;
  name: string;
  options: BaoSelectOption[];
  value: string | readonly string[] | undefined;
  multiple?: boolean;
  onChange?: (key: string) => void;
  /** Mostra "… selecionado" abaixo das opções. */
  announce?: boolean;
}) {
  const chosen = (key: string) => Array.isArray(value) ? value.includes(key) : value === key;
  const current = options.filter((option) => chosen(option.key));
  return <fieldset className={styles.select}>
    <legend>{legend}</legend>
    {options.map((option) => { const Icon = option.icon; return <label key={option.key} data-plain={option.plain || undefined}>
      <input type={multiple ? "checkbox" : "radio"} name={name} aria-label={[option.label, option.detail, option.price].filter(Boolean).join(", ")}
        checked={chosen(option.key)} disabled={!onChange || option.disabled} onChange={() => onChange?.(option.key)} />
      {option.media ? <span className={styles.media}>{option.media}</span> : Icon ? <BaoIconTile icon={Icon} /> : <span />}
      <span className={styles.copy}><strong>{option.label}</strong>{option.detail ? <small>{option.detail}</small> : null}{option.price ? <b>{option.price}</b> : null}</span>
      <BaoMark on={chosen(option.key)} />
    </label>; })}
    {announce && current.length > 0 ? <p className={styles.status} role="status"><Check size={14} aria-hidden="true" />{current.map((option) => option.label).join(", ")} selecionado</p> : null}
  </fieldset>;
}
