"use client";

/** Conferências, operações em lote e diagnóstico, recolhidos. */
import { plural } from "@/lib/plural";
import { Wrench, ChevronDown } from "lucide-react";
import styles from "@/components/admin/CatalogAdmin.module.css";
import { CatalogQualityPanel } from "@/components/admin/CatalogQualityPanel";
import { CatalogConversionPulse } from "@/components/admin/CatalogConversionPulse";
import { CatalogBulkOperations } from "@/components/admin/CatalogBulkOperations";
import { CatalogThumbBackfill } from "@/components/admin/CatalogThumbBackfill";
import { CatalogLaunchCenter } from "@/components/admin/CatalogLaunchCenter";
import { ToolFold } from "@/components/admin/catalog/catalogShared";
import type { useCatalogSheets } from "@/components/admin/catalog/useCatalogSheets";

export function CatalogAdvancedTools({ model }: { model: ReturnType<typeof useCatalogSheets> }) {
  const { products, allAddons, source, categories, setReviewFilter, setOpenAllGroups, setView, bundleAudit, productsWithBundleIssues, commercialAudit, commercialIssueIds, commercialOfferCount, activeProducts, pausedProducts, activeAddons, jumpToCatalog, openEditProduct } = model;
  return <details className={styles.r294AdvancedTools}>
      <summary>
        <span className={styles.r294AdvancedCopy}><Wrench size={18} aria-hidden="true" /><strong>Ferramentas do catálogo</strong><small>Abertura, atalhos, auditorias e operações avançadas</small></span>
        <span className={styles.r294AdvancedBadge}>{productsWithBundleIssues.size ? `${productsWithBundleIssues.size} combos a conferir` : "Revisão opcional"}</span>
        <ChevronDown size={18} aria-hidden="true" />
      </summary>
      <div className={styles.r294AdvancedContent}>
    {/* Resumo único (antes eram três blocos com os mesmos números). Cada número leva à lista certa. */}
    <section className={`${styles.toolSummary} ${styles.r93LaunchChecks} ${styles.r89CommandBar}`} aria-label="Resumo do catálogo">
      <button type="button" onClick={() => jumpToCatalog("produtos", "all")}><span>Produtos</span><strong>{products.length}</strong></button>
      <button type="button" onClick={() => jumpToCatalog("produtos", "active")}><span>Ativos</span><strong>{activeProducts}</strong></button>
      <button type="button" onClick={() => jumpToCatalog("produtos", "paused")}><span>Pausados</span><strong>{pausedProducts}</strong></button>
      <button type="button" onClick={() => setView("adicionais")}><span>Adicionais</span><strong>{activeAddons}</strong></button>
    </section>
    {/* DFL-R90-COMBO-AUDIT: alertas locais de vinculos; nenhuma correcao automatica. */}
    {bundleAudit.length > 0 && <section className={styles.r90BundleAudit} aria-label="Revisão dos vínculos dos combos">
      <div className={styles.r90BundleAuditHeader}>
        <div><strong>Combos para conferir</strong><small>{productsWithBundleIssues.size === 1 ? "1 combo precisa" : `${productsWithBundleIssues.size} combos precisam`} de uma olhada ({bundleAudit.length === 1 ? "1 ponto" : `${bundleAudit.length} pontos`}). Nada muda no cardápio até você salvar.</small></div>
        <button type="button" onClick={() => { jumpToCatalog("produtos"); setReviewFilter("bundle"); setOpenAllGroups(true); }}>Ver todos</button>
      </div>
      <div className={styles.r90BundleAuditList}>
        {bundleAudit.slice(0, 5).map((issue, index) => <button type="button" key={`${issue.productId}-${issue.kind}-${index}`} onClick={() => {
          const product = products.find((item) => item.id === issue.productId);
          if (product) openEditProduct(product);
        }}>
          <strong>{issue.productName}</strong><span>{issue.detail}</span><b>Conferir</b>
        </button>)}
      </div>
    </section>}
    <ToolFold title="Revisão e qualidade" hint={commercialIssueIds.size||bundleAudit.length?"Há itens para olhar":"Tudo certo por enquanto"}>
    <section className={styles.r91CommercialPanel} aria-label="Saúde comercial do catálogo">
      <div className={styles.r91CommercialHeader}>
        <div><span>Revisão comercial</span><strong>{plural(commercialOfferCount, "produto", "produtos")} com desconto válido</strong><small>{commercialIssueIds.size ? plural(commercialIssueIds.size, "produto merece conferência", "produtos merecem conferência") : "Nenhuma inconsistência comercial detectada pelos critérios básicos."}</small></div>
        {commercialIssueIds.size > 0 && <button type="button" onClick={() => { jumpToCatalog("produtos"); setReviewFilter("commercial"); setOpenAllGroups(true); }}>Conferir produtos</button>}
      </div>
      {commercialAudit.length > 0 && <div className={styles.r91CommercialIssues}>
        {commercialAudit.slice(0,4).map((item,index) => <button type="button" key={`${item.productId}-${item.kind}-${index}`} onClick={() => { const found=products.find((product)=>product.id===item.productId); if(found) openEditProduct(found); }}>
          <strong>{item.productName}</strong><span>{item.detail}</span><b>Editar</b>
        </button>)}
      </div>}
      <small>Diagnóstico informativo. A precificação é conferida ao cadastrar e ao salvar.</small>
    </section>
      <CatalogQualityPanel products={products} categories={categories} />
    </ToolFold>
    <CatalogBulkOperations products={products} categories={categories} source={source} />
    <CatalogLaunchCenter products={products} addons={allAddons} categories={categories} source={source} onEdit={openEditProduct} />
    <ToolFold title="Diagnóstico técnico" hint="Para suporte · copiar relatório e miniaturas">
      <CatalogConversionPulse products={products} categories={categories} source={source} />
      <CatalogThumbBackfill products={products} source={source} />
    </ToolFold>
      </div>
    </details>;
}
