"use client";

/** Padronização em lote, cópia e restauração. */
import { adminErrorMessage } from "@/lib/adminErrorMessage";
import { plural } from "@/lib/plural";
import { mutateCatalog } from "@/lib/adminCatalogClient";
import { type Product } from "@/data/products";
import type { useCatalogInsights } from "@/components/admin/catalog/useCatalogInsights";

export function useCatalogMaintenance(m: ReturnType<typeof useCatalogInsights>) {
  const { products, setBusy, setMessage, standardizePreview, setStandardizePreview, catalogBackupId, setCatalogBackupId, restoreConfirm, setRestoreConfirm } = m;
  const ingredientItems = (product: Product) => {
    if (product.detailsItems?.length) return product.detailsItems.map((item) => item.trim()).filter(Boolean);
    if (["bebidas", "promocoes", "combos"].includes(product.category)) return [];
    return product.description.replace(/\.\s*Acompanha.*$/i, "").replace(/^Com Purê!\s*/i, "")
      .split(/,\s*|\s+e\s+(?=[^,]+$)/i).map((item) => item.trim().replace(/\.$/, "")).filter(Boolean);
  };
  const defaultExtras = (product: Product) => {
    if (product.includedExtras?.trim()) return product.includedExtras.trim();
    const explicit = product.description.match(/\bAcompanha\s+(.+?)[.]?$/i)?.[1]?.trim();
    return explicit ? explicit.replace(/[.]$/, "") : "";
  };
  const comboBundleFromDetails = (product: Product) => product.bundleItems ?? [];
  const buildStandardizationPreview = () => products.map((product) => {
    const isCombo=product.category==="combos"||product.category==="promocoes"||product.id.startsWith("combo-");
    const detailsItems=isCombo?(product.detailsItems?.map(x=>x.trim()).filter(Boolean)??[]):ingredientItems(product);
    const bundleItems=isCombo?comboBundleFromDetails(product):(product.bundleItems??[]);
    const base=bundleItems.length===1?products.find(c=>c.id===bundleItems[0].productId):undefined;
    const data:Record<string,unknown>={id:product.id,name:product.name.trim(),description:product.description.trim(),price:product.price,oldPrice:product.oldPrice??null,image:product.image,category:product.category,disponivel:product.disponivel,isSuggestion:Boolean(product.isSuggestion),promoPlacement:product.promoPlacement??"none",sortOrder:product.sortOrder??null,minAddonSelections:product.minAddonSelections??0,maxAddonSelections:product.maxAddonSelections??20,addonGroups:product.addonGroups??null,addonIds:product.category==="bebidas"?[]:(product.addonIds??null),detailsTitle:isCombo?`O que vem no ${product.name}?`:(product.category==="bebidas"?null:`O que vem no ${product.name}?`),detailsItems,includedExtras:defaultExtras(product)||null,bundleItems:bundleItems.length?bundleItems:null,publicSlug:product.publicSlug??null,publicSection:product.publicSection??null,upsellProductId:product.upsellProductId??(isCombo&&base?.disponivel!==false?base?.id??null:null),upsellUnitPrice:product.upsellUnitPrice??null};
    const changes:string[]=[];
    if(!product.detailsTitle&&data.detailsTitle)changes.push("título dos detalhes");
    if(!(product.detailsItems?.length)&&detailsItems.length)changes.push("ingredientes");
    if(!product.includedExtras&&data.includedExtras)changes.push("acompanhamentos");
    if(!(product.bundleItems?.length)&&bundleItems.length)changes.push("composição vinculada");
    if(!product.upsellProductId&&data.upsellProductId)changes.push("lanche do Turbine");
    return {id:product.id,name:product.name,data,changes};
  }).filter(item=>item.changes.length);
  const previewStandardization=()=>{const preview=buildStandardizationPreview();setStandardizePreview(preview);setMessage(preview.length?`${plural(preview.length, "produto pode ser padronizado", "produtos podem ser padronizados")}. Revise a prévia antes de aplicar.`:"O catálogo já está no padrão.");};
  const applyStandardization=async()=>{if(!standardizePreview?.length)return;setBusy("standardize");try{const result=await mutateCatalog({action:"standardizeProducts",items:standardizePreview.map(({id,data})=>({id,data}))});const backupId=typeof result?.backupId==="string"?result.backupId:"";setCatalogBackupId(backupId);setStandardizePreview(null);setMessage(backupId?`Catálogo padronizado. Backup de segurança: ${backupId}.`:"Catálogo padronizado com backup de segurança.");}catch(error){console.error(error);setMessage(adminErrorMessage(error,"Não foi possível padronizar o catálogo."));}finally{setBusy("");}};
  const restoreCatalogBackup=async()=>{if(!catalogBackupId||!restoreConfirm)return;setBusy("restore-backup");try{const result=await mutateCatalog({action:"restoreCatalogBackup",backupId:catalogBackupId});setRestoreConfirm(false);setMessage(`Backup ${catalogBackupId} restaurado${typeof result?.restoredCount==="number"?` em ${result.restoredCount} ${result.restoredCount===1?"produto":"produtos"}`:``}.${result?.keptCount?` ${result.keptCount} ${result.keptCount===1?"produto foi editado depois e ficou como está":"produtos foram editados depois e ficaram como estão"}.`:""}`);}catch(error){console.error(error);setMessage(adminErrorMessage(error,"Não foi possível restaurar o backup."));}finally{setBusy("");}};

  return { ...m, previewStandardization, applyStandardization, restoreCatalogBackup };
}
