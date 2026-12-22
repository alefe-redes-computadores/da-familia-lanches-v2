"use client";
import { auth } from "@/lib/firebase";
import { patchPublicCatalogProduct, reloadPublicCatalogAfterMutation } from "@/lib/publicCatalogClient";

export type CatalogMutation =
 | { action:"saveProduct"; id:string; data:Record<string,unknown> }
 | { action:"toggleProduct"; id:string; data:Record<string,unknown> }
 | { action:"saveCategory"; id:string; data:Record<string,unknown> }
 | { action:"toggleCategory"; id:string; data:Record<string,unknown> }
 | { action:"deleteCategory"; id:string }
 | { action:"reorderCategories"; items:Array<{id:string;sortOrder:number}> }
 | { action:"saveAddon"; id:string; data:Record<string,unknown> }
 | { action:"toggleAddon"; id:string; data:Record<string,unknown> }
 | { action:"reorderProducts"; items:Array<{id:string;sortOrder:number}> }
 | { action:"bulkAvailability"; enabled:boolean; items:Array<{id:string;expected:boolean}> }
 | { action:"setThumbImage"; id:string; data:{image:string;thumbImage:string} }
 | { action:"standardizeProducts"; items:Array<{id:string;data:Record<string,unknown>}> }
 | { action:"setProductRemovals"; items:Array<{id:string;add:Array<{id:string;label:string}>}> }
 | { action:"setProductComposition"; items:Array<{id:string;ingredientsComplete?:boolean;noRemovalsAllowed?:boolean}> }
 | { action:"restoreCatalogBackup"; backupId:string };

const messages:Record<string,string>={
 ADMIN_AUTH_REQUIRED:"Sua sessão expirou. Entre novamente no Admin.",
 BULK_AVAILABILITY_INVALID:"Lote inválido ou grande demais. Revise sua seleção.",
 BULK_AVAILABILITY_STALE:"A disponibilidade de um produto mudou. Atualize o catálogo e revise a seleção.",
 AUTH_REQUIRED:"Sua sessão expirou. Entre novamente no Admin.",
 PRODUCT_INVALID:"Revise nome, descrição, imagem, categoria e preço.",
 PROMOTION_INVALID:"O preço anterior precisa ser maior que o preço atual.",
 ADDON_POLICY_INVALID:"Revise os limites de adicionais: mínimo e máximo devem ser inteiros entre 0 e 20.",
 ADDON_GROUP_INVALID:"Revise os grupos de escolhas: opções repetidas, limites incompatíveis ou regras incompletas.",
 ADDON_INVALID:"Revise o nome e o preço do adicional.",
 CATEGORY_INVALID:"Informe um nome válido para a categoria.",
 CATEGORY_IN_USE:"Essa categoria ainda possui produtos. Mova-os antes de excluir.",
 ORDER_INVALID:"Não foi possível validar a nova ordem.",
 PRODUCT_NOT_FOUND:"Um produto mudou ou deixou de existir. Atualize o catálogo antes de padronizar.",
 THUMB_INVALID:"A miniatura enviada não é válida.",
 THUMB_STALE:"A foto do produto mudou ou ele já tem miniatura. Atualize o catálogo.",
 BACKUP_ID_REQUIRED:"O identificador do backup é inválido.",
 BACKUP_NOT_FOUND:"Esse backup do catálogo não foi encontrado.",
 COMPOSITION_INVALID:"Só lanches com lista de ingredientes podem ter essa confirmação, e \"sem retirada\" não vale para quem já tem retirada definida.",
 BACKUP_LEGACY:"Esse backup é antigo e não permite saber o que mudou depois. Restaure produto a produto pelo editor.",
 BACKUP_INVALID:"O backup do catálogo está incompleto ou inválido.",
 PAYLOAD_TOO_LARGE:"A alteração ficou grande demais. Reduza os dados e tente novamente.",
 CATALOG_MUTATION_FAILED:"Não foi possível salvar a alteração do catálogo."
};

export class CatalogMutationError extends Error{
 code:string;
 constructor(code:string){
  super(messages[code]||messages.CATALOG_MUTATION_FAILED);
  this.name="CatalogMutationError";
  this.code=code;
 }
}

export async function mutateCatalog(input:CatalogMutation){
 await auth.authStateReady();
 const user=auth.currentUser;
 if(!user)throw new CatalogMutationError("ADMIN_AUTH_REQUIRED");
 const token=await user.getIdToken();
 const response=await fetch("/api/admin/catalog",{
  method:"POST",
  headers:{"Content-Type":"application/json",Authorization:`Bearer ${token}`},
  body:JSON.stringify(input),
  cache:"no-store"
 });
 const payload=await response.json().catch(()=>null) as {ok?:boolean;error?:string;backupId?:string;restoredCount?:number;keptCount?:number;changedCount?:number}|null;
 if(!response.ok||!payload?.ok)throw new CatalogMutationError(payload?.error||"CATALOG_MUTATION_FAILED");
 if((input.action==="saveProduct"||input.action==="toggleProduct")&&patchPublicCatalogProduct(input.id,input.data))return payload;
 await reloadPublicCatalogAfterMutation();
 return payload;
}
