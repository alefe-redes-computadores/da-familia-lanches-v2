"use client";

/** Criar, ordenar, pausar e excluir categorias. */
import { adminErrorMessage } from "@/lib/adminErrorMessage";
import { plural } from "@/lib/plural";
import { mutateCatalog } from "@/lib/adminCatalogClient";
import { type CatalogCategory } from "@/lib/catalogCategories";
import type { useCatalogProductEditor } from "@/components/admin/catalog/useCatalogProductEditor";

export function useCatalogCategoryActions(m: ReturnType<typeof useCatalogProductEditor>) {
  const { categories, setBusy, setMessage, categoryFilter, setCategoryFilter, categoryDeleteConfirm, setCategoryDeleteConfirm, productsInCategory } = m;
  const toggleCategory = async (category: CatalogCategory) => {
    setBusy(`category-toggle-${category.id}`);
    try { await mutateCatalog({ action: "toggleCategory", id: category.id, data: { ...category, active: !category.active } }); if (categoryFilter === category.id && category.active) setCategoryFilter("all"); setMessage(category.active ? "Categoria ocultada da vitrine." : "Categoria reativada."); }
    catch (error) { console.error(error); setMessage(adminErrorMessage(error, "Não foi possível alterar a categoria.")); }
    finally { setBusy(""); }
  };
  const moveCategory = async (category: CatalogCategory, direction: -1 | 1) => {
    const ordered=[...categories].sort((a,b)=>a.sortOrder-b.sortOrder||a.label.localeCompare(b.label,"pt-BR")); const index=ordered.findIndex((item)=>item.id===category.id); const target=index+direction; if(index<0||target<0||target>=ordered.length)return;
    [ordered[index],ordered[target]]=[ordered[target],ordered[index]]; setBusy(`category-order-${category.id}`);
    try { await mutateCatalog({ action: "reorderCategories", items: ordered.map((item,pos)=>({id:item.id,sortOrder:pos*10})) }); setMessage("Ordem das categorias atualizada."); }
    catch(error){console.error(error);setMessage(adminErrorMessage(error, "Não foi possível reordenar as categorias."));} finally{setBusy("");}
  };
  const removeCategory = async (category: CatalogCategory) => {
    const count=productsInCategory(category.id).length; if(count>0){setCategoryDeleteConfirm(null);return setMessage(`Não dá para excluir "${category.label}": há ${plural(count, "produto", "produtos")} nela. Mova os produtos primeiro.`);} if(categoryDeleteConfirm!==category.id){setCategoryDeleteConfirm(category.id);return setMessage(`Toque novamente em excluir para confirmar "${category.label}".`);}
    setBusy(`category-delete-${category.id}`); try{await mutateCatalog({ action: "deleteCategory", id: category.id });setCategoryDeleteConfirm(null);setMessage("Categoria vazia excluída.");}catch(error){console.error(error);setMessage(adminErrorMessage(error, "Não foi possível excluir a categoria."));}finally{setBusy("");}
  };

  return { ...m, toggleCategory, moveCategory, removeCategory };
}
