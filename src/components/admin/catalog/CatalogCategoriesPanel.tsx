"use client";

/** Categorias do cardápio. */
import { ArrowUp, ArrowDown } from "lucide-react";
import styles from "@/components/admin/CatalogAdmin.module.css";
import type { useCatalogSheets } from "@/components/admin/catalog/useCatalogSheets";

export function CatalogCategoriesPanel({ model }: { model: ReturnType<typeof useCatalogSheets> }) {
  const { categories, busy, setCategoryDraft, categoryDeleteConfirm, view, productsInCategory, toggleCategory, moveCategory, removeCategory } = model;
  return <>
      {view === "categorias" && <>
    <section className={styles.categoryPanel}>
      <div className={styles.sectionBar}><div><strong>{categories.length} cadastradas</strong><small className={styles.sectionHint}>Organize as seções exibidas no cardápio.</small></div><button onClick={() => setCategoryDraft({ id: "", label: "", mode: "create" })}>+ Nova categoria</button></div>
      <div className={styles.categoryGrid}>{categories.map((category,index)=>{const count=productsInCategory(category.id).length;return <article key={category.id} className={styles.categoryCard} data-off={!category.active}><div className={styles.categoryMain}><div><strong>{category.label}</strong><span>{count} produto{count===1?"":"s"}</span></div><b>{category.active?"Visível":"Oculta"}</b></div><div className={styles.categoryActions}><button aria-label={`Subir ${category.label}`} disabled={index===0||busy.startsWith("category-order-")} onClick={()=>moveCategory(category,-1)}><ArrowUp size={18} aria-hidden="true"/></button><button aria-label={`Descer ${category.label}`} disabled={index===categories.length-1||busy.startsWith("category-order-")} onClick={()=>moveCategory(category,1)}><ArrowDown size={18} aria-hidden="true"/></button><button onClick={()=>setCategoryDraft({id:category.id,label:category.label,mode:"edit"})}>Renomear</button><button onClick={()=>toggleCategory(category)} disabled={busy===`category-toggle-${category.id}`}>{category.active?"Ocultar":"Reativar"}</button><button className={styles.dangerAction} data-confirm={categoryDeleteConfirm===category.id} onClick={()=>removeCategory(category)} disabled={busy===`category-delete-${category.id}`}>{categoryDeleteConfirm===category.id?"Confirmar":"Excluir"}</button></div></article>})}</div>
    </section>

    </>}
    </>;
}
