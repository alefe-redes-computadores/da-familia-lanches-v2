"use client";

/** Revisão antes de padronizar em lote. */
import { plural } from "@/lib/plural";
import { X } from "lucide-react";
import styles from "@/components/admin/CatalogAdmin.module.css";
import type { useCatalogSheets } from "@/components/admin/catalog/useCatalogSheets";

export function CatalogStandardizeDialog({ model }: { model: ReturnType<typeof useCatalogSheets> }) {
  const { busy, standardizePreview, setStandardizePreview, applyStandardization } = model;
  return <>
      {standardizePreview && <div className={styles.overlay} onMouseDown={(event)=>{if(event.target===event.currentTarget&&busy!=="standardize")setStandardizePreview(null);}}>
      <section className={`${styles.editor} ${styles.standardizeEditor}`}>
        <div className={styles.editorHead}><div><span>Padronização do catálogo</span><h3>Revisar antes de aplicar</h3></div><button onClick={()=>setStandardizePreview(null)} disabled={busy==="standardize"}><X size={18} aria-hidden="true"/></button></div>
        <div className={styles.standardizeSummary}><strong>{plural(standardizePreview.length, "produto", "produtos")}</strong><span>Nenhum preço de Turbine será inventado. O combo pode vincular o lanche-base; o preço especial continua pendente até ser configurado.</span></div>
        <div className={styles.standardizeList}>{standardizePreview.map(item=><article key={item.id}><div><strong>{item.name}</strong><small>{item.id}</small></div><p>{item.changes.join(" · ")}</p></article>)}</div>
        <div className={styles.editorActions}><button onClick={()=>setStandardizePreview(null)} disabled={busy==="standardize"}>Cancelar</button><button className={styles.save} onClick={applyStandardization} disabled={busy==="standardize"}>{busy==="standardize"?"Aplicando...":"Aplicar padronização"}</button></div>
      </section>
    </div>}
    </>;
}
