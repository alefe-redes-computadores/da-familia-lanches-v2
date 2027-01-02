// DFL-R91-GESTAO-COMERCIAL — diagnostico puro e conservador, sem escrita de dados.
import type { Product } from "@/data/products";
import {bundleEvidence} from "@/lib/one/bundleEvidence";

export type CommercialFinding = {
  productId: string;
  productName: string;
  kind: "invalid_price" | "invalid_previous_price" | "paused_showcase" | "matching_components_different_values";
  detail: string;
};

/** Alertas orientativos, nunca um mecanismo automatico de alteracao de preco. */
export function auditCommercialCatalog(products: readonly Product[]): CommercialFinding[] {
  const findings: CommercialFinding[] = [];
  for (const product of products) {
    if (!Number.isFinite(product.price) || product.price < 0) {
      findings.push({productId: product.id, productName: product.name, kind: "invalid_price", detail: "Preco atual invalido: conferir cadastro."});
      continue;
    }
    if (product.oldPrice != null && (!Number.isFinite(product.oldPrice) || product.oldPrice <= product.price)) {
      findings.push({productId: product.id, productName: product.name, kind: "invalid_previous_price", detail: "Preco anterior deve ser maior que o preco atual para anunciar desconto."});
    }
    if (product.promoPlacement === "home_showcase" && product.disponivel === false) {
      findings.push({productId: product.id, productName: product.name, kind: "paused_showcase", detail: "Produto pausado esta configurado para destaque em ofertas; confira se e intencional."});
    }
  }
  // Same explicitly linked components and quantities, not inferred ingredients
  // or margins. Distinct modifier policies/terms may justify the difference.
  const byId=new Map(products.map(p=>[p.id,p]));
  const ambiguous=new Set<string>(),seen=new Set<string>();
  for(const p of products){if(seen.has(p.id))ambiguous.add(p.id);seen.add(p.id);}
  const groups=new Map<string,Product[]>();
  for(const p of products){
    if(p.disponivel!==true||!p.bundleItems?.length||ambiguous.has(p.id)||!Number.isFinite(p.price)||p.price<0)continue;
    const evidence=bundleEvidence(p,byId);
    if(!evidence.complete||[...evidence.ids].some(id=>ambiguous.has(id)||byId.get(id)?.disponivel!==true))continue;
    const parts=new Map<string,number>();
    for(const item of p.bundleItems){
      const key=JSON.stringify([item.productId,item.note??""]);
      parts.set(key,(parts.get(key)??0)+item.quantity);
    }
    if([...parts.values()].some(n=>!Number.isSafeInteger(n)||n<1))continue;
    const signature=JSON.stringify([...parts.entries()].sort(([a],[b])=>a.localeCompare(b)));
    const group=groups.get(signature)??[];group.push(p);groups.set(signature,group);
  }
  for(const group of groups.values()){
    if(new Set(group.map(p=>Math.round(p.price*100))).size<2)continue;
    const range=group.map(p=>Math.round(p.price*100));const min=Math.min(...range),max=Math.max(...range);
    const money=(c:number)=>(c/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
    for(const p of group)findings.push({productId:p.id,productName:p.name,kind:"matching_components_different_values",
      detail:`Mesmos componentes cadastrados em ${group.length} ofertas, valores de ${money(min)} a ${money(max)}. Confira adicionais, condições e vigência; não pressupõe preço incorreto.`});
  }
  return findings;
}

export function countValidPromotions(products: readonly Product[]): number {
  return products.filter(product => product.disponivel !== false && Number.isFinite(product.price) && product.price >= 0 &&
    typeof product.oldPrice === "number" && Number.isFinite(product.oldPrice) && product.oldPrice > product.price).length;
}
