import { Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import styles from "./BaoNote.module.css";

/** A voz do Bão: selo próprio, nome e balão suave. Uma manifestação por necessidade, nunca um alerta renomeado. */
export function BaoNote({ children, tone = "dark", title = "Bão" }: { children: ReactNode; tone?: "dark" | "light"; title?: string }) {
  return (
    <div className={styles.note} data-tone={tone}>
      <span className={styles.mark} aria-hidden="true"><Sparkles size={15} /></span>
      <div className={styles.bubble}><span className={styles.name}>{title}</span><div className={styles.text}>{children}</div></div>
    </div>
  );
}
