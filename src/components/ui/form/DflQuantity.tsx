import type { ReactNode } from "react";
import { Minus, Plus } from "lucide-react";
import styles from "./DflQuantity.module.css";

type Step = { label: string; onClick: () => void; disabled?: boolean; blocked?: boolean };

/** Controle de quantidade único (pranchas ER03): − valor + redondos, só com contorno. O amarelo fica para a ação principal.
 * Herda a cor do texto, então serve às superfícies claras do cliente e escuras do Gestor. */
export function DflQuantity({ label, value, less, more, className = "" }: { label?: string; value: ReactNode; less: Step; more: Step; className?: string }) {
  return <span className={`${styles.quantity} ${className}`} role={label ? "group" : undefined} aria-label={label}>
    <button type="button" aria-label={less.label} disabled={less.disabled} aria-disabled={less.blocked || undefined} onClick={less.onClick}><Minus size={18} aria-hidden="true" /></button>
    {value}
    <button type="button" aria-label={more.label} disabled={more.disabled} aria-disabled={more.blocked || undefined} onClick={more.onClick}><Plus size={18} aria-hidden="true" /></button>
  </span>;
}
