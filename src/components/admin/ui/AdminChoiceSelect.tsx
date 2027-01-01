"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, X } from "lucide-react";
import styles from "./AdminChoiceSelect.module.css";
import { acquireCommerceScrollLock } from "@/lib/commerceScrollLock";

export type AdminChoiceOption<T extends string = string> = Readonly<{
  value: T;
  label: string;
  group?: string;
  disabled?: boolean;
}>;

type Props<T extends string> = {
  label: string;
  value: T;
  options: ReadonlyArray<AdminChoiceOption<T>>;
  onChange: (value: T) => void;
  disabled?: boolean;
  /** Mostra um campo de busca na lista (útil quando há muitas opções). */
  searchable?: boolean;
  searchPlaceholder?: string;
};

const fold = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** DFL R292: escolha acessivel via bottom sheet; nao altera dados ate o onChange. */
export function AdminChoiceSelect<T extends string>({ label, value, options, onChange, disabled = false, searchable = false, searchPlaceholder = "Buscar" }: Props<T>) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLElement>(null);
  const chosen = useRef<HTMLButtonElement>(null);
  const active = options.find(option => option.value === value);
  const needle = fold(query.trim());
  const shown = searchable && needle ? options.filter(option => fold(option.label).includes(needle) || fold(option.group ?? "").includes(needle)) : options;

  useEffect(() => {
    if (!open) return;
    const lock = acquireCommerceScrollLock(document);
    const frame = window.requestAnimationFrame(() => {
      (chosen.current ?? sheet.current?.querySelector<HTMLButtonElement>('[data-choice-option="true"]') ?? sheet.current)?.focus({ preventScroll: true });
    });
    return () => {
      window.cancelAnimationFrame(frame);
      const wasTop = lock.isTop();
      lock.release();
      setQuery("");
      if (wasTop) trigger.current?.focus({ preventScroll: true });
    };
  }, [open]);

  const keys = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); setOpen(false); return; }
    const buttons = Array.from(sheet.current?.querySelectorAll<HTMLButtonElement>('[data-choice-option="true"]:not(:disabled)') ?? []);
    if ((event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Home" || event.key === "End") && buttons.length) {
      event.preventDefault();
      const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const target = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : event.key === "ArrowDown" ? (index + 1) % buttons.length : (index - 1 + buttons.length) % buttons.length;
      buttons[target]?.focus();
      buttons[target]?.scrollIntoView({ block: "nearest" });
    }
    if (event.key === "Tab" && sheet.current) {
      event.stopPropagation();
      const focusable = Array.from(sheet.current.querySelectorAll<HTMLElement>('button:not([disabled]),input'));
      if (!focusable.length) return;
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
  };

  return <div className={styles.root}>
    <button ref={trigger} type="button" className={styles.trigger} disabled={disabled} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(true)}>
      <span>{label}</span><strong>{active?.label ?? (value || "Selecione")}</strong><ChevronDown size={17} aria-hidden="true"/>
    </button>
    {open && createPortal(<div className={styles.overlay} onMouseDown={event => { if (event.target === event.currentTarget) setOpen(false); }}>
      <section ref={sheet} id={id} className={styles.sheet} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} onKeyDown={keys}>
        <header className={styles.head}><div><h3>{label}</h3></div><button type="button" onClick={() => setOpen(false)} aria-label="Fechar opções"><X size={20}/></button></header>
        {searchable && <div className={styles.search}><input type="search" inputMode="search" enterKeyHint="search" autoComplete="off" value={query} onChange={event => setQuery(event.target.value)} placeholder={searchPlaceholder} aria-label={`Buscar em ${label}`} /></div>}
        <div className={styles.options} role="listbox" aria-label={label}>
          {shown.map((option, index) => <div key={`${option.group ?? ''}:${option.value}`}>
            {option.group && (index === 0 || shown[index - 1]?.group !== option.group) && <p className={styles.group}>{option.group}</p>}
            <button ref={option.value === value ? chosen : undefined} data-choice-option="true" className={styles.option} role="option" aria-selected={option.value === value} type="button" disabled={option.disabled} onClick={() => { onChange(option.value); setOpen(false); }}>
              <span>{option.label}</span>{option.value === value && <Check size={19} aria-hidden="true"/>}
            </button>
          </div>)}
          {!shown.length && <p className={styles.empty}>{searchable && needle ? "Nada encontrado. Tente outro nome." : "Nenhuma opção disponível."}</p>}
        </div>
      </section>
    </div>, document.body)}
  </div>;
}
