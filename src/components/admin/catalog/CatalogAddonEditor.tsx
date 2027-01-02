"use client";

/** Janela de adicional. */
import { X } from "lucide-react";
import { AdminSwitch } from "@/components/admin/ui/AdminSwitch";
import { addonPriceNeighbors } from "@/lib/addonNeighbors";
import styles from "@/components/admin/CatalogAdmin.module.css";
import { moneyTyping, moneyDraft, parseMoneyInput } from "@/components/admin/catalog/catalogShared";
import type { useCatalogSheets } from "@/components/admin/catalog/useCatalogSheets";

export function CatalogAddonEditor({ model }: { model: ReturnType<typeof useCatalogSheets> }) {
  const { allAddons, addonDraft, setAddonDraft, addonMode, busy, addonBaseline, closeAddonEditor, saveAddon, addonSheetRef } = model;
  return <>
      {addonDraft && addonMode && <div className={styles.overlay} onMouseDown={(event) => { if (event.target === event.currentTarget) void closeAddonEditor(); }}>
      <section className={styles.smallEditor} ref={addonSheetRef} role="dialog" aria-modal="true" aria-label={addonMode === "create" ? "Novo adicional" : "Editar adicional"}>
        <div className={styles.editorHead}><div><span>{addonMode === "create" ? "Novo adicional" : "Editar adicional"}</span><h3>{addonMode === "create" ? "Cadastrar adicional" : addonDraft.name}</h3></div><button type="button" aria-label="Fechar editor do adicional" onClick={() => { void closeAddonEditor(); }}><X size={18} aria-hidden="true"/></button>{JSON.stringify(addonDraft) !== addonBaseline.current && <small className={styles.r91UnsavedAddon}>Alterações não salvas</small>}</div>
        {addonMode === "edit" && <div className={styles.idBox}><span>Código permanente do adicional</span><strong>{addonDraft.id}</strong></div>}
        <label>Nome<input data-field="addon-name" value={addonDraft.name} onChange={(e) => setAddonDraft({ ...addonDraft, name: e.target.value })} /></label>
        <label>Preço<div className={styles.moneyInput}><span>R$</span><input data-bare inputMode="decimal" data-field="addon-price" value={addonDraft.price} onChange={(e) => setAddonDraft({ ...addonDraft, price: moneyTyping(e.target.value) })} onBlur={(e) => setAddonDraft({ ...addonDraft, price: moneyDraft(e.target.value) })} placeholder="0,00" /></div></label>
        {(() => { const near = addonPriceNeighbors({ id: addonDraft.id, name: addonDraft.name, price: parseMoneyInput(addonDraft.price) || null }, allAddons); return near.length ? <p role="note" style={{ margin: 0, fontSize: 13, lineHeight: 1.45, color: "#ffcc24" }}>Parecido no cardápio: {near.map((a) => `${a.name} por ${a.price.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}`).join(" · ")}. Confira se a diferença é proposital.</p> : null; })()}
        <label>Ordem<input inputMode="numeric" value={addonDraft.sortOrder} onChange={(e) => setAddonDraft({ ...addonDraft, sortOrder: e.target.value })} placeholder="Opcional" /></label>
        <AdminSwitch label={addonDraft.disponivel ? "Disponível" : "Pausado"} detail={addonDraft.disponivel ? "O cliente pode escolher" : "Não aparece para o cliente"} checked={Boolean(addonDraft.disponivel)} onChange={(disponivel) => setAddonDraft({ ...addonDraft, disponivel })} />
        <div className={styles.editorActions}><button type="button" onClick={() => { void closeAddonEditor(); }}>Cancelar</button><button className={styles.save} onClick={saveAddon} disabled={busy.startsWith("addon-")}>{busy.startsWith("addon-") ? "Salvando..." : addonMode === "create" ? "Criar adicional" : "Salvar alterações"}</button></div>
      </section>
    </div>}
    </>;
}
