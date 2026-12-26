"use client";

/** Janela de categoria. */
import { X } from "lucide-react";
import styles from "@/components/admin/CatalogAdmin.module.css";
import type { useCatalogSheets } from "@/components/admin/catalog/useCatalogSheets";

export function CatalogCategoryEditor({ model }: { model: ReturnType<typeof useCatalogSheets> }) {
  const { busy, categoryDraft, setCategoryDraft, saveCategory, categorySheetRef } = model;
  return <>
      {categoryDraft && <div className={styles.overlay} onMouseDown={(event) => { if (event.target === event.currentTarget) setCategoryDraft(null); }}>
      <section ref={categorySheetRef} className={styles.smallEditor} role="dialog" aria-modal="true" aria-label={categoryDraft.mode === "create" ? "Nova categoria" : "Editar categoria"}><div className={styles.editorHead}><div><span>{categoryDraft.mode === "create" ? "Nova categoria" : "Editar categoria"}</span><h3>{categoryDraft.mode === "create" ? "Criar seção do cardápio" : categoryDraft.label}</h3></div><button type="button" aria-label="Fechar editor da categoria" onClick={() => setCategoryDraft(null)}><X size={18} aria-hidden="true"/></button></div>{categoryDraft.mode === "edit" && <div className={styles.idBox}><span>Código permanente da categoria</span><strong>{categoryDraft.id}</strong></div>}<label>Nome<input autoFocus data-field="category-label" value={categoryDraft.label} onChange={(e) => setCategoryDraft({ ...categoryDraft, label: e.target.value })} placeholder="Ex.: Porções" /></label><p className={styles.categoryHint}>O ID é permanente: renomear não quebra os produtos vinculados.</p><div className={styles.editorActions}><button onClick={() => setCategoryDraft(null)}>Cancelar</button><button className={styles.save} onClick={saveCategory} disabled={busy.startsWith("category-")}>{busy.startsWith("category-") ? "Salvando..." : "Salvar categoria"}</button></div></section>
    </div>}
    </>;
}
