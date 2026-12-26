"use client";
import { DflToast } from "@/components/ui/DflToast";
import { useEffect, useRef, useState } from "react";
import { useUIStore, type CartToastState } from "@/store/ui";
import styles from "./CartToast.module.css";

const EXIT_MS = 220;

/** Um aviso da pilha: some sozinho (3s, ou 9s se tiver ação) com animação de saída. */
function ToastItem({ toast, paused }: { toast: CartToastState; paused: boolean }) {
  const hide = useUIStore((s) => s.hideCartToast);
  const [leaving, setLeaving] = useState(false);
  const [interacting, setInteracting] = useState(false);
  const leave = useRef<number | null>(null);
  const id = toast.id as number;
  const dismiss = () => {
    if (leave.current !== null) return;
    setLeaving(true);
    leave.current = window.setTimeout(() => hide(id), window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? 0 : EXIT_MS);
  };
  useEffect(() => {
    if (interacting || paused || leaving) return;
    const timer = window.setTimeout(dismiss, toast.onAction ? 9000 : 3000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interacting, paused, leaving, toast.onAction, id]);
  useEffect(() => () => { if (leave.current !== null) window.clearTimeout(leave.current); }, []);
  return <div className={styles.item} data-leaving={leaving ? "true" : "false"}>
    <DflToast
      tone={toast.kind ?? "info"}
      title={toast.title}
      message={toast.message}
      actionLabel={toast.actionLabel}
      onAction={toast.onAction ? () => { const fn = toast.onAction; dismiss(); fn?.(); } : undefined}
      onClose={dismiss}
      onInteractionChange={setInteracting}
    />
  </div>;
}

export function CartToast({ placement = "global" }: { placement?: "global" | "cart" | "product-details" } = {}) {
  const allToasts = useUIStore((s) => s.cartToasts);
  const activeModal = useUIStore((s) => s.activeModal);
  const assistOpen = useUIStore((s) => s.assistOpen);
  const visible = placement === "global" ? !activeModal && !assistOpen : activeModal === placement;
  // Dentro do carrinho, o atalho "Ver carrinho" é redundante (o carrinho já está aberto): só avisos que ainda informam algo.
  const toasts = placement === "cart" ? allToasts.filter((toast) => !/^Ver (sacola|carrinho)$/.test(toast.actionLabel ?? "")) : allToasts;
  if (!toasts.length || !visible) return null;
  return <div className={placement === "global" ? styles.host : styles.inlineHost} aria-live="polite">
    {toasts.map((toast) => <ToastItem key={toast.id} toast={toast} paused={false} />)}
  </div>;
}
// DFL-R32-TOAST-TIMER
