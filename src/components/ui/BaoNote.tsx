import { ArrowRight, ChevronRight, Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import styles from "./BaoNote.module.css";

type Props = { children: ReactNode; tone?: "dark" | "light"; headline?: string; tag?: string; action?: { label: string; onClick: () => void; disabled?: boolean } };

/** Presença curta: uma linha tocável. */
export function BaoHint({ children, onClick, tone = "dark" }: { children: ReactNode; onClick: () => void; tone?: "dark" | "light" }) {
  return <button type="button" className={styles.hint} data-tone={tone} onClick={onClick}>
    <Sparkles size={18} aria-hidden="true" /><span>{children}</span><ChevronRight size={18} aria-hidden="true" />
  </button>;
}

/** A voz do Bão: selo próprio, nome e balão suave. Uma manifestação por necessidade, nunca um alerta renomeado. */
export function BaoNote({ children, tone = "dark", headline, tag, action }: Props) {
  return (
    <div className={styles.note} data-tone={tone} role={tag ? "status" : undefined}>
      <span className={styles.mark} aria-hidden="true"><Sparkles size={15} /></span>
      <div className={styles.bubble}>
        <span className={styles.name}>Bão{tag && <em>{tag}</em>}</span>
        {headline && <strong className={styles.headline}>{headline}</strong>}
        <div className={styles.text}>{children}</div>
        {action && <button type="button" className={styles.action} disabled={action.disabled} onClick={action.onClick}>{action.label}<ArrowRight size={16} aria-hidden="true" /></button>}
      </div>
    </div>
  );
}
