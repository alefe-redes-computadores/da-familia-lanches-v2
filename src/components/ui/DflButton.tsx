"use client";
import type { ButtonHTMLAttributes } from "react";
import styles from "./DflButton.module.css";
export type DflAction = "primary" | "secondary" | "success" | "route" | "danger" | "icon";
export type DflBrand = "whatsapp" | "instagram" | "ifood" | "food99" | "keeta" | "maps";
type Props=ButtonHTMLAttributes<HTMLButtonElement>&{variant?:DflAction;surface?:"dark"|"light"|"gold";brand?:DflBrand};
/** Native button semantics. Colors encode action purpose, not arbitrary library variants. */
export function DflButton({variant="secondary",surface="dark",type="button",brand,className,children,...props}:Props){
 return <button {...props} type={type} className={[styles.button,className].filter(Boolean).join(" ")} data-dfl-action={variant} data-dfl-surface={surface} data-brand={brand} data-brand-chip={brand?(surface==="light"?"light":"true"):undefined}>{children}</button>;
}
