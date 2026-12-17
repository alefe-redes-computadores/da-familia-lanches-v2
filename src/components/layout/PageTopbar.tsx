import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import styles from "./PageTopbar.module.css";

type Props = {
  title: string;
  backHref?: string;
  backLabel?: string;
  /** Superfície sobre a qual o cabeçalho aparece (CX14: pares de cor semânticos). */
  tone?: "light" | "dark";
  children?: ReactNode;
};

/** VIS-CX10 — cabeçalho único de sub-páginas: voltar | título da seção | ações. Alvos de 44px. */
export function PageTopbar({ title, backHref = "/", backLabel = "Voltar ao cardápio", tone = "light", children }: Props) {
  return (
    <header className={styles.topbar} data-tone={tone} data-dfl-page-topbar="true">
      <Link href={backHref} className={styles.iconBtn} aria-label={backLabel}><ArrowLeft size={20} aria-hidden="true" /></Link>
      <strong className={styles.title}>{title}</strong>
      <div className={styles.actions}>{children}</div>
    </header>
  );
}
