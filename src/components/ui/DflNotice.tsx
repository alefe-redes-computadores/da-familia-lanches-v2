"use client";
import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info, TriangleAlert } from "lucide-react";
import { DflButton } from "./DflButton";
import styles from "./DflNotice.module.css";

export type DflNoticeTone = "error" | "success" | "warning" | "info";
type Props = {
  tone: DflNoticeTone;
  title?: string;
  children?: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  surface?: "light" | "dark";
  className?: string;
};

const ICONS = { error: AlertTriangle, success: CheckCircle2, warning: TriangleAlert, info: Info } as const;

/** UM aviso inline para todo o produto: erro/atenção falam com leitor de tela na hora (alert); sucesso/info avisam sem interromper (status). */
export function DflNotice({ tone, title, children, actionLabel, onAction, surface = "light", className }: Props) {
  const Icon = ICONS[tone];
  return (
    <div className={[styles.notice, className].filter(Boolean).join(" ")} data-dfl-notice={tone} data-surface={surface} role={tone === "error" || tone === "warning" ? "alert" : "status"}>
      <span className={styles.icon} aria-hidden="true"><Icon size={18} strokeWidth={2.2} /></span>
      <span className={styles.copy}>{title && <strong>{title}</strong>}{children && <span>{children}</span>}</span>
      {actionLabel && onAction && <DflButton variant="secondary" surface={surface} className={styles.action} onClick={onAction}>{actionLabel}</DflButton>}
    </div>
  );
}
