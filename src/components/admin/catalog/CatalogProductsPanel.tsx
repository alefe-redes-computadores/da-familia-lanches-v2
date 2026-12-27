"use client";

/** Lista de produtos: busca, filtros, revisão e grupos. */
import { plural } from "@/lib/plural";
import { Search, SlidersHorizontal, ChevronDown, EllipsisVertical, Pencil, Pause, Play, Copy } from "lucide-react";
import { CatalogThumb } from "@/components/ui/CatalogThumb";
import { pauseNoteLine } from "@/lib/pauseNote";
import { pausedComponents, pausedReason } from "@/lib/comboAvailability";
import styles from "@/components/admin/CatalogAdmin.module.css";
import { AdminChoiceSelect as ChoicePicker } from "@/components/admin/ui/AdminChoiceSelect";
import { displayComposition } from "@/lib/catalogComposition";
import { CatalogCompletenessPanel } from "@/components/admin/CatalogCompletenessPanel";
import { money } from "@/components/admin/catalog/catalogShared";
import type { useCatalogSheets } from "@/components/admin/catalog/useCatalogSheets";

export function CatalogProductsPanel({ model }: { model: ReturnType<typeof useCatalogSheets> }) {
  const { products, pauseNotes, busy, setMessage, search, setSearch, pauseReview, setPauseReview, categoryFilter, setCategoryFilter, availabilityFilter, setAvailabilityFilter, reviewFilter, setReviewFilter, listSort, setListSort, openAllGroups, setOpenAllGroups, filtersOpen, setFiltersOpen, rowMenuId, setRowMenuId, view, setCatalogBackupId, productsWithBundleIssues, commercialIssueIds, activeFilterCount, filteredProducts, groupedProducts, missingPhotos, missingDescriptions, missingIngredientCount, toConfirmCount, missingRemovalCount, categoryOptions, openSimilarProduct, openEditProduct, toggleProduct } = model;
  // Combo com componente pausado não é vendido no cardápio: o Gestor vê o motivo e resolve no item; nada muda sozinho.
  const byId = new Map(products.map((product) => [product.id, product]));
  return <>
      {view === "produtos" && <>
    <CatalogCompletenessPanel products={products}
      onFilter={(gap) => { setReviewFilter(gap); setFiltersOpen(true); setOpenAllGroups(true); setSearch(""); setCategoryFilter("all"); setAvailabilityFilter("all"); }}
      onApplied={(backupId, text) => { if (backupId) setCatalogBackupId(backupId); setMessage(text); }}
      onError={(text) => setMessage(text)} />
    <section className={styles.catalogTools}>
      <div className={styles.ad04Search}>
        <Search size={18} aria-hidden="true" />
        <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar produto" aria-label="Buscar produto no catálogo" autoComplete="off" />
        <button type="button" className={styles.ad04FilterButton} aria-expanded={filtersOpen || activeFilterCount > 0} aria-label={activeFilterCount > 0 ? `Filtros e ordem, ${activeFilterCount} ativos` : "Filtros e ordem"} onClick={() => setFiltersOpen((value) => !value)} data-active={activeFilterCount > 0}>
          <SlidersHorizontal size={18} aria-hidden="true" />{activeFilterCount > 0 && <b>{activeFilterCount}</b>}
        </button>
      </div>
      {(filtersOpen || activeFilterCount > 0) && <div className={styles.ad04FilterPanel}>
      <ChoicePicker label="Categoria" value={categoryFilter} onChange={setCategoryFilter} options={[
          { value: "all", label: "Todas" },
          ...categoryOptions,
        ]} />
        <ChoicePicker label="Estado" value={availabilityFilter} onChange={setAvailabilityFilter} options={[
          { value: "all", label: "Todos" },
          { value: "active", label: "Disponíveis" },
          { value: "paused", label: "Pausados" },
        ]} />
      </div>}
    </section>

    {(filtersOpen || activeFilterCount > 0) && <>
    <section className={styles.r89ReviewBar} aria-label="Revisão e ordenação de produtos">
      <div className={styles.r89ReviewTitle}><strong>Revisão rápida</strong><span>{filteredProducts.length === products.length ? `${products.length} produtos` : `${filteredProducts.length} de ${products.length} produtos`}</span>{(search || categoryFilter !== "all" || availabilityFilter !== "all" || reviewFilter !== "all") && <button type="button" className={styles.r89Clear} onClick={() => { setSearch(""); setCategoryFilter("all"); setAvailabilityFilter("all"); setReviewFilter("all"); }}>Limpar filtros</button>}</div>
      <div className={styles.r89ReviewChips} role="group" aria-label="Filtrar pendências do produto">
        <button type="button" data-active={reviewFilter === "all"} aria-pressed={reviewFilter === "all"} onClick={() => setReviewFilter("all")}>Todos</button>
        <button type="button" data-active={reviewFilter === "photo"} aria-pressed={reviewFilter === "photo"} onClick={() => { setReviewFilter("photo"); setOpenAllGroups(true); }}>Sem foto <b>{missingPhotos}</b></button>
        <button type="button" data-active={reviewFilter === "description"} aria-pressed={reviewFilter === "description"} onClick={() => { setReviewFilter("description"); setOpenAllGroups(true); }}>Sem descrição <b>{missingDescriptions}</b></button>
        <button type="button" data-active={reviewFilter === "bundle"} aria-pressed={reviewFilter === "bundle"} onClick={() => { setReviewFilter("bundle"); setOpenAllGroups(true); setSearch(""); setCategoryFilter("all"); setAvailabilityFilter("all"); }}>Combos a conferir <b>{productsWithBundleIssues.size}</b></button>
        <button type="button" data-active={reviewFilter === "commercial"} aria-pressed={reviewFilter === "commercial"} onClick={() => { setReviewFilter("commercial"); setOpenAllGroups(true); setSearch(""); setCategoryFilter("all"); setAvailabilityFilter("all"); }}>Revisão comercial <b>{commercialIssueIds.size}</b></button>
        <button type="button" data-active={reviewFilter === "ingredients"} aria-pressed={reviewFilter === "ingredients"} onClick={() => { setReviewFilter("ingredients"); setOpenAllGroups(true); setSearch(""); setCategoryFilter("all"); setAvailabilityFilter("all"); }}>Sem ingredientes <b>{missingIngredientCount}</b></button>
        <button type="button" data-active={reviewFilter === "confirm"} aria-pressed={reviewFilter === "confirm"} onClick={() => { setReviewFilter("confirm"); setOpenAllGroups(true); setSearch(""); setCategoryFilter("all"); setAvailabilityFilter("all"); }}>Lista a confirmar <b>{toConfirmCount}</b></button>
        <button type="button" data-active={reviewFilter === "removals"} aria-pressed={reviewFilter === "removals"} onClick={() => { setReviewFilter("removals"); setOpenAllGroups(true); setSearch(""); setCategoryFilter("all"); setAvailabilityFilter("all"); }}>Retirada a definir <b>{missingRemovalCount}</b></button>
      </div>
      <div className={styles.r89Sort}><ChoicePicker label="Ordenar" value={listSort} onChange={setListSort} options={[
        {value:"manual",label:"Ordem do cardápio"},{value:"name",label:"Nome (A–Z)"},
        {value:"priceAsc",label:"Menor preço"},{value:"priceDesc",label:"Maior preço"}
      ]}/></div>
      <button className={styles.r89Expand} type="button" onClick={() => setOpenAllGroups((value) => !value)} aria-pressed={openAllGroups}>{openAllGroups ? "Recolher tudo" : "Expandir tudo"}</button>
    </section>
    </>}

    {pauseReview.length > 0 && (
      <section className={styles.sectionBar} aria-label="Produtos para revisar após cancelamento">
        <div><span>Revisão após cancelamento</span><strong>{plural(pauseReview.length, "produto selecionado", "produtos selecionados")}</strong><small>Confira cada item abaixo. Nenhum produto foi pausado automaticamente.</small>
          <div style={{display:"flex",flexWrap:"wrap",gap:8,marginTop:8}}>{pauseReview.map(item => <button key={item.id} type="button" onClick={() => {setSearch(item.id);setCategoryFilter("all");setAvailabilityFilter("all");}}>{item.name}</button>)}</div>
        </div>
        <button type="button" onClick={() => {setPauseReview([]);setSearch("");}}>Concluir revisão</button>
      </section>
    )}
    {/* DFL-R94-MACRO-360 — orientacao contextual sem gravacao. */}
    {filteredProducts.length === 0 && <div className={styles.r94CatalogContext} role="status">
      <strong>{search.trim() ? "Busca no cardápio" : reviewFilter !== "all" ? "Revisão direcionada" : "Cardápio da loja"}</strong>
      <span>Nenhum produto neste resultado.</span>
      <button type="button" onClick={() => {setSearch("");setCategoryFilter("all");setAvailabilityFilter("all");setReviewFilter("all");}}>Mostrar todos</button>
    </div>}
    <div className={styles.productGroups}>
      {groupedProducts.map((group) => <details className={styles.productGroup} key={group.categoryId} open={Boolean(search || categoryFilter !== "all" || availabilityFilter !== "all" || reviewFilter !== "all" || openAllGroups)}>
        <summary><div><span>Categoria</span><strong>{group.label}</strong></div><b>{group.items.some(item=>item.disponivel===false||pausedComponents(item,byId).length>0)?`${group.items.filter(item=>item.disponivel!==false&&!pausedComponents(item,byId).length).length} de ${group.items.length} à venda`:`${group.items.length} produto${group.items.length===1?"":"s"}`}</b><ChevronDown size={16}/></summary>
        <ul className={styles.ad04List}>
          {group.items.map((product) => {
            const hasOld = typeof product.oldPrice === "number" && product.oldPrice > product.price;
            const menuOpen = rowMenuId === product.id;
            const missing = pausedComponents(product, byId);
            const blocking = (product.bundleItems ?? []).map((item) => byId.get(item.productId)).filter((part, index, all) => part && part.disponivel === false && all.indexOf(part) === index);
            return <li className={styles.ad04Row} key={product.id} data-off={!product.disponivel || missing.length > 0} data-blocked={missing.length > 0}>
              <button type="button" className={styles.ad04Main} onClick={() => { setRowMenuId(null); openEditProduct(product); }} aria-label={`Editar ${product.name}`}>
                <span className={styles.ad04Thumb}><CatalogThumb product={product} alt="" sizes="68px" quality={72} /></span>
                <span className={styles.ad04Text}>
                  <strong>{product.name}</strong>
                  {Boolean(product.bundleItems?.length) && <span className={styles.ad04Inside}>{displayComposition(product, products).map((part) => `${part.quantity}× ${part.product?.name || part.label}${part.key.startsWith("name-") ? " (falta vincular)" : ""}`).join(" · ")}</span>}
                  <span className={styles.ad04Price}>{hasOld && <s aria-label="Preço anterior">{money(product.oldPrice as number)}</s>}<b>{money(product.price)}</b>{hasOld && <em>-{Math.round((((product.oldPrice as number) - product.price) / (product.oldPrice as number)) * 100)}%</em>}</span>
                  <span className={styles.ad04State} data-active={Boolean(product.disponivel) && !missing.length}>{!product.disponivel ? "Pausado" : missing.length ? "Fora de venda" : "Disponível"}</span>
                  {!product.disponivel && pauseNotes[product.id] && <span className={styles.pauseLine}>{pauseNoteLine(pauseNotes[product.id], new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }))}</span>}
                  {(product.isSuggestion || product.promoPlacement === "home_showcase") && <span className={styles.ad04Tags}>{product.isSuggestion && <i>Sugestão da casa</i>}{(product.promoPlacement === "home_showcase" || (product.promoPlacement == null && product.isSuggestion && hasOld)) && <i>Ofertas da Família</i>}</span>}
                </span>
              </button>
              <div className={styles.ad04MenuWrap}>
                <button type="button" className={styles.ad04MenuButton} aria-label={`Mais ações de ${product.name}`} aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setRowMenuId(menuOpen ? null : product.id)}><EllipsisVertical size={20} aria-hidden="true" /></button>
                {menuOpen && <>
                  <button type="button" className={styles.ad04MenuBackdrop} aria-label="Fechar menu" onClick={() => setRowMenuId(null)} />
                  <div className={styles.ad04Menu} role="menu" ref={(menu) => menu?.scrollIntoView({ block: "nearest" })} onKeyDown={(event) => { if (event.key === "Escape") setRowMenuId(null); }}>
                    <button type="button" role="menuitem" onClick={() => { setRowMenuId(null); openEditProduct(product); }}><Pencil size={16} aria-hidden="true"/>Editar</button>
                    <button type="button" role="menuitem" onClick={() => { setRowMenuId(null); toggleProduct(product); }} disabled={busy === `toggle-${product.id}`}>{product.disponivel ? <><Pause size={16} aria-hidden="true"/>Pausar</> : <><Play size={16} aria-hidden="true"/>Reativar</>}</button>
                    <button type="button" role="menuitem" className={styles.r89SimilarAction} onClick={() => { setRowMenuId(null); openSimilarProduct(product); }} title="Usar como base: cria um rascunho semelhante, sem copiar preço ou promoção"><Copy size={16} aria-hidden="true"/>Usar como base</button>
                  </div>
                </>}
              </div>
              {missing.length > 0 && <div className={styles.ad04Blocked}>
                <p>Não é vendido {pausedReason({ pausedComponents: missing })}. Reative o item quando houver, ou ajuste o combo.</p>
                {blocking.map((part) => <button type="button" key={part!.id} onClick={() => { setRowMenuId(null); openEditProduct(part!); }}>Abrir {part!.name}</button>)}
              </div>}
            </li>;
          })}
        </ul>
      </details>)}
      {!filteredProducts.length && <div className={styles.empty}><strong>Nenhum produto encontrado</strong><span>Altere os filtros ou crie um novo produto.</span></div>}
    </div>

    </>}
    </>;
}
