"use client";

/** Adicionais: busca, filtros e cartões. */
import styles from "@/components/admin/CatalogAdmin.module.css";
import { AdminChoiceSelect as ChoicePicker } from "@/components/admin/ui/AdminChoiceSelect";
import { money } from "@/components/admin/catalog/catalogShared";
import type { useCatalogSheets } from "@/components/admin/catalog/useCatalogSheets";

export function CatalogAddonsPanel({ model }: { model: ReturnType<typeof useCatalogSheets> }) {
  const { allAddons, busy, addonSearch, setAddonSearch, addonFilter, setAddonFilter, addonSort, setAddonSort, view, filteredAddons, openCreateAddon, openEditAddon, toggleAddon } = model;
  return <>
      {view === "adicionais" && <>
    <section className={styles.addonsPanel}>
      <div className={styles.sectionBar}><div><strong>{allAddons.length} cadastrados</strong></div><button onClick={openCreateAddon}>+ Novo adicional</button></div>
      <div className={styles.r91AddonTools} aria-label="Filtrar adicionais">
        <label className={styles.r91AddonSearch}>Buscar adicional
          <input type="search" value={addonSearch} onChange={(event) => setAddonSearch(event.target.value)} placeholder="Nome do adicional" autoComplete="off" />
        </label>
        <div className={styles.r292ChoiceField}><ChoicePicker label="Disponibilidade" value={addonFilter} onChange={setAddonFilter} options={[
          {value:"all",label:"Todos"},{value:"active",label:"Disponíveis"},{value:"paused",label:"Pausados"}
        ]}/></div>
        <div className={styles.r292ChoiceField}><ChoicePicker label="Organizar adicionais" value={addonSort} onChange={setAddonSort} options={[
          {value:"manual",label:"Ordem do catálogo"},{value:"name",label:"Nome (A–Z)"},
          {value:"priceAsc",label:"Menor preço"},{value:"priceDesc",label:"Maior preço"}
        ]}/></div>
        <div className={styles.r91AddonToolbarFooter}><span>{filteredAddons.length} de {allAddons.length} adicionais</span>
          {(addonSearch || addonFilter !== "all" || addonSort !== "manual") && <button type="button" onClick={() => { setAddonSearch(""); setAddonFilter("all"); setAddonSort("manual"); }}>Limpar filtros</button>}
        </div>
      </div>
      {/* DFL-R94-MACRO-360 — qualidade de adicionais do catalogo. */}
      <div className={styles.r94AddonContext} role="status"><strong>{filteredAddons.length} adicionais exibidos</strong><span>{allAddons.filter(item => item.disponivel === false).length} pausados · {allAddons.filter(item => !Number.isFinite(item.price) || item.price < 0).length} preços a revisar</span></div>
      <div className={styles.addonGrid}>
        {filteredAddons.map((addon) => <article key={addon.id} className={styles.addonCard} data-off={addon.disponivel === false}>
          <button className={styles.addonEdit} onClick={() => openEditAddon(addon)}><div><span>{addon.name}</span><small>{addon.id}</small></div><b>{money(addon.price)}</b></button>
          <button className={styles.addonToggle} onClick={() => toggleAddon(addon)} disabled={busy === `addon-toggle-${addon.id}`}>{addon.disponivel === false ? "Reativar" : "Pausar"}</button>
        </article>)}
      </div>
      {!filteredAddons.length && <div className={styles.r91AddonEmpty}>Nenhum adicional corresponde aos filtros. <button type="button" onClick={() => { setAddonSearch(""); setAddonFilter("all"); setAddonSort("manual"); }}>Mostrar todos</button></div>}
    </section>

    </>}
    </>;
}
