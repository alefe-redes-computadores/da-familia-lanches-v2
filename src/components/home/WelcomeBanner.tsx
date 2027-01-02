import { Copy, Ticket, X } from "lucide-react";
import styles from "./WelcomeBanner.module.css";

/** Mesma peça na vitrine e na prévia do Admin. Copiar não aplica o cupom: o cliente decide na sacola. */
export function WelcomeBanner({ title, description, code, conditions, copied, onCopy, onClose }: {
  title: string; description: string; code: string; conditions: string; copied?: boolean; onCopy?: () => void; onClose?: () => void;
}) {
  return (
    <aside className={styles.banner} aria-label="Cupom de boas-vindas">
      <div className={styles.head}>
        <Ticket size={18} aria-hidden="true" /><strong>{title}</strong>
        {onClose && <button type="button" className={styles.close} aria-label="Fechar aviso do cupom" onClick={onClose}><X size={18} aria-hidden="true" /></button>}
      </div>
      {description && <p>{description}</p>}
      <div className={styles.action}>
        <b>{code}</b>
        <button type="button" onClick={onCopy} disabled={!onCopy}><Copy size={15} aria-hidden="true" />{copied ? "Copiado" : "Copiar cupom"}</button>
      </div>
      <small>{conditions.replace(`Cupom ${code}: `, "")}</small>
    </aside>
  );
}
