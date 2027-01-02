"use client";
import { useEffect, useRef } from "react";
import { useUIStore } from "@/store/ui";

/** Voltar do aparelho fecha a sacola, o item, o checkout ou o Bão, sem sair da página.
 * Uma única entrada de histórico enquanto houver algo aberto; o menu fica fora porque dele se navega. */
export function useOverlayBackButton() {
  const open = useUIStore((state) => state.assistOpen || Boolean(state.activeModal && state.activeModal !== "menu"));
  const unwinding = useRef(false);
  useEffect(() => {
    const onPop = () => {
      if (unwinding.current) { unwinding.current = false; if (isOpen()) push(); return; }
      const state = useUIStore.getState();
      if (state.activeModal && state.activeModal !== "menu") state.closeModal();
      else if (state.assistOpen) state.closeAssist();
      // Fechar o item pode reabrir o Bão: ele continua protegido pelo voltar.
      if (isOpen()) push();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  useEffect(() => {
    if (open) { if (!unwinding.current) push(); }
    else if (window.history.state?.dflOverlay) { unwinding.current = true; window.history.back(); }
  }, [open]);
}
function isOpen() { const state = useUIStore.getState(); return state.assistOpen || Boolean(state.activeModal && state.activeModal !== "menu"); }
function push() { if (!window.history.state?.dflOverlay) window.history.pushState({ ...window.history.state, dflOverlay: true }, ""); }
