"use client";

/** Confirmação para voltar a uma cópia. */
import { X } from "lucide-react";
import styles from "@/components/admin/CatalogAdmin.module.css";
import type { useCatalogSheets } from "@/components/admin/catalog/useCatalogSheets";

export function CatalogRestoreDialog({ model }: { model: ReturnType<typeof useCatalogSheets> }) {
  const { busy, catalogBackupId, restoreConfirm, setRestoreConfirm, restoreCatalogBackup } = model;
  return <>
      {restoreConfirm && catalogBackupId && <div className={styles.overlay} onMouseDown={(event)=>{if(event.target===event.currentTarget&&busy!=="restore-backup")setRestoreConfirm(false);}}>
      <section className={styles.smallEditor}>
        <div className={styles.editorHead}><div><span>Restauração de segurança</span><h3>Voltar o catálogo ao backup?</h3></div><button onClick={()=>setRestoreConfirm(false)} disabled={busy==="restore-backup"}><X size={18} aria-hidden="true"/></button></div>
        <div className={styles.idBox}><span>Backup</span><strong>{catalogBackupId}</strong></div>
        <p className={styles.categoryHint}>Os produtos salvos nesse backup substituirão exatamente os documentos atuais. Campos criados depois também serão removidos.</p>
        <div className={styles.editorActions}><button onClick={()=>setRestoreConfirm(false)} disabled={busy==="restore-backup"}>Cancelar</button><button className={styles.save} onClick={restoreCatalogBackup} disabled={busy==="restore-backup"}>{busy==="restore-backup"?"Restaurando...":"Confirmar restauração"}</button></div>
      </section>
    </div>}
    </>;
}
