/** Recarregar a página no meio do checkout volta para ele. Vale só na mesma aba: uma visita nova começa normal.
 * A etapa e as escolhas vêm do rascunho (checkoutDraft); aqui só se guarda que o checkout estava aberto. */
const KEY = "dfl:checkout-open";

export function rememberCheckoutOpen(open: boolean) {
  try {
    if (open) window.sessionStorage.setItem(KEY, window.location.pathname);
    else window.sessionStorage.removeItem(KEY);
  } catch { /* sem armazenamento, o checkout só não reabre sozinho */ }
}

/** Só na mesma página em que estava: abrir outra tela não traz o checkout por cima. */
export function checkoutWasOpen(): boolean {
  try { return window.sessionStorage.getItem(KEY) === window.location.pathname; } catch { return false; }
}
