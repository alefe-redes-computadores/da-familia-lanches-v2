"use client";
import { DflButton } from "@/components/ui/DflButton";

import { AlertTriangle } from "lucide-react";
import { DflToast } from "@/components/ui/DflToast";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { haptic } from "@/lib/haptics";

export type AdminFeedbackTone = "progress" | "success" | "error" | "info";
export type AdminFeedbackInput = {
  tone: AdminFeedbackTone;
  title: string;
  message: string;
  key?: string;
  actionLabel?: string;
  onAction?: () => void;
};
type FeedbackItem = AdminFeedbackInput & { id: string; createdAt: number };
type ConfirmTone = "default" | "danger" | "warning";
export type AdminConfirmInput = {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmTone;
};
type ConfirmState = AdminConfirmInput & { resolve: (value: boolean) => void };
type AdminExperienceValue = {
  show: (input: AdminFeedbackInput) => string;
  dismiss: (idOrKey: string) => void;
  confirm: (input: AdminConfirmInput) => Promise<boolean>;
};

const Context = createContext<AdminExperienceValue | null>(null);
const makeId = () => `admin-feedback-${Date.now()}-${Math.random().toString(36).slice(2,8)}`;

export function AdminExperienceProvider({children}:{children:ReactNode}) {
  const [items,setItems]=useState<FeedbackItem[]>([]);
  const [confirmState,setConfirmState]=useState<ConfirmState|null>(null);
  const timers=useRef(new Map<string,number>());
  const itemsRef=useRef<FeedbackItem[]>([]);
  const replaceItems=useCallback((next:FeedbackItem[])=>{itemsRef.current=next;setItems(next)},[]);

  const clearTimer=useCallback((id:string)=>{
    const timer=timers.current.get(id);
    if(timer){window.clearTimeout(timer);timers.current.delete(id)}
  },[]);

  const dismiss=useCallback((idOrKey:string)=>{
    const current=itemsRef.current;
    for(const item of current)if(item.id===idOrKey||item.key===idOrKey)clearTimer(item.id);
    replaceItems(current.filter(item=>item.id!==idOrKey&&item.key!==idOrKey));
  },[clearTimer,replaceItems]);

  const resume=useCallback((id:string)=>{
    clearTimer(id);
    const item=itemsRef.current.find(x=>x.id===id);
    if(!item||item.tone==="progress")return;
    const timer=window.setTimeout(()=>dismiss(id),item.onAction?9000:item.tone==="error"?5600:4200);
    timers.current.set(id,timer);
  },[clearTimer,dismiss]);

  const show=useCallback((input:AdminFeedbackInput)=>{
    const id=makeId();
    const current=itemsRef.current;
    const next=current.filter(item=>{
      // Keyed work belongs to one operation; unrelated progress must survive.
      const sameKey=Boolean(input.key&&item.key===input.key);
      const legacyProgress=!input.key&&!item.key&&input.tone!=="progress"&&item.tone==="progress";
      const duplicate=!input.key&&!item.key&&item.tone===input.tone&&item.title===input.title&&item.message===input.message;
      return !(sameKey||legacyProgress||duplicate);
    });
    const bounded=[...next,{...input,id,createdAt:Date.now()}].slice(-3);
    for(const item of current)if(!bounded.some(x=>x.id===item.id))clearTimer(item.id);
    replaceItems(bounded);
    if(input.tone!=="progress"){
      haptic(input.tone==="error"?"error":input.tone==="success"?"success":"step");
      resume(id);
    }
    return id;
  },[clearTimer,replaceItems,resume]);

  const confirm=useCallback((input:AdminConfirmInput)=>new Promise<boolean>(resolve=>{
    setConfirmState(current=>{current?.resolve(false);return{...input,resolve}});
    haptic("step");
  }),[]);

  const finishConfirm=useCallback((result:boolean)=>{
    setConfirmState(current=>{if(current)current.resolve(result);return null});
    if(result)haptic("step");
  },[]);

  useEffect(()=>()=>{for(const timer of timers.current.values())window.clearTimeout(timer);timers.current.clear()},[]);
  useEffect(()=>{
    if(!confirmState)return;
    const previous=document.body.style.overflow;
    document.body.style.overflow="hidden";
    const key=(event:KeyboardEvent)=>{if(event.key==="Escape")finishConfirm(false)};
    window.addEventListener("keydown",key);
    return()=>{document.body.style.overflow=previous;window.removeEventListener("keydown",key)};
  },[confirmState,finishConfirm]);

  const value=useMemo(()=>({show,dismiss,confirm}),[show,dismiss,confirm]);

  return <Context.Provider value={value}>
    {children}
    <div className="adminGlobalToasts">
      {items.map(item=><DflToast key={item.id} surface="admin" className="adminGlobalToast" tone={item.tone} title={item.title} message={item.message} actionLabel={item.actionLabel}
        onAction={item.onAction?()=>{item.onAction?.();dismiss(item.id)}:undefined}
        onClose={item.tone!=="progress"?()=>dismiss(item.id):undefined}
        onInteractionChange={active=>{if(active)clearTimer(item.id);else resume(item.id)}}
        slots={{icon:"adminGlobalToastIcon",copy:"adminGlobalToastCopy",action:"adminGlobalToastAction",close:"adminGlobalToastClose"}}/>)}
    </div>
    {confirmState?<div className="adminConfirmBackdrop" onMouseDown={event=>{if(event.target===event.currentTarget)finishConfirm(false)}}>
      <section className="adminConfirmDialog" data-tone={confirmState.tone||"default"} role="alertdialog" aria-modal="true" aria-labelledby="admin-confirm-title" aria-describedby="admin-confirm-message">
        <div className="adminConfirmIcon"><AlertTriangle size={20}/></div>
        <div className="adminConfirmCopy"><strong id="admin-confirm-title">{confirmState.title}</strong><p id="admin-confirm-message">{confirmState.message}</p></div>
        <div className="adminConfirmActions">
          <DflButton variant="secondary" data-admin-action="secondary" autoFocus={confirmState.tone==="danger"||confirmState.tone==="warning"} onClick={()=>finishConfirm(false)}>{confirmState.cancelLabel||"Cancelar"}</DflButton>
          <DflButton variant={confirmState.tone==="danger"?"danger":"primary"} data-admin-action={confirmState.tone==="danger"?"danger":"primary"} autoFocus={confirmState.tone!=="danger"&&confirmState.tone!=="warning"} onClick={()=>finishConfirm(true)}>{confirmState.confirmLabel||"Confirmar"}</DflButton>
        </div>
      </section>
    </div>:null}
  </Context.Provider>
}

export function useAdminFeedback(){
  const context=useContext(Context);
  if(!context)throw new Error("useAdminFeedback precisa estar dentro de AdminExperienceProvider.");
  return{show:context.show,dismiss:context.dismiss};
}
export function useAdminConfirm(){
  const context=useContext(Context);
  if(!context)throw new Error("useAdminConfirm precisa estar dentro de AdminExperienceProvider.");
  return context.confirm;
}
