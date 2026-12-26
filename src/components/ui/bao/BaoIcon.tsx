import type { LucideIcon } from "lucide-react";
import { baoTone, type BaoTone } from "./baoIcons";
import styles from "./BaoIcon.module.css";

/** Superfície de apoio única (AX66/AX72): o símbolo leva a cor do assunto; um estado real (`tone`) prevalece. */
export function BaoIconTile({ icon: Icon, tone, size = 20 }: { icon: LucideIcon; tone?: BaoTone; size?: number }) {
  return <span className={styles.tile} data-tone={tone ?? baoTone(Icon)} aria-hidden="true"><Icon size={size} /></span>;
}
