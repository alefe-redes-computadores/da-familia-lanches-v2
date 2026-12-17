"use client";
import type { ButtonHTMLAttributes } from "react";
import styles from "./DflButton.module.css";
export type DflAction = "primary" | "secondary" | "success" | "route" | "danger" | "icon";
type Props=ButtonHTMLAttributes<HTMLButtonElement>&{variant?:DflAction;surface?:"dark"|"light"|"gold"};
/** Native button semantics. Colors encode action purpose, not arbitrary library variants. */
export function DflButton({variant="secondary",surface="dark",type="button",className,children,...props}:Props){
 return <button {...props} type={type} className={[styles.button,className].filter(Boolean).join(" ")} data-dfl-action={variant} data-dfl-surface={surface}>{children}</button>;
}
