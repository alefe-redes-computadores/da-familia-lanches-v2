"use client";
import { DflButton } from "@/components/ui/DflButton";
import { useEffect, useState } from "react";
import { Check, Minus, Undo2, AlertCircle, X, Info } from "lucide-react";
import { useUIStore } from "@/store/ui";
import styles from "./CartToast.module.css";
export function CartToast({placement="global"}:{placement?:"global"|"cart"|"product-details"}={}) {
  const toast = useUIStore((s) => s.cartToast);
  const hide = useUIStore((s) => s.hideCartToast);
  const [interacting, setInteracting] = useState(false);
  const activeModal=useUIStore(s=>s.activeModal);
  const assistOpen=useUIStore(s=>s.assistOpen);
  const visible=placement==="global"?!activeModal&&!assistOpen:activeModal===placement;
  useEffect(() => { if (!toast || interacting || !visible) return; const id = window.setTimeout(() => { if (useUIStore.getState().cartToast === toast) hide(); }, toast.onAction ? 9000 : 3000); return () => window.clearTimeout(id); }, [toast, hide, interacting,visible]);
  if (!toast||!visible) return null;
  const Icon = toast.kind === "remove" ? Minus : toast.kind === "restore" ? Undo2 : toast.kind === "warning" ? AlertCircle : toast.kind === "info" ? Info : Check;
  return <div className={placement==="global"?styles.host:styles.inlineHost}><div className={styles.toast} data-tone={toast.kind ?? "info"} data-dfl-theme-toast="true" data-dfl-theme-surface="true"
    onMouseEnter={() => setInteracting(true)} onMouseLeave={() => setInteracting(false)}
    onFocusCapture={() => setInteracting(true)}
    onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setInteracting(false); }}><div className={styles.icon} aria-hidden="true"><Icon size={19} strokeWidth={2.3}/></div><div className={styles.copy} role="status" aria-atomic="true"><strong>{toast.title}</strong>{toast.message && <span>{toast.message}</span>}</div>{toast.actionLabel && toast.onAction && <DflButton variant="primary" className={styles.action} onClick={() => { const fn = toast.onAction; hide(); fn?.(); }}>{toast.actionLabel}</DflButton>}<DflButton variant="icon" className={styles.close} aria-label="Fechar aviso" onClick={hide}><X size={19} aria-hidden="true"/></DflButton></div></div>;
}
// DFL-R32-TOAST-TIMER
