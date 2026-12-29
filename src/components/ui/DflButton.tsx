"use client";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";
import { ChevronRight, type LucideIcon } from "lucide-react";
import styles from "./DflButton.module.css";
export type DflAction = "primary" | "secondary" | "contextual" | "success" | "route" | "danger" | "icon";
export type DflBrand = "whatsapp" | "instagram" | "ifood" | "food99" | "keeta" | "maps";
type Props=ButtonHTMLAttributes<HTMLButtonElement>&{variant?:DflAction;surface?:"dark"|"light"|"gold";brand?:DflBrand};
/** Native button semantics. Colors encode action purpose, not arbitrary library variants. */
export function DflButton({variant="secondary",surface="dark",type="button",brand,className,children,...props}:Props){
 return <button {...props} type={type} className={[styles.button,className].filter(Boolean).join(" ")} data-dfl-action={variant} data-dfl-surface={surface} data-brand={brand} data-brand-chip={brand?(surface==="light"?"light":"true"):undefined}>{children}</button>;
}

/** Ação contextual: abre ou resolve algo dentro de um cartão ou aviso. Mesma anatomia no Cliente (light) e no Admin (dark);
 * nunca compete com a ação principal. `compact` é a versão em linha, sem seta. Com `href` é um link com a mesma aparência. */
type ContextProps={icon:LucideIcon;compact?:boolean;surface?:Props["surface"];className?:string;children:ReactNode}&
  (({href:string}&Omit<AnchorHTMLAttributes<HTMLAnchorElement>,"href">)|({href?:undefined}&ButtonHTMLAttributes<HTMLButtonElement>));
export function DflContextAction({icon:Icon,compact=false,surface="dark",className,children,...props}:ContextProps){
 const classes=[styles.button,compact?styles.compact:"",className].filter(Boolean).join(" ");
 const content=<><Icon size={18} strokeWidth={1.8} aria-hidden="true"/><span>{children}</span>{!compact&&<ChevronRight size={18} strokeWidth={1.8} aria-hidden="true"/>}</>;
 if(props.href!==undefined)return <a {...props} className={classes} data-dfl-action="contextual" data-dfl-surface={surface}>{content}</a>;
 return <button type="button" {...props} className={classes} data-dfl-action="contextual" data-dfl-surface={surface}>{content}</button>;
}
