"use client";

import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex]:not([tabindex="-1"])';
const open: HTMLElement[] = [];

/** Teclado das janelas do Admin: Esc fecha, Tab não escapa para a tela de trás e o foco volta a quem abriu.
 * Só a janela de cima responde; uma confirmação aberta sobre ela tem prioridade. */
export function useDialogKeys(ref: RefObject<HTMLElement | null>, onClose: () => void, active = true) {
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);
  useEffect(() => {
    const dialog = ref.current;
    if (!active || !dialog) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    open.push(dialog);
    if (!dialog.contains(document.activeElement)) { dialog.tabIndex = -1; dialog.focus({ preventScroll: true }); }
    const onKey = (event: KeyboardEvent) => {
      // Uma folha de escolha aberta sobre a janela já tratou a tecla.
      if (event.defaultPrevented || open.at(-1) !== dialog) return;
      const other = document.activeElement?.closest('[aria-modal="true"]');
      if (other && other !== dialog) return;
      if (event.key === "Escape") { event.preventDefault(); close.current(); return; }
      if (event.key !== "Tab") return;
      const items = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((item) => item.getClientRects().length > 0);
      if (!items.length) { event.preventDefault(); return; }
      const first = items[0], last = items[items.length - 1], current = document.activeElement;
      if (!dialog.contains(current)) { event.preventDefault(); (event.shiftKey ? last : first).focus(); }
      else if (event.shiftKey && (current === first || current === dialog)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && current === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      open.splice(open.lastIndexOf(dialog), 1);
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [active, ref]);
}
