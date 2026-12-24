"use client";
import { DflButton } from "@/components/ui/DflButton";

import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";
import styles from "./ModalBase.module.css";
import { acquireCommerceScrollLock } from "@/lib/commerceScrollLock";

type Props = {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
  initialFocus?: string;
  /** Título em uma linha com reticências (nomes longos de produto). */
  compactTitle?: boolean;
  /** "light" (padrão): cabeçalho claro e leve para modais de conteúdo. "dark": para modais de corpo escuro (ex.: Meus pedidos). "brand": barra amarela, reservada a momentos de celebração. */
  tone?: "light" | "dark" | "brand";
  /** Corpo escuro para painéis desenhados no tema escuro. */
  surface?: "dark";
};

export function ModalBase({ title, children, onClose, initialFocus, compactTitle, tone, surface }: Props) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const lock=acquireCommerceScrollLock(document);
    const dialog = dialogRef.current;
    const preferred=initialFocus?dialog?.querySelector<HTMLElement>(initialFocus):null;
    (preferred??dialog)?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if(!lock.isTop())return;
      if (event.key === "Escape") {
        event.preventDefault();
        closeRef.current();
      } else if (event.key === "Tab" && dialog) {
        const focusables = Array.from(dialog.querySelectorAll<HTMLElement>(
          'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex]:not([tabindex="-1"])'
        )).filter(el => el.getClientRects().length > 0);
        if (!focusables.length) { event.preventDefault(); dialog.focus(); return; }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (!dialog.contains(document.activeElement)) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        } else if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
          event.preventDefault(); last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault(); first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      const wasTop=lock.isTop();
      lock.release();
      if (wasTop&&previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  return (
    <div className={styles.root}>
      <button
        className={styles.backdrop}
        type="button"
        aria-label="Fechar"
        tabIndex={-1}
        onClick={onClose}
      />
      <section ref={dialogRef} tabIndex={-1} className={styles.modal} data-surface={surface} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className={styles.header} data-dfl-theme-modal-header="true" data-tone={tone ?? "light"}>
          <strong className={styles.title} data-compact={compactTitle ? "true" : undefined} id={titleId}>{title}</strong>
          <DflButton variant="icon" surface="gold" className={styles.close} onClick={onClose} aria-label="Fechar janela"><X size={22} aria-hidden="true"/></DflButton>
        </header>
        <div className={styles.body}>{children}</div>
      </section>
    </div>
  );
}

// DFL-R29-MODAL-A11Y

// DFL-R30-MODAL-FOCUS
