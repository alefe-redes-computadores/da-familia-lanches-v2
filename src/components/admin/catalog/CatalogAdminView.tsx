"use client";

/** Composição da tela do Cardápio. */
import { DflNotice } from "@/components/ui/DflNotice";
import { Plus } from "lucide-react";
import styles from "@/components/admin/CatalogAdmin.module.css";
import { CatalogOrganizerAdmin } from "@/components/admin/CatalogOrganizerAdmin";
import { ComboUnitPremiumLabAdmin } from "@/components/admin/ComboUnitPremiumLabAdmin";
import { CatalogView } from "@/components/admin/catalog/catalogShared";
import type { useCatalogSheets } from "@/components/admin/catalog/useCatalogSheets";

import { CatalogProductsPanel } from "@/components/admin/catalog/CatalogProductsPanel";
import { CatalogCategoriesPanel } from "@/components/admin/catalog/CatalogCategoriesPanel";
import { CatalogAddonsPanel } from "@/components/admin/catalog/CatalogAddonsPanel";
import { CatalogAdvancedTools } from "@/components/admin/catalog/CatalogAdvancedTools";
import { CatalogCategoryEditor } from "@/components/admin/catalog/CatalogCategoryEditor";
import { CatalogRestoreDialog } from "@/components/admin/catalog/CatalogRestoreDialog";
import { CatalogStandardizeDialog } from "@/components/admin/catalog/CatalogStandardizeDialog";
import { CatalogProductEditor } from "@/components/admin/catalog/CatalogProductEditor";
import { CatalogAddonEditor } from "@/components/admin/catalog/CatalogAddonEditor";

export function CatalogAdminView({ model: m }: { model: ReturnType<typeof useCatalogSheets> }) {
  const { lastSave, undoProductSave, products, addons, allAddons, source, loading, catalogError, catalogRefreshing, categories, categoriesLoading, comboLabId, setComboLabId, busy, message, setMessage, view, setView, catalogBackupId, setRestoreConfirm, activeProducts, previewStandardization, openCreateProduct } = m;
  if (loading || categoriesLoading) return <div className={styles.state}>Carregando catálogo...</div>;
  return <div className={styles.root}>
    <section className={styles.summary}>
      <div className={styles.summaryCopy}>
        {/* Categorias e adicionais já contam nas abas; aqui só o que está à venda e o que não está normal. */}
        <strong>{activeProducts} de {products.length} à venda</strong>
        {(catalogRefreshing || catalogError || source !== "hybrid") && <small>{catalogRefreshing ? "Atualizando…" : catalogError ? "Últimos dados disponíveis" : "Catálogo local"}</small>}
      </div>
      <div className={styles.summaryActions}>
        <button className={styles.mainAction} onClick={openCreateProduct}><Plus size={16}/>Produto</button>
      </div>
    </section>

    {message && <DflNotice surface="dark" tone={/falha|erro|inválid|não foi|não desfiz|não permite|sem conexão|obrigatóri|informe|precisa|não pode/i.test(message) ? "error" : "success"} actionLabel={lastSave && /^Produto (salvo|atualizado)/.test(message) ? "Desfazer" : undefined} onAction={() => void undoProductSave()} onClose={() => setMessage("")}>{message}</DflNotice>}
    <div id="dfl-r89-catalog-workspace" className={styles.r89WorkspaceAnchor} />
    <nav className={styles.viewTabs} aria-label="Seções do cardápio">
      {([["produtos", "Produtos", products.length], ["categorias", "Categorias", categories.length], ["adicionais", "Adicionais", allAddons.length], ["ordem", "Ordem", null]] as Array<[CatalogView, string, number | null]>).map(([key, label, count]) => (
        <button key={key} type="button" data-active={view === key} onClick={() => setView(key)}><span>{label}</span>{count !== null && <b>{count}</b>}</button>
      ))}
    </nav>
    <CatalogProductsPanel model={m} />
    <CatalogCategoriesPanel model={m} />
    <CatalogAddonsPanel model={m} />
    {view === "ordem" && <CatalogOrganizerAdmin />}

    {/* DFL-R294-ADMIN-HIERARCHY: diagnosticos recolhidos sem eliminar ferramentas. */}
    <CatalogAdvancedTools model={m} />

    <CatalogCategoryEditor model={m} />

    {view === "produtos" && <div className={styles.standardizeBar}><button type="button" className={styles.standardizeButton} onClick={previewStandardization} disabled={busy==="standardize"||busy==="restore-backup"}>Padronizar catálogo</button><small>Antes de mudar os produtos, o sistema guarda uma cópia para você poder desfazer.</small>{catalogBackupId && <><small>Backup desta sessão: <strong>{catalogBackupId}</strong></small><button type="button" onClick={()=>setRestoreConfirm(true)} disabled={Boolean(busy)}>Restaurar último backup</button></>}</div>}

    <CatalogRestoreDialog model={m} />

    <CatalogStandardizeDialog model={m} />

    <CatalogProductEditor model={m} />

    {comboLabId && <ComboUnitPremiumLabAdmin key={comboLabId} comboId={comboLabId} products={products} addons={addons} onClose={() => setComboLabId(null)} />}

    <CatalogAddonEditor model={m} />
  </div>;
}
