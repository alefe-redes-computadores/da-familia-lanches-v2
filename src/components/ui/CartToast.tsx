"use client";
import { DflToast } from "@/components/ui/DflToast";
import { useEffect, useState } from "react";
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
  useEffect(()=>{setInteracting(false)},[toast,visible]);
  if (!toast||!visible) return null;
  return <div className={placement==="global"?styles.host:styles.inlineHost}><DflToast tone={toast.kind??"info"} title={toast.title} message={toast.message} actionLabel={toast.actionLabel} onAction={toast.onAction?()=>{const fn=toast.onAction;hide();fn?.()}:undefined} onClose={hide} onInteractionChange={setInteracting} className={styles.toast}/></div>;
}
// DFL-R32-TOAST-TIMER
