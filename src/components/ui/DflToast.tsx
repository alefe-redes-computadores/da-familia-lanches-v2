"use client";
import {useRef} from "react";
import {Check,Minus,Undo2,AlertCircle,AlertTriangle,Info,LoaderCircle,X} from "lucide-react";
import {DflButton} from "./DflButton";
import styles from "./DflToast.module.css";
export type DflToastTone="add"|"remove"|"restore"|"warning"|"info"|"progress"|"success"|"error";
type Props={tone:DflToastTone;title:string;message?:string;actionLabel?:string;onAction?:()=>void;onClose?:()=>void;onInteractionChange?:(active:boolean)=>void;surface?:"commerce"|"admin";className?:string;slots?:{icon?:string;copy?:string;action?:string;close?:string}};
/** ONE TOAST presentation; business producers and receipts remain independent. */
export function DflToast({tone,title,message,actionLabel,onAction,onClose,onInteractionChange,surface="commerce",className,slots}:Props){
 const hover=useRef(false),focus=useRef(false);
 const interaction=()=>onInteractionChange?.(hover.current||focus.current);
 const Icon=tone==="remove"?Minus:tone==="restore"?Undo2:tone==="warning"?AlertCircle:tone==="error"?AlertTriangle:tone==="progress"?LoaderCircle:tone==="info"?Info:Check;
 return <div className={[styles.toast,className].filter(Boolean).join(" ")} data-dfl-toast="true" data-tone={tone} data-toast-surface={surface} data-dfl-theme-toast={surface==="commerce"?"true":undefined} data-dfl-theme-surface={surface==="commerce"?"true":undefined}
 onMouseEnter={()=>{hover.current=true;interaction()}} onMouseLeave={()=>{hover.current=false;interaction()}}
 onFocusCapture={()=>{focus.current=true;interaction()}} onBlurCapture={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node|null)){focus.current=false;interaction()}}}>
 <span className={[styles.icon,slots?.icon].filter(Boolean).join(" ")} data-toast-slot="icon" aria-hidden="true"><Icon size={19} strokeWidth={2.2}/></span>
 <span className={[styles.copy,slots?.copy].filter(Boolean).join(" ")} data-toast-slot="copy" role={tone==="error"?"alert":"status"} aria-atomic="true"><strong>{title}</strong>{message&&<small>{message}</small>}</span>
 {actionLabel&&onAction&&<DflButton variant="primary" className={[styles.action,slots?.action].filter(Boolean).join(" ")} data-toast-slot="action" onClick={onAction}>{actionLabel}</DflButton>}
 {onClose&&<DflButton variant="icon" className={[styles.close,slots?.close].filter(Boolean).join(" ")} data-toast-slot="close" aria-label="Fechar aviso" onClick={onClose}><X size={19} aria-hidden="true"/></DflButton>}
 </div>;
}
